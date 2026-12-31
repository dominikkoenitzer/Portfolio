import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { callComponent, findElement } from "@/lib/fake-hooks";

const page = vi.hoisted(() => ({ language: "en" }));

vi.mock("framer-motion", async (actual) => ({ ...(await actual<object>()), useReducedMotion: () => false }));
vi.mock("react-router-dom", () => ({ useLocation: () => ({ state: null }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => {} }) }));
vi.mock("@/lib/language-context", () => ({ useLanguage: () => ({ language: page.language }) }));
vi.mock("@/lib/translations", () => {
  const words = (lang: string) => new Proxy({}, { get: (_, key) => `${lang} ${String(key)}` });
  const contact = (lang: string) => ({
    ...Object.fromEntries(["eyebrow", "headlineLine1", "headlineLine2", "sentenceLead", "changeSubject"].map((key) => [key, `${lang} ${key}`])),
    form: words(lang),
    intents: { job: words(lang), freelance: words(lang), collab: words(lang), other: words(lang) },
  });
  return { translations: { en: { contact: contact("en") }, de: { contact: contact("de") } } };
});

const { ContactSection } = await import("./ContactSection");

afterEach(() => {
  vi.unstubAllGlobals();
  page.language = "en";
});

// Call order of the section's own states: chosen, seenState, open, copied, status, invalid, unsent.
const states = (status: string, invalid: string[] = []) => [null, null, false, false, status, invalid, false];

type Field = { name: string; value: string; validationMessage: string; setCustomValidity: (text: string) => void };

// The three typed fields and a form that hands them out by name, as the browser's form does.
function fakePage(values: Record<string, string>) {
  class FakeInput {
    name = "";
    value = "";
    validationMessage = "";
    setCustomValidity(text: string) {
      this.validationMessage = text;
    }
  }
  class FakeTextArea extends FakeInput {}
  const fields = new Map<string, Field>();
  for (const name of ["name", "email", "message", "q7"]) {
    const field = name === "message" ? new FakeTextArea() : new FakeInput();
    Object.assign(field, { name, value: values[name] ?? "" });
    fields.set(name, field);
  }
  const form = { elements: { namedItem: (name: string) => fields.get(name) ?? null }, reportValidity: () => false, reset: () => {} };
  // A snapshot of the fields at construction, as the real FormData takes one.
  class FakeFormData {
    private values: Map<string, string>;
    constructor() {
      this.values = new Map([...fields].map(([name, field]) => [name, field.value]));
    }
    get(name: string) {
      return this.values.get(name) ?? null;
    }
  }
  const posted: Record<string, unknown>[] = [];
  let answer: (res: Response) => void = () => {};
  vi.stubGlobal("HTMLInputElement", FakeInput);
  vi.stubGlobal("HTMLTextAreaElement", FakeTextArea);
  vi.stubGlobal("FormData", FakeFormData);
  vi.stubGlobal("window", { setTimeout: (run: () => void) => (run(), 1), clearTimeout: () => {} });
  vi.stubGlobal(
    "fetch",
    vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method !== "POST") {
        return Promise.resolve(Response.json({ token: "made-up-token", minAgeMs: 0, maxAgeMs: 4 * 60 * 60 * 1000 }));
      }
      posted.push(JSON.parse(String(init.body)));
      return new Promise<Response>((resolve) => {
        answer = resolve;
      });
    }),
  );
  return { fields, form, posted, answer: (res: Response) => answer(res) };
}

type Tree = ReturnType<typeof callComponent>["tree"];
const byName = (tree: Tree, name: string) =>
  findElement(tree, (el) => el.props.name === name) as ReactElement<Record<string, unknown>>;
const formOf = (tree: Tree) => findElement(tree, (el) => el.type === "form") as ReactElement<Record<string, unknown>>;

// One render of the section with its form ref pointing at the fake form, effects run.
function render(form: object, status = "idle", invalid: string[] = []) {
  const { tree, effects } = callComponent(ContactSection, {}, states(status, invalid));
  (formOf(tree).props.ref as { current: unknown }).current = form;
  for (const effect of effects) effect();
  return tree;
}

