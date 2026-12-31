import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// No mail leaves the test: the transport is a stand-in that keeps what it was asked to send.
const sent = vi.hoisted(() => ({ mails: [] as Record<string, string>[] }));
vi.mock("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: async (mail: Record<string, string>) => {
        sent.mails.push(mail);
      },
    }),
  },
}));
vi.mock("@vercel/blob", () => import("./fake-blob"));

// Addresses are joined here, so the file holds none as one string.
const AT = String.fromCharCode(64);

let handler: (req: object, res: object) => Promise<unknown>;
let blobStore: (typeof import("./fake-blob"))["blobStore"];

type Row = { name: string; email: string; subject: string; message: string };
type Reply = { status: number; body: { error?: string; fields?: string[]; ok?: boolean } };

const stored = (): Row[] => blobStore.read("contact/limits/day.json")?.messages ?? [];

async function formToken(): Promise<string> {
  const reply = { body: null as unknown };
  const res = {
    json(payload: unknown) {
      reply.body = payload;
      return res;
    },
    setHeader() {},
    status() {
      return res;
    },
  };
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() - 60_000);
  await handler({ headers: {}, method: "GET" }, res);
  clock.mockRestore();
  return (reply.body as { token: string }).token;
}

let sender = 0;

/** Posts the form from an address of its own, so the cap per address never gets in the way. */
async function post(fields: object): Promise<Reply> {
  const reply: Reply = { body: {}, status: 200 };
  const res = {
    json(payload: Reply["body"]) {
      reply.body = payload;
      return res;
    },
    setHeader() {},
    status(code: number) {
      reply.status = code;
      return res;
    },
  };
  sender += 1;
  await handler(
    {
      body: {
        email: `ann${AT}example.com`,
        intent: "job",
        language: "en",
        message: "Hello, a real message.",
        name: "Ann",
        subject: "Role",
        token: await formToken(),
        q7: "",
        ...fields,
      },
      headers: {
        "content-type": "application/json",
        host: "portfolio-izanagi.vercel.app",
        origin: "https://portfolio-izanagi.vercel.app",
        "x-forwarded-for": `198.51.${Math.floor(sender / 250)}.${sender % 250}`,
      },
      method: "POST",
    },
    res,
  );
  return reply;
}

