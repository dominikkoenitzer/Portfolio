import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
import { createCap } from "./_contact-store.js";

/**
 * GET and POST /api/contact
 *
 * GET hands the form a signed, single-use token. POST takes the contact form,
 * stores the message in a private Vercel Blob store and mails it to Dominik. The
 * browser only ever talks to this same-origin route: the store token and the
 * mail credentials live in the server environment, so the CSP stays
 * same-origin and nothing secret reaches the client bundle.
 *
 * Environment (Vercel project settings, `.env.local` for `vite dev`):
 *   BLOB_READ_WRITE_TOKEN                      required, set by the linked store
 *   GMAIL_USER, GMAIL_APP_PASSWORD             required, the notification mail
 *   CONTACT_TO                                 optional, defaults to GMAIL_USER
 *   CONTACT_HASH_SECRET                        signs the form token and keys
 *                                              the address hash the cap counts
 *
 * Spam: a honeypot field, a minimum fill time measured on the server, a token
 * that stores one message only, a cap per address and day (a /48 for IPv6),
 * and a ceiling on the messages stored per day. Whatever trips one of them is
 * told that nothing was sent: a form filler can fill the trap for a person,
 * who would otherwise read "Sent." over a lost message.
 */

const LIMITS = { name: 120, email: 254, subject: 200, message: 5000 };
const MIN_FILL_MS = 3000;
// A form left open longer than this asks for a new token before it sends.
const TOKEN_MAX_AGE_MS = 6 * 60 * 60 * 1000;
// Six messages per address and 31 stored per Zurich day for the whole site.
// An accepted message takes one write and each day one more files the day
// before, so a 31-day month takes at most 992 of the 2,000 the Hobby plan
// allows. A conditional write that loses a race may count as well. Each
// instance tries one write at a time, so only a message another instance
// stored can make one lose: a day adds at most 31 lost writes for every
// instance past the first. A refusal the instance already knows of costs no
// read, and no instance reads the store more than 21 times a minute.
const CAPS = {
  perAddress: 6,
  perDay: 31,
  readsPerMinute: 21,
  tokenMaxAgeMs: TOKEN_MAX_AGE_MS,
};
const takeSlot = createCap(CAPS);
// The notice of each form token this instance has handled: true once it went
// out, the notice still running, or null once it failed or was never tried. A
// resend is only told it arrived when this instance knows so. Another instance
// may have stored the message and failed to mail it, so then it is mailed from
// here: at worst twice, never not at all.
const notices = new Map();
// The store gets this long per request. With the mail's own deadline the
// answer stays inside the 20 s the browser waits.
const STORE_DEADLINE_MS = () => Number(process.env.CONTACT_STORE_DEADLINE_MS) || 8000;
const INTENTS = new Set(["job", "freelance", "collab", "other", "service"]);
const LANGS = new Set(["en", "de", "fr", "zh"]);
// One @, no empty part in the domain, and no header-splitting, control, format, separator or lone surrogate character.
const NOT_IN_ADDRESS = String.raw`\s\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}@<>()[\],;:"\\`;
const EMAIL_RE = new RegExp(
  `^[^${NOT_IN_ADDRESS}]+@[^.${NOT_IN_ADDRESS}]+(?:\\.[^.${NOT_IN_ADDRESS}]+)*\\.[^.${NOT_IN_ADDRESS}]{2,}$`,
  "u",
);

// Slicing by UTF-16 unit can cut an emoji in half at exactly the limit, which
// leaves a lone surrogate that turns into a replacement character in the mail,
// so drop a dangling high surrogate. Control characters other than newlines
// and tabs have no place in a message and are stripped.
const clean = (v, max) =>
  typeof v === "string"
    ? v
        .replace(/\r\n?/g, "\n")
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
        .trim()
        .slice(0, max)
        .replace(/[\uD800-\uDBFF]$/, "")
    : "";

// DEL and the C1 controls go too, but not from an address: EMAIL_RE refuses one that holds them.
const noC1 = (v) => (typeof v === "string" ? v.replace(/[\u007f-\u0084\u0086-\u009f]/g, "") : v);