// Typing as the browser takes it: a read-only field keeps its text.
function type(tree: Tree, field: Field, text: string) {
  if (byName(tree, field.name).props.readOnly) return;
  field.value += text;
  (formOf(tree).props.onInput as (event: unknown) => void)({ target: field });
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("ContactSection while the message is on its way", () => {
  it("sends what the fields show when the visitor typed on after Send", async () => {
    const fake = fakePage({ name: "Test Person", email: "someone@example.test", message: "Hello there." });
    const idle = render(fake.form);
    void (formOf(idle).props.onSubmit as (event: unknown) => Promise<void>)({
      currentTarget: fake.form,
      preventDefault: () => {},
    });
    for (let i = 0; i < 20 && fake.posted.length === 0; i++) await flush();
    expect(fake.posted).toHaveLength(1);

    const sending = render(fake.form, "sending");
    const field = (name: string) => fake.fields.get(name) as Field;
    type(sending, field("message"), " One more sentence.");
    type(sending, field("name"), " Junior");
    type(sending, field("email"), "x");
    fake.answer(Response.json({ ok: true }));
    await flush();

    expect(fake.posted[0]).toMatchObject({
      name: field("name").value,
      email: field("email").value,
      message: field("message").value,
    });
  });
});

describe("ContactSection when nothing may get lost", () => {
  const send = (tree: Tree, form: object) =>
    (formOf(tree).props.onSubmit as (event: unknown) => Promise<void>)({ currentTarget: form, preventDefault: () => {} });

  it("empties the trap after a refusal, so the next try goes through", async () => {
    const fake = fakePage({ name: "Test Person", email: "someone@example.test", message: "Hello.", q7: "filled in" });
    const sent = send(render(fake.form), fake.form);
    for (let i = 0; i < 20 && fake.posted.length === 0; i++) await flush();
    expect(fake.posted[0]).toMatchObject({ q7: "filled in" });
    fake.answer(Response.json({ error: "Not sent" }, { status: 422 }));
    await sent;
    expect(fake.fields.get("q7")?.value).toBe("");
    expect(fake.fields.get("message")?.value).toBe("Hello.");
  });

  it("says that a message is too long, and neither cuts nor sends it", async () => {
    const fake = fakePage({ name: "Test Person", email: "someone@example.test", message: "x".repeat(5001) });
    const tree = render(fake.form);
    expect(byName(tree, "message").props.maxLength).toBeUndefined();
    await send(tree, fake.form);
    expect(fake.posted).toHaveLength(0);
    expect(fake.fields.get("message")?.validationMessage).toBe("en messageLong");
  });

  it("holds the typed text for the next time the page opens, until it is sent", async () => {
    const fake = fakePage({ name: "Test Person", email: "someone@example.test", message: "" });
    const tree = render(fake.form);
    type(tree, fake.fields.get("message") as Field, "Half a thought");
    const again = render(fake.form);
    expect(["name", "email", "message"].map((name) => byName(again, name).props.defaultValue)).toEqual([
      "Test Person",
      "someone@example.test",
      "Half a thought",
    ]);
    const sent = send(again, fake.form);
    for (let i = 0; i < 20 && fake.posted.length === 0; i++) await flush();
    fake.answer(Response.json({ ok: true }));
    await sent;
    expect(byName(render(fake.form), "message").props.defaultValue).toBe("");
  });
});

describe("ContactSection field complaints", () => {
  it("speaks the new language after a switch", () => {
    const fake = fakePage({ name: "Test Person", email: "a@b", message: "Hello there." });
    const english = render(fake.form);
    void (formOf(english).props.onSubmit as (event: unknown) => Promise<void>)({
      currentTarget: fake.form,
      preventDefault: () => {},
    });
    const email = fake.fields.get("email") as Field;
    expect(email.validationMessage).toBe("en emailInvalid");

    page.language = "de";
    render(fake.form, "idle", ["email"]);
    expect(email.validationMessage).toBe("de emailInvalid");
  });

  it("follows every switch for each field still refused, and leaves one no longer refused clear", () => {
    const fake = fakePage({ name: "", email: "a@b", message: "" });
    const english = render(fake.form);
    void (formOf(english).props.onSubmit as (event: unknown) => Promise<void>)({
      currentTarget: fake.form,
      preventDefault: () => {},
    });
    const [name, email, message] = ["name", "email", "message"].map((key) => fake.fields.get(key) as Field);

    page.language = "de";
    const german = render(fake.form, "idle", ["name", "email", "message"]);
    expect([name, email, message].map((field) => field.validationMessage)).toEqual([
      "de fieldEmpty",
      "de emailInvalid",
      "de fieldEmpty",
    ]);

    type(german, name, "Test Person");
    page.language = "en";
    render(fake.form, "idle", ["email", "message"]);
    expect([name, email, message].map((field) => field.validationMessage)).toEqual([
      "",
      "en emailInvalid",
      "en fieldEmpty",
    ]);
  });
});
