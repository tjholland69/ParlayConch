import type { z } from "zod";
import type { feedbackSchema } from "@shared/feedback";

type Feedback = z.output<typeof feedbackSchema>;

/** Matches the label the feedback repo files this site's messages under. */
const PROJECT_LABEL = "ParlayConch";

/** Where feedback goes, or null when it isn't set up. The repo must be private: messages can hold personal details. */
export function feedbackTarget(): { repo: string; token: string } | null {
  const repo = process.env.FEEDBACK_GITHUB_REPO?.trim();
  const token = process.env.FEEDBACK_GITHUB_TOKEN?.trim();
  return repo && token && /^[\w.-]+\/[\w.-]+$/.test(repo) ? { repo, token } : null;
}

/** A code block nothing in the text can close, so @names, links and #numbers in it stay inert on GitHub. */
function verbatim(text: string): string {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}text\n${text}\n${fence}`;
}

export function feedbackIssue(input: Feedback, from: { userId: string; email?: string | null; userAgent?: string }) {
  const line = input.message.split("\n")[0].replace(/\s+/g, " ").trim();
  const details = [
    `Page: ${input.page ?? "unknown"}`,
    `Account: ${from.userId}`,
    `Reply to: ${input.canReply && from.email ? from.email : "no reply wanted"}`,
    `Browser: ${(from.userAgent ?? "unknown").replace(/\s+/g, " ").slice(0, 300)}`,
  ].join("\n");
  return {
    title: line.length > 80 ? `${line.slice(0, 79).trimEnd()}…` : line,
    body: `${verbatim(input.message)}\n\n${verbatim(details)}`,
    labels: [PROJECT_LABEL, input.kind],
  };
}

/** Files the issue. Not retried: a slow success would be filed twice. */
export async function sendFeedback(target: { repo: string; token: string }, issue: ReturnType<typeof feedbackIssue>): Promise<void> {
  const res = await fetch(`https://api.github.com/repos/${target.repo}/issues`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${target.token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "parlayconch-feedback",
    },
    body: JSON.stringify(issue),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
}