// A name, an address and a subject are one line: a line break of any kind or a tab inside becomes a space.
const oneLine = (v, max) =>
  clean(typeof v === "string" ? v.replace(/[\r\n\t\u0085\u2028\u2029]+/g, " ") : v, max);

// Characters that show nothing (zero-width, direction marks, fillers, the braille blank): a field of only those is empty.
const INVISIBLE = /[\s\p{Default_Ignorable_Code_Point}\u2800]/gu;

const clientIp = (req) => {
  const fwd = req.headers?.["x-forwarded-for"];
  const first = Array.isArray(fwd) ? fwd[0] : (fwd || "").split(",")[0];
  return (first || req.headers?.["x-real-ip"] || req.socket?.remoteAddress || "").trim();
};

/**
 * The part of an address the daily cap counts. An IPv6 customer is usually
 * handed a /56 or a /48, so counting a /64 still let one sender change it per
 * message; the first three groups are what identifies them. IPv4, and IPv6
 * that carries an IPv4 address, stay whole.
 */
function addressKey(ip) {
  const bare = ip.trim().replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  const mapped = bare.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) return mapped[1];
  if (!bare.includes(":")) return bare;
  const halves = bare.split("::");
  if (halves.length > 2) return bare;
  // A trailing dotted quad fills the last two groups.
  const groups = (part) =>
    part ? part.split(":").flatMap((g) => (g.includes(".") ? ["0", "0"] : [g])) : [];
  const head = groups(halves[0]);
  const tail = halves.length === 2 ? groups(halves[1]) : [];
  const gap = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (gap < 0) return bare;
  const full = [...head, ...Array(gap).fill("0"), ...tail];
  if (full.length !== 8 || !full.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return bare;
  return `${full
    .slice(0, 3)
    .map((g) => Number.parseInt(g, 16).toString(16))
    .join(":")}::/48`;
}

// Without CONTACT_HASH_SECRET, the token and the cap use a key that lasts as
// long as this process. In production that breaks the form across instances,
// so it is logged once.
const PROCESS_KEY = randomBytes(32);
let warnedKey = false;
const serverKey = () => {
  const secret = process.env.CONTACT_HASH_SECRET;
  if (secret) return secret;
  if (!warnedKey && process.env.VERCEL_ENV === "production") {
    warnedKey = true;
    console.error("contact: CONTACT_HASH_SECRET is not set");
  }
  return PROCESS_KEY;
};

// A plain SHA-256 of an IPv4 address is reversed by hashing all four billion
// of them, which a laptop does in minutes. Keyed with a secret only the server
// knows, the value says nothing about the address. Only the cap keeps it, for
// the rest of the day; the stored message carries none.
const capHash = (ip) => createHmac("sha256", serverKey()).update(addressKey(ip)).digest("hex");

const signToken = (stamp, nonce) =>
  createHmac("sha256", serverKey())
    .update(`contact-form:${stamp}:${nonce}`)
    .digest("base64url");

const issueToken = (at) => {
  const stamp = String(at);
  const nonce = randomBytes(12).toString("base64url");
  return `${stamp}.${nonce}.${signToken(stamp, nonce)}`;
};

/**
 * Reads a form token. Null for no token at all, `{ age: NaN }` for one this
 * server did not sign, otherwise how long ago, on this server's clock, it was
 * handed out, with the nonce that makes it single-use.
 */
function readToken(token, at) {
  if (typeof token !== "string" || token === "") return null;
  const parts = token.split(".");
  if (
    parts.length !== 3 ||
    !/^\d{1,16}$/.test(parts[0]) ||
    !/^[A-Za-z0-9_-]{16}$/.test(parts[1])
  ) {
    return { age: Number.NaN };
  }
  const expected = Buffer.from(signToken(parts[0], parts[1]));
  const given = Buffer.from(parts[2]);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { age: Number.NaN };
  }
  const stamp = Number(parts[0]);
  return { age: at - stamp, stamp, nonce: parts[1] };
}