beforeEach(async () => {
  vi.resetModules();
  sent.mails.length = 0;
  ({ blobStore } = await import("./fake-blob"));
  handler = (await import("../../api/contact.js")).default;
  blobStore.reset();
  vi.stubEnv("CONTACT_HASH_SECRET", "test-secret");
  vi.stubEnv("GMAIL_USER", `owner${AT}example.com`);
  vi.stubEnv("GMAIL_APP_PASSWORD", "stand-in");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const FIELDS = ["name", "email", "subject", "message"] as const;
const LIMITS = { name: 120, email: 254, subject: 200, message: 5000 };

describe("contact input: empty fields", () => {
  it.each(
    FIELDS.flatMap((field) =>
      [
        ["empty", ""],
        ["spaces", "   "],
        ["tabs and line breaks", "\t\r\n \n"],
        ["no-break and ideographic spaces", "\u00a0\u3000\u2003"],
        ["control characters", "\u0000\u0007\u001f"],
        ["zero-width characters", "\u200b\u200c\u200d\u2060\ufeff"],
        ["direction marks", "\u200e\u200f\u202a\u202e\u2066\u2069"],
        ["a number", 5],
        ["null", null],
        ["a list", ["x"]],
        ["a record", { text: "x" }],
      ].map(([what, value]) => [field, what, value] as const),
    ),
  )("refuses a %s that is %s and stores nothing", async (field, _, value) => {
    const reply = await post({ [field]: value });

    expect(reply.status).toBe(400);
    expect(reply.body.fields).toContain(field);
    expect(stored()).toHaveLength(0);
    expect(sent.mails).toHaveLength(0);
  });

  it("names every field that is missing", async () => {
    const reply = await post({ name: " ", email: "", subject: "\n", message: "\t" });

    expect(reply.body).toEqual({ error: "Missing fields", fields: [...FIELDS] });
  });
});

describe("contact input: lengths", () => {
  const filled = (field: (typeof FIELDS)[number], length: number) =>
    field === "email" ? `${"a".repeat(length - 12)}${AT}example.com` : "x".repeat(length);

  it.each(FIELDS.filter((field) => field !== "email" && field !== "message"))(
    "keeps a %s up to its limit and cuts a longer one there",
    async (field) => {
      const limit = LIMITS[field];
      for (const length of [1, limit - 1, limit, limit + 1, limit * 3]) {
        blobStore.reset();
        const reply = await post({ [field]: filled(field, length) });

        expect(reply.status).toBe(200);
        expect(stored()[0][field]).toBe("x".repeat(Math.min(length, limit)));
      }
    },
  );

  it("keeps a message up to its limit and refuses a longer one, which would lose its end", async () => {
    for (const length of [1, 4999, 5000]) {
      blobStore.reset();
      expect((await post({ message: "x".repeat(length) })).status).toBe(200);
      expect(stored()[0].message).toHaveLength(length);
    }
    for (const length of [5001, 15000]) {
      blobStore.reset();
      const reply = await post({ message: "x".repeat(length) });
      expect(reply).toMatchObject({ status: 400, body: { fields: ["message"] } });
      expect(stored()).toHaveLength(0);
    }
    expect((await post({ message: `${"x\r\n".repeat(2500)}  ` })).status).toBe(200);
  });

  it("keeps an address up to 254 characters whole", async () => {
    for (const length of [13, 253, 254]) {
      blobStore.reset();
      const reply = await post({ email: filled("email", length) });

      expect(reply.status).toBe(200);
      expect(stored()[0].email).toBe(filled("email", length));
    }
  });

  it.each([255, 256, 257, 258, 1000])(
    "refuses an address of %i characters instead of answering a shorter one",
    async (length) => {
      const reply = await post({ email: filled("email", length) });

      expect(reply.status).toBe(400);
      expect(reply.body.fields).toEqual(["email"]);
      expect(stored()).toHaveLength(0);
      expect(sent.mails).toHaveLength(0);
    },
  );

  it("does not leave half an emoji at the limit", async () => {
    const reply = await post({ name: `${"x".repeat(119)}😀` });

    expect(reply.status).toBe(200);
    expect(stored()[0].name).toBe("x".repeat(119));
  });
});

describe("contact input: markup and script", () => {
  it("stores and mails markup as the text it is, in a plain-text mail", async () => {
    const markup = '<script>alert(1)</script><img src=x onerror="alert(2)"> &amp; {{7*7}} ${7*7}';
    const reply = await post({ name: markup.slice(0, 100), subject: markup, message: markup });

    expect(reply.status).toBe(200);
    expect(stored()[0]).toMatchObject({ subject: markup, message: markup });
    expect(sent.mails).toHaveLength(1);
    expect(sent.mails[0].html).toBeUndefined();
    expect(sent.mails[0].text).toContain(markup);
  });
});

describe("contact input: line breaks in the one-line fields", () => {
  const inject = `Ann\r\nBcc: victim${AT}example.org\nBetreff: Rechnung\rX-Injected: 1`;

  it.each(["name", "subject"] as const)("keeps a %s on one line", async (field) => {
    const reply = await post({ [field]: inject });

    expect(reply.status).toBe(200);
    expect(stored()[0][field]).not.toMatch(/[\r\n]/);
    expect(stored()[0][field]).toBe(`Ann Bcc: victim${AT}example.org Betreff: Rechnung X-Injected: 1`);
    expect(sent.mails[0].subject).not.toMatch(/[\r\n]/);
    expect(sent.mails[0].replyTo).not.toMatch(/[\r\n]/);
    const lines = sent.mails[0].text.split("\n");
    expect(lines.filter((line) => line.startsWith("Betreff:"))).toHaveLength(1);
    expect(lines.filter((line) => line.startsWith("Bcc:"))).toHaveLength(0);
  });

  it.each([
    `ann${AT}example.com\nBcc: victim${AT}example.org`,
    `ann${AT}example.com\r\nbcc:victim${AT}example.org`,
    `ann\n${AT}example.com`,
    `ann${AT}example.com\tx`,
    `ann${AT}exam ple.com`,
  ])("refuses an address with a line break or space inside: %j", async (email) => {
    const reply = await post({ email });

    expect(reply.status).toBe(400);
    expect(reply.body.fields).toEqual(["email"]);
    expect(stored()).toHaveLength(0);
  });

  it("keeps the line breaks of the message itself", async () => {
    const reply = await post({ message: "First line\r\nSecond line\n\nThird" });

    expect(reply.status).toBe(200);
    expect(stored()[0].message).toBe("First line\nSecond line\n\nThird");
  });

  it("takes quotes and backslashes out of the name in the reply address", async () => {
    await post({ name: 'Ann "the" \\ Lee\\' });

    expect(sent.mails[0].replyTo).toBe(`"Ann the  Lee" <ann${AT}example.com>`);
  });
});

describe("contact input: addresses that are almost valid", () => {
  it.each([
    `ann${AT}example.com`,
    `ann.lee+tag${AT}mail.example.co.uk`,
    `o'neil_99${AT}sub-domain.example.org`,
    `änn${AT}bücher.example`,
    `用户${AT}例子.广告`,
    `a${AT}b.cd`,
  ])("takes %s", async (email) => {
    const reply = await post({ email });

    expect(reply.status).toBe(200);
    expect(stored()[0].email).toBe(email);
    expect(sent.mails[0].replyTo).toBe(`"Ann" <${email}>`);
  });

  it.each([
    "ann",
    `ann${AT}`,
    `${AT}example.com`,
    `ann${AT}example`,
    `ann${AT}example.c`,
    `ann${AT}${AT}example.com`,
    `ann${AT}exa${AT}mple.com`,
    `ann example${AT}example.com`,
    `ann${AT}example..com`,
    `ann${AT}.example.com`,
    `ann${AT}example.com.`,
    `ann${AT}..com`,
    `ann${AT}example.com>`,
    `<ann${AT}example.com>`,
    `ann>,<x${AT}example.com`,
    `ann"${AT}example.com`,
    `ann${AT}example.com,bob.example.com`,
    `ann${AT}example.com;x`,
    `ann${AT}exam(ple).com`,
    `ann${AT}[192.0.2.1].xy`,
    `ann\\${AT}example.com`,
  ])("refuses %s", async (email) => {
    const reply = await post({ email });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ error: "Invalid email", fields: ["email"] });
    expect(stored()).toHaveLength(0);
    expect(sent.mails).toHaveLength(0);
  });
});

