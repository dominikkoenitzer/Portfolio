import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// No mail leaves the test.
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail: async () => ({}) }) },
}));
vi.mock("@vercel/blob", () => import("./fake-blob"));

import handler from "../../api/contact.js";
import { blobStore } from "./fake-blob";

// What the gate in front of the form does today: a mistake here either refuses
// every real message or lets any other site post one from a visitor's browser.

const HOST = "site.example";
const stored = (): object[] => blobStore.read("contact/limits/day.json")?.messages ?? [];

type Reply = { status: number; body: unknown };

const replyTo = (reply: Reply) => {
  const res = {
    json(payload: unknown) {
      reply.body = payload;
      return res;
    },
    setHeader() {},
    status(code: number) {
      reply.status = code;
      return res;
    },
  };
  return res;
};

async function formToken(): Promise<string> {
  const reply: Reply = { status: 0, body: null };
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() - 60_000);
  await handler({ headers: {}, method: "GET" }, replyTo(reply));
  clock.mockRestore();
  return (reply.body as { token: string }).token;
}

let sender = 0;
async function post(headers: Record<string, string | string[]>): Promise<Reply> {
  sender += 1;
  const reply: Reply = { status: 0, body: null };
  await handler(
    {
      body: {
        email: "ann@example.com",
        intent: "job",
        language: "en",
        message: "Hello, a real message.",
        name: "Ann",
        subject: "Role",
        token: await formToken(),
        website: "",
      },
      headers: { "x-forwarded-for": `203.0.113.${sender}`, ...headers },
      method: "POST",
    },
    replyTo(reply),
  );
  return reply;
}

beforeEach(() => {
  blobStore.reset();
  vi.stubEnv("GMAIL_USER", "someone@example.com");
  vi.stubEnv("GMAIL_APP_PASSWORD", "app-password");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const JSON_TYPE = { "content-type": "application/json" };

describe("contact API origin check", () => {
  it("takes a message whose Origin is the host it was sent to", async () => {
    const reply = await post({ ...JSON_TYPE, host: HOST, origin: `https://${HOST}` });
    expect(reply.status).toBe(200);
    expect(stored()).toHaveLength(1);
  });

  it("takes a message with no Origin at all", async () => {
    const reply = await post({ ...JSON_TYPE, host: HOST });
    expect(reply.status).toBe(200);
    expect(stored()).toHaveLength(1);
  });

  it("compares host names without regard to case", async () => {
    const reply = await post({ ...JSON_TYPE, host: "Site.Example", origin: `https://${HOST}` });
    expect(reply.status).toBe(200);
  });

  it("takes the domain from X-Forwarded-Host, also from a joined list", async () => {
    const reply = await post({
      ...JSON_TYPE,
      host: "internal.example",
      origin: `https://${HOST}`,
      "x-forwarded-host": `proxy.example, ${HOST}`,
    });
    expect(reply.status).toBe(200);
    expect(stored()).toHaveLength(1);
  });

  it("refuses another site and stores nothing", async () => {
    const reply = await post({ ...JSON_TYPE, host: HOST, origin: "https://elsewhere.example" });
    expect(reply.status).toBe(403);
    expect(stored()).toHaveLength(0);
  });

  it("refuses an Origin on another port of the same host", async () => {
    const reply = await post({ ...JSON_TYPE, host: HOST, origin: `https://${HOST}:8443` });
    expect(reply.status).toBe(403);
  });

  it("refuses an Origin that is not an address", async () => {
    const reply = await post({ ...JSON_TYPE, host: HOST, origin: "null" });
    expect(reply.status).toBe(403);
    expect(stored()).toHaveLength(0);
  });
});

describe("contact API content type", () => {
  it("refuses a plain form post, which no browser preflights", async () => {
    const reply = await post({
      "content-type": "application/x-www-form-urlencoded",
      host: HOST,
      origin: `https://${HOST}`,
    });
    expect(reply.status).toBe(415);
    expect(stored()).toHaveLength(0);
  });

  it("refuses a request with no content type", async () => {
    const reply = await post({ host: HOST });
    expect(reply.status).toBe(415);
  });

  it("takes JSON with a charset", async () => {
    const reply = await post({ "content-type": "application/json; charset=utf-8", host: HOST });
    expect(reply.status).toBe(200);
  });
});