// The transport timeouts each cover one phase or one quiet stretch, so a mail
// server that answers slowly but steadily could still hold the answer past the
// browser's 20 s. The whole send gets one deadline on top.
const MAIL_DEADLINE_MS = () => Number(process.env.CONTACT_MAIL_DEADLINE_MS) || 10000;

function withDeadline(promise, ms) {
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`mail took longer than ${ms} ms`)), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

async function notify(row) {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    console.error("contact: GMAIL_USER or GMAIL_APP_PASSWORD is not set, no mail sent");
    return false;
  }
  // The visitor's browser gives up after 20 s, and the mail is awaited before
  // the answer. With nodemailer's defaults (2 min to connect, 30 s for the
  // greeting, 10 min of silence) the browser would give up first and never
  // hear the answer. Stalled, the mail fails into the catch below in time.
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  });
  const to = process.env.CONTACT_TO || user;
  const text = [
    `Von: ${row.name} <${row.email}>`,
    `Betreff: ${row.subject}`,
    `Sprache: ${row.language || "?"}   Thema: ${row.intent || "?"}`,
    "",
    row.message,
    "",
    "Antworten geht direkt an den Absender (Reply-To ist gesetzt).",
  ].join("\n");
  await transport.sendMail({
    from: `"Portfolio Kontakt" <${user}>`,
    to,
    // Backslashes have to go as well as quotes: a name ending in one escaped the
    // closing quote and swallowed the address, so the reply went nowhere.
    replyTo: `"${row.name.replace(/["\\]/g, "")}" <${row.email}>`,
    subject: `[Kontakt] ${row.subject}`,
    text,
  });
  return true;
}

/** Sends the notice for a stored message; true once it went out. */
function tell(nonce, row) {
  const running = notices.get(nonce);
  if (running) return Promise.resolve(running);
  const notice = withDeadline(notify(row), MAIL_DEADLINE_MS())
    .catch((err) => {
      console.error("contact: notification failed", err);
      return false;
    })
    .then((heard) => {
      notices.set(nonce, heard || null);
      return heard;
    });
  notices.set(nonce, notice);
  return notice;
}