describe("contact input: unusual characters", () => {
  it("keeps emoji, combining marks, right-to-left text and a very long word as typed", async () => {
    const name = "Zoë 👩🏽‍💻 e\u0301 نور";
    const message = `${"W".repeat(4000)} שלום 🇨🇭 a\u0308\u0304`;
    const reply = await post({ name, message });

    expect(reply.status).toBe(200);
    expect(stored()[0]).toMatchObject({ name, message });
    expect(sent.mails[0].text).toContain(message);
  });

  it("drops control characters and keeps tabs in the message", async () => {
    const reply = await post({ message: "a\u0000b\u0007c\u001bd\te" });

    expect(reply.status).toBe(200);
    expect(stored()[0].message).toBe("abcd\te");
  });
});

describe("contact input: other line separators in the one-line fields", () => {
  it.each([
    ["line separator", "\u2028"],
    ["paragraph separator", "\u2029"],
    ["next line", "\u0085"],
  ])("turns a %s in a name or subject into a space", async (_, separator) => {
    for (const field of ["name", "subject"] as const) {
      blobStore.reset();
      sent.mails.length = 0;
      const reply = await post({ [field]: `Ann${separator}Betreff: Rechnung${separator}${separator}x` });

      expect(reply.status).toBe(200);
      expect(stored()[0][field]).toBe("Ann Betreff: Rechnung x");
      const lines = sent.mails[0].text.split(/\r\n|[\n\u0085\u2028\u2029]/);
      expect(lines.filter((line) => line.startsWith("Betreff:"))).toHaveLength(1);
    }
  });
});

