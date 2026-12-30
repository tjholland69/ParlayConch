import type { Express, Request } from "express";
import rateLimit from "express-rate-limit";
import { feedbackSchema } from "@shared/feedback";
import { isAuthenticated } from "./auth";
import { logger } from "./logger";
import { feedbackIssue, feedbackTarget, sendFeedback } from "./services/feedback";

const claims = (req: Request): { sub: string; email?: string | null } => (req.user as any).claims;

/** Registered ahead of the act-for middleware, so feedback is always from whoever is really signed in. */
export function registerFeedbackRoutes(app: Express): void {
  const limiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => claims(req as Request).sub,
    message: { message: "That's a lot of feedback! Please try again in an hour." },
  });

  // The button only shows when feedback has somewhere to go.
  app.get("/api/feedback", isAuthenticated, (_req, res) => {
    res.json({ enabled: feedbackTarget() !== null });
  });

  app.post("/api/feedback", isAuthenticated, limiter, async (req, res) => {
    const target = feedbackTarget();
    if (!target) return res.status(503).json({ message: "Feedback isn't available right now." });
    const parsed = feedbackSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0]?.message ?? "Invalid input" });
    try {
      const { sub, email } = claims(req);
      await sendFeedback(target, feedbackIssue(parsed.data, { userId: sub, email, userAgent: req.get("user-agent") }));
      res.status(201).json({ message: "Sent" });
    } catch (err) {
      // The message itself is never logged.
      logger.error({ err }, "[feedback] couldn't file feedback");
      res.status(502).json({ message: "Couldn't send your feedback. Please try again in a few minutes." });
    }
  });
}