export default async function handler(req, res) {
  // The form asks for this when it mounts and sends it back with the message,
  // so the fill time is measured on the server's clock alone.
  if (req.method === "GET") {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      token: issueToken(Date.now()),
      minAgeMs: MIN_FILL_MS,
      maxAgeMs: TOKEN_MAX_AGE_MS,
    });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // The form is same-origin and always sends JSON. Without these two checks any
  // other site could post a plain <form> here from a visitor's browser: a form
  // body is a "simple request", so it is never preflighted, and every accepted
  // one costs a stored message and a mail out of his own Gmail account. A
  // same-origin POST always carries an Origin, so comparing it with the Host
  // covers the live domain, every preview deployment and localhost at once.
  const origin = req.headers?.origin;
  if (origin) {
    let originHost = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = null;
    }
    // Both headers, because the platform in front of the function is what
    // decides which one carries the domain the visitor actually typed. Getting
    // this wrong would reject every real message, so accept either.
    // Split on commas too: a chained proxy joins forwarded values into one
    // header, and a false 403 here would silently swallow a real message.
    const selfHosts = [req.headers?.host, req.headers?.["x-forwarded-host"]]
      .flatMap((h) => (Array.isArray(h) ? h : [h]))
      .filter(Boolean)
      .flatMap((h) => String(h).split(","))
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
    if (!originHost || !selfHosts.includes(originHost.toLowerCase())) {
      return res.status(403).json({ error: "Forbidden" });
    }
  }
  const contentType = String(req.headers?.["content-type"] || "");
  if (!contentType.toLowerCase().startsWith("application/json")) {
    res.setHeader("Accept-Post", "application/json");
    return res.status(415).json({ error: "Unsupported media type" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "Invalid JSON" });
    }
  }
  if (!body || typeof body !== "object") {
    return res.status(400).json({ error: "Invalid body" });
  }

  // Honeypot and timing: store nothing and say so. The form empties the trap,
  // so a person's second try goes through. `website` is the trap's name on a
  // page loaded before it was renamed. The fill time is the age of the signed
  // token from GET, on this server's clock: a time the visitor's browser
  // reports can say anything. A token younger than a person types, or one
  // stamped ahead of this clock, is refused like an expired one, and the form
  // tries again with a new one by itself.
  const token = readToken(body.token, Date.now());
  const age = token ? token.age : null;
  if ([body.q7, body.website].some((trap) => typeof trap === "string" && trap.trim() !== "")) {
    return res.status(422).json({ error: "Not sent" });
  }
  // No token, one this server did not sign, or one past its time. The form
  // fetches a fresh one before it sends, so this is a page loaded before the
  // token existed, or a form left open too long: the answer is the general
  // failure, which points to the mail link, and the next try gets a new token.
  if (!token || !(age >= MIN_FILL_MS && age <= TOKEN_MAX_AGE_MS)) {
    return res.status(403).json({ error: "Form expired" });
  }

  const row = {
    name: oneLine(noC1(body.name), LIMITS.name),
    email: oneLine(body.email, LIMITS.email),
    subject: oneLine(noC1(body.subject), LIMITS.subject),
    message: clean(noC1(body.message), Infinity),
    intent: INTENTS.has(body.intent) ? body.intent : null,
    language: LANGS.has(body.language) ? body.language : null,
    user_agent: clean(req.headers?.["user-agent"], 300) || null,
  };

  const missing = ["name", "email", "subject", "message"].filter((k) => !row[k].replace(INVISIBLE, ""));
  if (missing.length) {
    return res.status(400).json({ error: "Missing fields", fields: missing });
  }
  // Refused, not cut: the sender would never learn that the end is missing.
  if (row.message.length > LIMITS.message) {
    return res.status(400).json({ error: "Message too long", fields: ["message"] });
  }
  // Measured as sent, before anything is cut or taken out of it, so a longer address is refused and not turned into another one.
  const emailLength = typeof body.email === "string" ? body.email.trim().length : 0;
  if (emailLength > LIMITS.email || !EMAIL_RE.test(row.email)) {
    return res.status(400).json({ error: "Invalid email", fields: ["email"] });
  }

  const ip = clientIp(req);
  const capKey = ip ? capHash(ip) : null;
  row.created_at = new Date().toISOString();

  try {
    // The slot and the message are one write. A cap that cannot be checked
    // refuses the message: unchecked, a flood would spend the store's monthly
    // writes. The form shows its general failure, which points to the mail
    // link.
    let slot;
    try {
      slot = await takeSlot({
        ipHash: capKey,
        nonce: token.nonce,
        stamp: token.stamp,
        row,
        signal: AbortSignal.timeout(STORE_DEADLINE_MS()),
      });
    } catch (err) {
      console.error("contact: store failed", err);
      slot = "failed";
    }
    // This token already stored its message: a resend after a lost answer, or
    // a replay. Nothing new is stored or mailed, and the form shows it as sent.
    if (slot === "sent" && notices.get(token.nonce) === true) {
      return res.status(200).json({ ok: true });
    }
    // Both caps get one plain answer: the form is full for today and the mail
    // link still works.
    if (slot === "address" || slot === "day") {
      return res.status(429).json({ error: "Full for today", reason: slot });
    }
    if (slot !== "ok" && slot !== "sent") {
      // The write may have landed although its answer did not.
      if (!notices.has(token.nonce)) notices.set(token.nonce, null);
      return res.status(503).json({ error: "Not taking messages right now" });
    }

    // A stored message nobody hears of is not sent. The message stays in the
    // store, and the form shows its general failure, which points to the mail
    // link. A mail that arrives after its deadline is then one too many.
    if (!(await tell(token.nonce, row))) {
      return res.status(502).json({ error: "Not announced" });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("contact: failed", err);
    return res.status(500).json({ error: "Contact form failed" });
  }
}