describe("contact input: fields of only characters that show nothing", () => {
  it.each(
    (["name", "subject", "message"] as const).flatMap((field) =>
      [
        ["a soft hyphen", "\u00ad"],
        ["a combining grapheme joiner", "\u034f"],
        ["an Arabic letter mark", "\u061c"],
        ["Hangul fillers", "\u115f\u1160\u3164\uffa0"],
        ["a Mongolian vowel separator", "\u180e"],
        ["tag characters", "\u{e0001}\u{e0041}\u{e007f}"],
        ["a braille blank", "\u2800"],
        ["a variation selector", "\ufe0f"],
        ["a mix with spaces", " \u00ad\u2800 \u3164\u200b "],
      ].map(([what, value]) => [field, what, value] as const),
    ),
  )("refuses a %s that is only %s and stores nothing", async (field, _, value) => {
    const reply = await post({ [field]: value });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ error: "Missing fields", fields: [field] });
    expect(stored()).toHaveLength(0);
    expect(sent.mails).toHaveLength(0);
  });

  it("keeps those characters where the field has text to show", async () => {
    const name = "Zoe\u00ad Lee ❤\ufe0f";
    const reply = await post({ name });

    expect(reply.status).toBe(200);
    expect(stored()[0].name).toBe(name);
  });
});

describe("contact input: an address that is too long is not cut into another one", () => {
  const ending = (local: number, tail: string) => `${"a".repeat(local)}${AT}example.co${tail}`;

  it.each([
    ["256 units ending in an emoji", ending(243, "😀")],
    ["257 units ending in an emoji", ending(244, "😀")],
    ["255 units ending in half an emoji", ending(243, "\ud83d")],
    ["256 units ending in two letters", ending(243, "mx")],
    ["ten thousand units", ending(9000, `.${"b".repeat(988)}`)],
  ])("refuses an address of %s", async (_, email) => {
    const reply = await post({ email });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ error: "Invalid email", fields: ["email"] });
    expect(stored()).toHaveLength(0);
    expect(sent.mails).toHaveLength(0);
  });

  it("takes an address of 254 characters with spaces around it", async () => {
    const email = ending(243, "");
    const reply = await post({ email: `   ${email}\n\n` });

    expect(email).toHaveLength(254);
    expect(reply.status).toBe(200);
    expect(stored()[0].email).toBe(email);
  });
});

describe("contact input: control and format characters in an address", () => {
  it.each([
    ["a next line in the domain", `ann${AT}exam\u0085ple.com`],
    ["a next line in the ending", `ann${AT}example.c\u0085om`],
    ["another control character in the name part", `an\u009fn${AT}example.com`],
    ["a zero-width space in the name part", `an\u200bn${AT}example.com`],
    ["a right-to-left override in the name part", `\u202eann${AT}example.com`],
    ["a soft hyphen in the domain", `ann${AT}exam\u00adple.com`],
    ["a zero-width joiner in the domain", `ann${AT}exam\u200dple.com`],
    ["a tag character in the ending", `ann${AT}example.co\u{e006d}`],
    ["half an emoji in the name part", `an\ud83dn${AT}example.com`],
  ])("refuses %s", async (_, email) => {
    const reply = await post({ email });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ error: "Invalid email", fields: ["email"] });
    expect(stored()).toHaveLength(0);
    expect(sent.mails).toHaveLength(0);
  });

  it("still takes a whole emoji and letters of other scripts", async () => {
    const email = `än😀n${AT}bücher.例子`;
    const reply = await post({ email });

    expect(reply.status).toBe(200);
    expect(stored()[0].email).toBe(email);
  });
});

describe("contact input: DEL and C1 control characters", () => {
  it("drops them from the message", async () => {
    const reply = await post({ message: "a\u007fb\u0080c\u009bd" });

    expect(reply.status).toBe(200);
    expect(stored()[0].message).toBe("abcd");
  });

  it("refuses a name that is only those and stores nothing", async () => {
    const reply = await post({ name: "\u0080\u009f" });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ error: "Missing fields", fields: ["name"] });
    expect(stored()).toHaveLength(0);
  });
});
