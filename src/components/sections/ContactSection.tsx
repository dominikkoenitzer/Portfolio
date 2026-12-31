import {
  AnimatePresence,
  m as motion,
  type MotionProps,
  useReducedMotion,
} from "framer-motion";
import { ArrowRight, ArrowUpRight, Check, ChevronDown } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { email } from "@/lib/email";
import { revealOnScroll } from "@/lib/framer-animations";
import { useLanguage } from "@/lib/language-context";
import { moveFocusInList } from "@/lib/list-keys";
import { holdReload, holdsReload } from "@/lib/reload-hold";
import { DUR, EASE_OUT, REVEAL, SPRING_FLUID, stagger } from "@/lib/motion";
import { translations } from "@/lib/translations";
import { timeoutSignal } from "@/lib/timeout-signal";
import { cn } from "@/lib/utils";
import { SectionHeading } from "../layout/SectionHeading";

const EMAIL = email();

/**
 * One recipe for every field, the card recipe turned inwards: the same hairline
 * border and surface as a card. Focus reads the way iOS draws it: the border
 * turns full violet, which is the indicator that carries the contrast, and a
 * wide soft halo grows around it. `text-base` on touch screens, because iOS
 * zooms into anything smaller than 16px.
 */
const FIELD =
  "w-full rounded-lg border border-border/60 bg-card px-3.5 py-2.5 text-base text-foreground placeholder:text-muted-foreground/70 transition-[border-color,box-shadow] duration-300 ease-out hover:border-primary/30 focus-visible:border-primary focus-visible:outline-hidden focus-visible:ring-4 focus-visible:ring-primary/15 sm:text-sm";

/**
 * The fields the visitor types, and the address check `api/contact.js` runs.
 * `type="email"` alone lets "name@gmailcom" and "a@gmail" through, and
 * `required` lets a message of only spaces through; the API refuses all three,
 * so they are caught here, before the request, with the same rule.
 */
const TYPED_FIELDS = ["name", "email", "message"] as const;
type TypedField = (typeof TYPED_FIELDS)[number];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// The API's limit. No `maxLength` on the field: it cuts the end off a pasted text without a word.
const MESSAGE_MAX = 5000;
const tooLong = (text: string) => text.trim().replace(/\r\n?/g, "\n").length > MESSAGE_MAX;

/** What stands unsent in the form, so another page and Back do not lose it. In memory only, gone with the tab. */
const draft: Record<TypedField, string> = { name: "", email: "", message: "" };
const setDraft = (value: (field: TypedField) => string) => {
  for (const field of TYPED_FIELDS) draft[field] = value(field);
};

// Display order of the subject options. Keys must exist under `contact.intents`
// in every language module (typecheck enforces the shape via `Translation`).
const INTENT_KEYS = ["job", "freelance", "collab", "other"] as const;
type IntentKey = (typeof INTENT_KEYS)[number];

/** What the sentence and the mail link are built from, whatever the source. */
type Draft = {
  label: string;
  subject: string;
  body: string;
  /**
   * What the form sends. The `subject` above is the mailto template, and its
   * bracket is a prompt for the visitor to fill in ("Role at [company]"). Sent
   * through the form nobody fills it, so the mail arrived titled with the
   * placeholder. A service enquiry composes a real subject already and needs no
   * second one.
   */
  formSubject?: string;
};

/**
 * The Services page hands us an enquiry through router state (see
 * `buildInquiry` there): the service title plus a fully composed subject and
 * message in the visitor's language. Read defensively: `state` is whatever the
 * previous route chose to put there, and it survives reloads via history.
 */
function readRouterState(state: unknown): {
  service: Draft | null;
  intent: IntentKey | null;
} {
  if (!state || typeof state !== "object") {
    return { service: null, intent: null };
  }
  const s = state as Record<string, unknown>;

  const service =
    typeof s.subject === "string" && typeof s.message === "string"
      ? {
          label: typeof s.label === "string" ? s.label : s.subject,
          subject: s.subject,
          body: s.message,
        }
      : null;

  const intent =
    typeof s.intent === "string" &&
    (INTENT_KEYS as readonly string[]).includes(s.intent)
      ? (s.intent as IntentKey)
      : null;

  return { service, intent };
}

