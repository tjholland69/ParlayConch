import { z } from "zod";

export const FEEDBACK_KINDS = [
  { value: "bug", label: "Something's broken" },
  { value: "idea", label: "Idea" },
  { value: "other", label: "Something else" },
] as const;

export const FEEDBACK_MAX = 4000;

export const feedbackSchema = z
  .object({
    kind: z.enum(["bug", "idea", "other"]),
    message: z.string().trim().min(5, "Tell us a little more").max(FEEDBACK_MAX, `Keep it under ${FEEDBACK_MAX} characters`),
    // The path only: query strings can carry tokens.
    page: z.string().max(200).regex(/^\/[\w\-/]*$/).optional(),
    canReply: z.boolean().default(false),
  })
  .strict();

export type FeedbackInput = z.input<typeof feedbackSchema>;
