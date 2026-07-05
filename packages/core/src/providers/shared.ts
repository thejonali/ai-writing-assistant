import type { RewriteAction } from "../types";

export type Fetcher = typeof fetch;

export const REWRITE_INSTRUCTIONS: Record<RewriteAction, string> = {
  "fix-grammar": "Correct grammar, spelling, and punctuation without changing the meaning.",
  "improve-clarity": "Improve clarity and sentence structure without adding new claims.",
  professional: "Rewrite in a polished, professional tone.",
  concise: "Make the text more concise while preserving its meaning.",
  friendly: "Rewrite in a warm, friendly tone.",
  direct: "Rewrite in a clear, direct tone.",
};

export function cleanRewrite(value: string): string {
  const trimmed = value.trim();
  const fenced = trimmed.match(/^```(?:text)?\s*([\s\S]*?)\s*```$/i);
  const result = (fenced?.[1] ?? trimmed).trim();
  if (!result) throw new Error("The provider returned an empty rewrite.");
  return result;
}

export async function fetchWithTimeout(
  fetcher: Fetcher,
  input: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetcher(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function requireOk(response: Response, provider: string): Promise<void> {
  if (response.ok) return;
  const detail = (await response.text()).trim().slice(0, 240);
  throw new Error(`${provider} request failed (${response.status})${detail ? `: ${detail}` : "."}`);
}