/**
 * `encodeURIComponent` turns the template's newlines into %0A, which every mail
 * client understands: no need to hand-write CRLF pairs.
 */
const mailtoFor = (subject: string, body: string) =>
  `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

/**
 * Swapping the label crossfades it with a small lift, so the sentence reads as
 * being rewritten rather than flickering. Opacity and transform only: the cell
 * the labels share is fixed by the widest of them and never animates.
 */
const LABEL_SWAP: MotionProps = {
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  initial: { opacity: 0, y: 6 },
  transition: { duration: DUR.fast, ease: EASE_OUT },
};

/** Same exchange, cut to a hard swap when the visitor asked for less motion. */
const LABEL_SWAP_STILL: MotionProps = {
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  initial: { opacity: 1 },
  transition: { duration: 0 },
};

/**
 * One option as the trigger paints it: the underlined phrase with the chevron
 * glued to its last word. The visible copy and the invisible sizing copies both
 * render through here, so the cell is measured against exactly the box it will
 * later paint. The underline stays on the text (not on the button), so it wraps
 * with the phrase and stops before the chevron, and `overflow-wrap: anywhere`
 * keeps an unbounded service label from pushing its own min-content width past
 * a 375px viewport.
 */
function IntentLabel({ label }: { label: string }) {
  return (
    <>
      <span className="underline decoration-2 decoration-primary/45 underline-offset-[6px] transition-[text-decoration-color] duration-200 ease-out wrap-anywhere group-hover/intent:decoration-primary">
        {label}
      </span>
      {/* The chevron flips once the list is open, so the control says which
          state it is in. */}
      <ChevronDown
        aria-hidden
        className="ml-1.5 inline-block h-[0.6em] w-[0.6em] align-middle text-primary/70 transition-transform duration-200 ease-out group-data-[state=open]/intent:rotate-180"
      />
    </>
  );
}

const HOUR_MS = 60 * 60 * 1000;

/** Sets the validation bubble text of each refused field. */
function complain(
  form: HTMLFormElement | null,
  fields: readonly TypedField[],
  text: { emailInvalid: string; fieldEmpty: string; messageLong: string },
) {
  for (const field of fields) {
    const el = form?.elements.namedItem(field);
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      el.setCustomValidity(
        field === "email" && el.value.trim()
          ? text.emailInvalid
          : field === "message" && tooLong(el.value)
            ? text.messageLong
            : text.fieldEmpty,
      );
    }
  }
}

/** The signed start time from `api/contact.js`, and when it arrived. */
type FormToken = {
  value: string;
  minAgeMs: number;
  maxAgeMs: number;
  /** `performance.now()` on arrival, for the short wait before a send. */
  mono: number;
  /** `Date.now()` on arrival, which keeps counting while a laptop sleeps. */
  wall: number;
};

/** Asks the API for a token; null when there is none to be had. */
async function requestToken(): Promise<FormToken | null> {
  try {
    const res = await fetch("/api/contact", {
      cache: "no-store",
      signal: timeoutSignal(20000),
    });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    if (!body || typeof body !== "object") return null;
    const { token, minAgeMs, maxAgeMs } = body as Record<string, unknown>;
    if (
      typeof token !== "string" ||
      typeof minAgeMs !== "number" ||
      typeof maxAgeMs !== "number"
    ) {
      return null;
    }
    return {
      value: token,
      minAgeMs,
      maxAgeMs,
      mono: performance.now(),
      wall: Date.now(),
    };
  } catch {
    return null;
  }
}

/**
 * The contact page is one sentence the visitor finishes, then a short form.
 *
 * The form posts to `/api/contact` (same origin, so the CSP is untouched),
 * which stores the message in a private Vercel Blob store and mails it on. The
 * picked subject travels with it. The mailto link stays underneath as the
 * fallback for anyone who would rather use their own mail client, with the
 * same prefilled subject.
 */
export function ContactSection() {
  const { language } = useLanguage();
  const t = translations[language].contact;
  const { toast } = useToast();
  const reduceMotion = useReducedMotion();

  // Arriving from a service card ("Get in touch") pre-selects that service, so
  // the page you land on is already about the thing you clicked.
  const { state } = useLocation();
  const { service, intent: incomingIntent } = useMemo(
    () => readRouterState(state),
    [state],
  );

  /*
   * Only an explicit choice is stored. Everything else is derived from the
   * router, because this component outlives the navigations that change it:
   * /contact → /contact is a `replace` and the route is keyed on the pathname,
   * so it never remounts. Storing the *derived* value instead was the bug in
   * both directions: with no service it left `intent` pointing at one that no
   * longer existed (`t.intents.service` is undefined, and reading `.label` off
   * it took the page to the error boundary), and once corrected, pressing Back
   * restored the service to the router but not to the picker, so the form sent
   * the wrong subject.
   */
  const [chosen, setChosen] = useState<IntentKey | "service" | null>(null);
  // A new navigation, including Back and Forward, drops the explicit choice,
  // so arriving from a service card always opens on that service.
  const [seenState, setSeenState] = useState(state);
  if (seenState !== state) {
    setSeenState(state);
    setChosen(null);
  }
  const [open, setOpen] = useState(false);
  const chosenOptionRef = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);

  // An explicit "service" only counts while there is one; otherwise follow the
  // router: the service it carried, the intent it named, or a role.
  const effectiveIntent: IntentKey | "service" =
    chosen && (chosen !== "service" || service)
      ? chosen
      : service
        ? "service"
        : (incomingIntent ?? "job");

  const selected: Draft =
    effectiveIntent === "service" && service
      ? service
      : t.intents[effectiveIntent as IntentKey];

  // The service, when there is one, leads the list; it's why they're here.
  const options: Array<{ key: IntentKey | "service"; label: string }> = [
    ...(service ? [{ key: "service" as const, label: service.label }] : []),
    ...INTENT_KEYS.map((key) => ({ key, label: t.intents[key].label })),
  ];

  // Clipboard needs a secure context; if it's unavailable or denied, spell the
  // address out in the toast rather than failing silently.
  const copiedTimer = useRef<number | null>(null);
  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
      setCopied(true);
      // Tracked, so a second copy inside two seconds does not let the first
      // timer clear the confirmation the second one just put up.
      if (copiedTimer.current !== null) {
        window.clearTimeout(copiedTimer.current);
      }
      copiedTimer.current = window.setTimeout(() => {
        copiedTimer.current = null;
        setCopied(false);
      }, 2000);
    } catch {
      toast({
        closeLabel: t.closeNotice,
        title: `${t.copyFailed} ${EMAIL}`,
        variant: "destructive",
      });
    }
  };
  useEffect(
    () => () => {
      if (copiedTimer.current !== null) {
        window.clearTimeout(copiedTimer.current);
      }
    },
    [],
  );

  // The form. The token is a start time the API signed when the page mounted,
  // and the request carries it back: the API measures the fill time on its
  // own clock and drops anything "filled in" faster than a person can type.
  // `q7` is the honeypot no person sees. Both are read by
  // `api/contact.js`.
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const token = useRef<Promise<FormToken | null> | null>(null);
  // Each text sent with the token it went with: the API answers "sent" for a spent token whatever it carries.
  const sentWith = useRef(new Map<string, Promise<FormToken | null>>());
  const formRef = useRef<HTMLFormElement>(null);
  // Sending disables the button, and disabling the focused element drops focus
  // to <body>. On a failure the toast is the only sign anything happened, and a
  // keyboard visitor was left at the top of the document with no way back to
  // the form but to tab through the whole page again.
  const submitRef = useRef<HTMLButtonElement>(null);
  const sentRef = useRef<HTMLParagraphElement>(null);
  // Not a bare `.focus()`: at the moment the failure branch runs, React has not
  // re-rendered yet, so the button is still `disabled` and focusing it does
  // nothing at all. The next animation frame was not reliably after the commit
  // either: on desktop focus stayed on <body>. An effect always runs after
  // the commit, so the failure branch leaves its focus move here and the
  // effect runs it once the send is over.
  const afterSend = useRef<(() => void) | null>(null);
  const restoreFocus = () => {
    afterSend.current = () => submitRef.current?.focus();
  };
  useEffect(() => {
    if (status === "sending" || !afterSend.current) return;
    const run = afterSend.current;
    afterSend.current = null;
    run();
  }, [status]);
  useEffect(() => {
    token.current = requestToken();
  }, []);

  // A field the API would refuse is marked the way the browser marks an empty
  // required one: its own validation bubble with the reason, focus on the
  // first, `aria-invalid` until the visitor types in it again. A generic
  // "try again" toast left them retrying the same typo.
  const [invalid, setInvalid] = useState<readonly TypedField[]>([]);
  const markFields = (fields: readonly TypedField[]) => {
    complain(formRef.current, fields, t.form);
    setInvalid(fields);
  };
  // The browser shows a set complaint before `submit` runs, so a language change rewrites it.
  useEffect(() => complain(formRef.current, invalid, t.form), [invalid, t.form]);
  // A deploy reload waits while a message stands unsent here and while the confirmation shows.
  const [unsent, setUnsent] = useState(() => TYPED_FIELDS.some((field) => draft[field].trim() !== ""));
  const holding = holdsReload(unsent, status);
  useEffect(() => (holding ? holdReload() : undefined), [holding]);
  const noteUnsent = () => {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    setDraft((field) => String(data.get(field) ?? ""));
    setUnsent(TYPED_FIELDS.some((field) => draft[field].trim() !== ""));
  };

  const clearMark = (event: FormEvent<HTMLFormElement>) => {
    noteUnsent();
    const el = event.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
      return;
    }
    el.setCustomValidity("");
    setInvalid((prev) =>
      prev.some((field) => field === el.name)
        ? prev.filter((field) => field !== el.name)
        : prev,
    );
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "sending") return;
    const data = new FormData(event.currentTarget);
    const typed = (field: TypedField) => String(data.get(field) ?? "").trim();
    const refused = TYPED_FIELDS.filter((field) =>
      field === "email"
        ? !EMAIL_RE.test(typed(field))
        : !typed(field) || (field === "message" && tooLong(typed(field))),
    );
    if (refused.length) {
      markFields(refused);
      formRef.current?.reportValidity();
      return;
    }
    setStatus("sending");
    const text = JSON.stringify([...TYPED_FIELDS.map(typed), effectiveIntent]);
    // Each token carries one message. `fresh` drops the one held, for a retry
    // after the API refused it.
    const send = async (fresh: boolean) => {
      if (fresh) token.current = null;
      let form = await (token.current ??= requestToken());
      // A tab left open for hours holds a token the API no longer takes, and
      // a token that failed to load is no token: ask again, an hour early.
      if (!form || Date.now() - form.wall > form.maxAgeMs - HOUR_MS) {
        token.current = requestToken();
        form = await token.current;
      }
      if (!form) throw new Error("no form token");
      // The API drops a send that comes sooner after the token than a person
      // types, so a fresh token waits that long, plus a second for the clocks
      // of two server instances. Typing a message takes longer than this.
      const wait = form.minAgeMs + 1000 - (performance.now() - form.mono);
      if (wait > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, wait));
      }
      if (token.current) sentWith.current.set(text, token.current);
      return fetch("/api/contact", {
        method: "POST",
        // Without a deadline a hung request parked the button on "Sending…"
        // forever: disabled, focus dropped, and no way to try again short of
        // reloading and retyping. An abort lands in the catch below, which
        // already restores the button, the focus and the typed message.
        signal: timeoutSignal(20000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          message: data.get("message"),
          q7: data.get("q7"),
          subject: selected.formSubject ?? selected.subject,
          intent: effectiveIntent,
          language,
          token: form.value,
        }),
      });
    };
    // The send holds a deploy reload too, or leaving the page while it is out cuts it off unanswered.
    const letGo = holdReload();
    try {
      // A text sent before goes again with its own token; a changed one needs a token no other text went with.
      const earlier = sentWith.current.get(text);
      if (earlier) token.current = earlier;
      const spent = [...sentWith.current.values()];
      let res = await send(!earlier && token.current !== null && spent.includes(token.current));
      // A refused token expired while the laptop slept or was spent by an
      // earlier message: one more try with a new one, unseen by the visitor.
      if (res.status === 403) res = await send(true);
      if (res.status === 400) {
        // The API names the fields it refused; anything else it says about a
        // 400 is not the visitor's to fix, and falls through to the toast.
        const body: unknown = await res.json().catch(() => null);
        const named =
          body && typeof body === "object" && "fields" in body
            ? (body as { fields: unknown }).fields
            : null;
        const fields = Array.isArray(named)
          ? TYPED_FIELDS.filter((field) => named.includes(field))
          : [];
        if (fields.length) {
          // Refused before it was stored, so the token is still unspent.
          sentWith.current.delete(text);
          markFields(fields);
          afterSend.current = () => formRef.current?.reportValidity();
          setStatus("idle");
          return;
        }
      }
      if (!res.ok) {
        // The API refused the token (403), or may have stored the message
        // without a notice (502, 503), so the next try fetches a new one. Any
        // other failure keeps it: a resend with the same token is stored once.
        if ([403, 502, 503].includes(res.status)) token.current = null;
        if ([403, 429, 502, 503].includes(res.status)) sentWith.current.delete(text);
        // Something filled the trap, and a person cannot see it to empty it.
        const trap = formRef.current?.elements.namedItem("q7");
        if (trap instanceof HTMLInputElement) trap.value = "";
        toast({
          closeLabel: t.closeNotice,
          title: res.status === 429 ? t.form.full : t.form.failed,
          variant: "destructive",
        });
        restoreFocus();
        setStatus("idle");
        return;
      }
      // The token is spent; the next message needs a new one.
      token.current = requestToken();
      sentWith.current.clear();
      // The form, and the focused button with it, is gone once the
      // confirmation shows. Focus goes to its title, so a screen reader reads
      // "Sent." instead of only the button, and Tab reaches the button next.
      afterSend.current = () => sentRef.current?.focus();
      setDraft(() => "");
      setUnsent(false);
      setStatus("sent");
    } catch {
      toast({
        closeLabel: t.closeNotice,
        title: t.form.failed,
        variant: "destructive",
      });
      restoreFocus();
      setStatus("idle");
    } finally {
      letGo();
    }
  };

  const reset = () => {
    formRef.current?.reset();
    setUnsent(false);
    afterSend.current = () => {
      const field = formRef.current?.elements.namedItem("name");
      if (field instanceof HTMLInputElement) field.focus();
    };
    setStatus("idle");
  };

  return (
    <section
      // The block is the whole page, so it centres in the viewport and owns
      // its own height. `section-padding` on top of the centring left 300 to
      // 400px of dead page above the footer.
      className="mx-auto flex min-h-[calc(100vh-10rem)] w-full max-w-7xl flex-col justify-center px-6 sm:px-8 md:px-12 lg:px-16"
      id="contact"
    >
      {/* Headline, the sentence the visitor finishes, then the address: one
          cascade, so the page assembles itself in reading order. The block is
          centred in the viewport because it is the whole page: top-aligned, it
          left a screen of dead space under the address. */}
      <motion.div
        className="w-full max-w-3xl"
        {...revealOnScroll(reduceMotion, stagger())}
      >
        {/* The shared page title, left-aligned for this editorial layout, so
            the type is identical to every other page's. The German line
            carries a soft hyphen (U+00AD) and only breaks there if it must. */}
        <SectionHeading
          align="left"
          className="mb-0"
          eyebrow={t.eyebrow}
          title={`${t.headlineLine1} ${t.headlineLine2}`}
        />

        {/* The visitor's half of the exchange: a line they finish. The rule on
            the left marks it as their draft rather than more of the headline. */}
        <motion.p
          className="mt-10 border-primary/35 border-l-2 pl-5 text-muted-foreground leading-snug sm:pl-6"
          style={{ fontSize: "clamp(1.15rem, 3vw, 1.75rem)" }}
          variants={REVEAL}
        >
          {t.sentenceLead}{" "}
          <Popover onOpenChange={setOpen} open={open}>
            {/* Every option is laid into one grid cell of this wrapper, so the
                cell is as wide and as tall as the longest label of the current
                language (the service label from the Services page included)
                whatever is selected. The sentence's line count therefore never
                changes and nothing below it moves; picking a subject was
                reflowing the page down to the response-time line before this.
                The copies stay `visibility: hidden`: they still size the cell,
                but they are out of the accessibility tree, unselectable and
                unclickable, so only the chosen phrase is ever read out.
                The button is a grid child of that cell rather than the cell
                itself, and hugs its own label: its box is what the focus ring
                and the custom cursor's magnet wrap, and at 1440px the cell is
                381px wide against a 81px phrase. */}
            <span className="inline-grid items-start align-baseline">
              {options.map(({ key, label }) => (
                <span
                  aria-hidden
                  className="invisible col-start-1 row-start-1"
                  key={key}
                >
                  <IntentLabel label={label} />
                </span>
              ))}
              {/* The name leads with the visible subject: the fixed string
                  alone hid which subject the form will send, and voice
                  control could not reach the button by what it shows. */}
              <PopoverTrigger asChild>
                <button
                  aria-label={`${selected.label}, ${t.changeSubject}`}
                  className="group/intent col-start-1 row-start-1 inline-grid justify-self-start rounded-sm text-left font-medium text-foreground transition-colors duration-200 ease-out hover:text-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-4 focus-visible:ring-offset-background"
                  type="button"
                >
                  <AnimatePresence initial={false}>
                    <motion.span
                      className="col-start-1 row-start-1"
                      key={effectiveIntent}
                      {...(reduceMotion ? LABEL_SWAP_STILL : LABEL_SWAP)}
                    >
                      <IntentLabel label={selected.label} />
                    </motion.span>
                  </AnimatePresence>
                </button>
              </PopoverTrigger>
            </span>
            <PopoverContent
              align="start"
              aria-label={t.changeSubject}
              className="w-72 p-1.5"
              onOpenAutoFocus={(e) => {
                // Open on the chosen subject, as the language menu opens on the current language.
                e.preventDefault();
                chosenOptionRef.current?.focus();
              }}
            >
              <div className="grid gap-0.5" onKeyDown={moveFocusInList}>
                {options.map(({ key, label }) => {
                  const isActive = key === effectiveIntent;
                  return (
                    <button
                      aria-pressed={isActive}
                      className={cn(
                        "flex min-h-[44px] items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors duration-200 ease-out",
                        isActive
                          ? "bg-primary/5 font-medium text-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                      key={key}
                      onClick={() => {
                        setChosen(key);
                        setOpen(false);
                      }}
                      ref={isActive ? chosenOptionRef : undefined}
                      type="button"
                    >
                      <span className="min-w-0 wrap-anywhere">
                        {label}
                      </span>
                      {isActive ? (
                        <Check aria-hidden className="h-4 w-4 shrink-0" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        </motion.p>

        {/* The form. Plain fields on the page column, no card around them:
            the sentence above is the subject line, so the form only needs the
            three things the sentence cannot say. Labels sit above the fields
            and stay visible, placeholders only hint. */}
        <motion.div className="mt-10 sm:mt-12" variants={REVEAL}>
          {status === "sent" ? (
            // The confirmation springs in where the form was, and a check
            // draws itself in a sage circle: the answer to "did it go?" is a
            // picture before it is a sentence. Reduced motion shows it drawn.
            <motion.div
              animate={{ opacity: 1, scale: 1, y: 0 }}
              aria-live="polite"
              className="max-w-xl rounded-2xl border border-border/60 bg-card p-6 sm:p-8"
              initial={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.96, y: 8 }
              }
              transition={
                reduceMotion
                  ? { duration: DUR.fast, ease: EASE_OUT }
                  : { ...SPRING_FLUID, opacity: { duration: DUR.fast } }
              }
            >
              <span
                aria-hidden
                className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-sage/25 text-sage-deep"
              >
                <svg
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.5}
                  viewBox="0 0 24 24"
                >
                  <motion.path
                    animate={{ pathLength: 1 }}
                    d="M5 12.5l4.5 4.5L19 7.5"
                    initial={{ pathLength: reduceMotion ? 1 : 0 }}
                    transition={{ delay: 0.15, duration: 0.45, ease: EASE_OUT }}
                  />
                </svg>
              </span>
              <p
                className="font-semibold text-lg focus:outline-hidden"
                ref={sentRef}
                tabIndex={-1}
              >
                {t.form.sentTitle}
              </p>
              <p className="mt-2 text-muted-foreground text-sm leading-relaxed">
                {t.form.sentBody}
              </p>
              <Button
                className="mt-6 rounded-lg"
                onClick={reset}
                type="button"
                variant="outline"
              >
                {t.form.sendAnother}
              </Button>
            </motion.div>
          ) : (
            <form
              className="grid max-w-xl gap-5"
              noValidate={false}
              onInput={clearMark}
              onSubmit={submit}
              ref={formRef}
            >
              {/* Read-only while sending, so what goes out is what the fields show. */}
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm">
                  <span className="font-medium">{t.form.nameLabel}</span>
                  <input
                    aria-invalid={invalid.includes("name") || undefined}
                    autoComplete="name"
                    className={FIELD}
                    defaultValue={draft.name}
                    maxLength={120}
                    name="name"
                    readOnly={status === "sending"}
                    required
                    type="text"
                  />
                </label>
                <label className="grid gap-1.5 text-sm">
                  <span className="font-medium">{t.form.emailLabel}</span>
                  <input
                    aria-invalid={invalid.includes("email") || undefined}
                    autoComplete="email"
                    className={FIELD}
                    defaultValue={draft.email}
                    maxLength={254}
                    name="email"
                    readOnly={status === "sending"}
                    required
                    type="email"
                  />
                </label>
              </div>
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">{t.form.messageLabel}</span>
                <textarea
                  aria-invalid={invalid.includes("message") || undefined}
                  className={cn(FIELD, "min-h-36 resize-y leading-relaxed")}
                  defaultValue={draft.message}
                  name="message"
                  placeholder={t.form.messagePlaceholder}
                  readOnly={status === "sending"}
                  required
                />
              </label>
              {/* Honeypot: off-screen rather than display:none, so the bots
                  that skip hidden fields still fill this one. Out of the tab
                  order and the accessibility tree for everyone else. Its name
                  and label say nothing a form filler has an answer for. */}
              <div aria-hidden className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden">
                <label>
                  Leave this empty
                  <input autoComplete="off" name="q7" tabIndex={-1} type="text" />
                </label>
              </div>
              <div>
                <Button
                  className="group rounded-lg px-6"
                  disabled={status === "sending"}
                  ref={submitRef}
                  type="submit"
                  variant="cta"
                >
                  {status === "sending" ? t.form.sending : t.form.send}
                  <ArrowRight
                    aria-hidden
                    className="transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                  />
                </Button>
              </div>
            </form>
          )}
        </motion.div>

        {/* The address stays, as the fallback: same subject, the visitor's own
            mail client. Smaller than it was, because the form is now the
            thing the page is for. */}
        <motion.div className="mt-10 sm:mt-12" variants={REVEAL}>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {t.form.orDirect}{" "}
            <a
              className="group inline-flex max-w-full items-center gap-1 font-medium text-foreground underline decoration-2 decoration-primary/30 underline-offset-[0.2em] transition-[text-decoration-color,color] duration-200 ease-out hover:text-primary hover:decoration-primary focus-visible:rounded-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-4 focus-visible:ring-offset-background"
              href={mailtoFor(selected.subject, selected.body)}
            >
              <span className="min-w-0 break-all">{EMAIL}</span>
              <ArrowUpRight
                aria-hidden
                className="h-[0.8em] w-[0.8em] shrink-0 text-primary transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </a>{" "}
            {/* The same single-cell stack as the subject trigger, for the same
                reason: the confirmation is far shorter than the invitation, so
                the cell holds the longer of the two and nothing reflows. */}
            <span className="inline-grid align-baseline">
              <span aria-hidden className="invisible col-start-1 row-start-1">
                {t.copyEmail}
              </span>
              <span aria-hidden className="invisible col-start-1 row-start-1">
                {t.copied}
              </span>
              <button
                className="col-start-1 row-start-1 inline-grid items-center justify-self-start rounded-sm text-left underline decoration-muted-foreground/40 underline-offset-2 transition-colors duration-200 ease-out hover:text-foreground hover:decoration-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background pointer-coarse:min-h-[44px]"
                onClick={copyEmail}
                type="button"
              >
                <AnimatePresence initial={false}>
                  <motion.span
                    className="col-start-1 row-start-1"
                    key={copied ? "copied" : "copy"}
                    {...(reduceMotion ? LABEL_SWAP_STILL : LABEL_SWAP)}
                  >
                    {copied ? t.copied : t.copyEmail}
                  </motion.span>
                </AnimatePresence>
              </button>
            </span>
          </p>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            {t.responseTime}
          </p>
        </motion.div>
      </motion.div>
    </section>
  );
}
