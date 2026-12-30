import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

vi.mock("../../server/auth", () => ({
  isAuthenticated: (req: any, res: any, next: any) => {
    const sub = req.get("x-test-user");
    if (!sub) return res.status(401).json({ message: "Unauthorized" });
    req.user = { claims: { sub, email: "member@example.com" } };
    next();
  },
}));

import { registerFeedbackRoutes } from "../../server/feedbackRoutes";

const github = vi.fn();
let app: express.Express;

const send = (body: object, user = "u1") => request(app).post("/api/feedback").set("x-test-user", user).send(body);
const filed = () => JSON.parse(github.mock.calls[0][1].body);

beforeEach(() => {
  vi.stubEnv("FEEDBACK_GITHUB_REPO", "me/inbox");
  vi.stubEnv("FEEDBACK_GITHUB_TOKEN", "secret");
  github.mockReset().mockResolvedValue(new Response("{}", { status: 201 }));
  vi.stubGlobal("fetch", github);
  app = express();
  app.use(express.json());
  registerFeedbackRoutes(app);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("feedback", () => {
  test("files a labeled issue, without the email unless a reply is OK", async () => {
    expect((await send({ kind: "bug", message: "Odds are wrong", page: "/picks" })).status).toBe(201);
    expect(github.mock.calls[0][0]).toBe("https://api.github.com/repos/me/inbox/issues");
    expect(filed()).toMatchObject({ title: "Odds are wrong", labels: ["ParlayConch", "bug"] });
    expect(filed().body).toContain("Page: /picks");
    expect(filed().body).not.toContain("member@example.com");

    github.mockClear();
    await send({ kind: "idea", message: "Dark mode please", canReply: true });
    expect(filed().body).toContain("Reply to: member@example.com");
  });

  test("keeps the message inside a code block it can't close", async () => {
    await send({ kind: "other", message: "Hi\n````\n@someone see #1" });
    expect(filed().body.startsWith("`````text\nHi\n````\n@someone see #1\n`````\n")).toBe(true);
  });

  test("needs a signed-in member and valid input", async () => {
    expect((await request(app).post("/api/feedback").send({ kind: "bug", message: "Hello there" })).status).toBe(401);
    expect((await send({ kind: "bug", message: "  hi " })).status).toBe(400);
    expect((await send({ kind: "spam", message: "Hello there" })).status).toBe(400);
    expect((await send({ kind: "bug", message: "Hello there", page: "/reset?token=abc" })).status).toBe(400);
    expect(github).not.toHaveBeenCalled();
  });

  test("is off until configured", async () => {
    const enabled = async () => (await request(app).get("/api/feedback").set("x-test-user", "u1")).body.enabled;
    expect(await enabled()).toBe(true);
    vi.stubEnv("FEEDBACK_GITHUB_TOKEN", "");
    expect(await enabled()).toBe(false);
    expect((await send({ kind: "bug", message: "Hello there" })).status).toBe(503);
  });

  test("reports a GitHub failure without leaking details", async () => {
    github.mockResolvedValue(new Response("Bad credentials secret", { status: 401 }));
    const res = await send({ kind: "bug", message: "Hello there" });
    expect(res.status).toBe(502);
    expect(res.text).not.toMatch(/secret|credentials/i);
  });

  test("limits each member separately", async () => {
    for (let i = 0; i < 10; i++) expect((await send({ kind: "bug", message: "Hello there" })).status).toBe(201);
    expect((await send({ kind: "bug", message: "Hello there" })).status).toBe(429);
    expect((await send({ kind: "bug", message: "Hello there" }, "u2")).status).toBe(201);
  });
});
