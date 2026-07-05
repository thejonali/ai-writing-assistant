import type { GrammarResult, WritingIssue, WritingProvider } from "../types";
import { fetchWithTimeout, type Fetcher, requireOk } from "./shared";

interface LanguageToolMatch {
  message: string;
  offset: number;
  length: number;
  replacements?: Array<{ value: string }>;
  rule?: { id?: string; issueType?: string; category?: { id?: string } };
}

interface LanguageToolResponse {
  matches?: LanguageToolMatch[];
}

export interface LanguageToolOptions {
  endpoint: string;
  language?: string;
  timeoutMs?: number;
  fetcher?: Fetcher;
}

function categoryFor(match: LanguageToolMatch): WritingIssue["category"] {
  const value = `${match.rule?.issueType ?? ""} ${match.rule?.category?.id ?? ""}`.toLowerCase();
  if (value.includes("misspell")) return "spelling";
  if (value.includes("punct")) return "punctuation";
  if (value.includes("style")) return "clarity";
  return "grammar";
}

export class LanguageToolProvider implements WritingProvider {
  readonly id = "language-tool";
  readonly displayName = "LanguageTool";
  readonly supports = ["spelling", "grammar", "punctuation", "clarity"] as const;
  private readonly options: Required<Omit<LanguageToolOptions, "fetcher">> & { fetcher: Fetcher };

  constructor(options: LanguageToolOptions) {
    this.options = {
      endpoint: options.endpoint,
      language: options.language ?? "en-US",
      timeoutMs: options.timeoutMs ?? 3000,
      fetcher: options.fetcher ?? fetch,
    };
  }

  async checkGrammar(text: string): Promise<GrammarResult> {
    const startedAt = performance.now();
    const body = new URLSearchParams({ text, language: this.options.language });
    const response = await fetchWithTimeout(
      this.options.fetcher,
      this.options.endpoint,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body,
      },
      this.options.timeoutMs,
    );
    await requireOk(response, this.displayName);
    const payload = (await response.json()) as LanguageToolResponse;
    const issues = (payload.matches ?? []).flatMap((match): WritingIssue[] => {
      const replacement = match.replacements?.[0]?.value;
      if (!replacement || match.offset < 0 || match.length < 1 || match.offset + match.length > text.length) {
        return [];
      }
      return [{
        id: `${this.id}:${match.rule?.id ?? "match"}:${match.offset}:${match.length}`,
        severity: "suggestion",
        category: categoryFor(match),
        message: match.message,
        originalText: text.slice(match.offset, match.offset + match.length),
        replacementText: replacement,
        reason: match.message,
        range: { start: match.offset, end: match.offset + match.length },
        providerId: this.id,
        confidence: 0.9,
      }];
    });
    return { issues, providerId: this.id, elapsedMs: performance.now() - startedAt };
  }
}
