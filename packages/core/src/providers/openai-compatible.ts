import type { RewriteAction, RewriteResult, WritingProvider } from "../types";
import { cleanRewrite, fetchWithTimeout, type Fetcher, requireOk, REWRITE_INSTRUCTIONS } from "./shared";

export interface OpenAICompatibleOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  providerLabel?: string;
  timeoutMs?: number;
  fetcher?: Fetcher;
}

export class OpenAICompatibleProvider implements WritingProvider {
  readonly id = "openai-compatible";
  readonly displayName: string;
  readonly supports = ["rewrite"] as const;
  private readonly options: Required<Omit<OpenAICompatibleOptions, "fetcher" | "providerLabel">> & { fetcher: Fetcher };

  constructor(options: OpenAICompatibleOptions) {
    this.displayName = options.providerLabel?.trim() || "Cloud provider";
    this.options = {
      baseUrl: options.baseUrl.replace(/\/$/, ""),
      apiKey: options.apiKey,
      model: options.model,
      timeoutMs: options.timeoutMs ?? 30000,
      fetcher: options.fetcher ?? fetch,
    };
  }

  async rewrite(text: string, action: RewriteAction): Promise<RewriteResult> {
    const response = await fetchWithTimeout(
      this.options.fetcher,
      `${this.options.baseUrl}/chat/completions`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.options.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: this.options.model,
          messages: [
            { role: "system", content: `${REWRITE_INSTRUCTIONS[action]} Return only the rewritten text.` },
            { role: "user", content: text },
          ],
          temperature: 0.2,
        }),
      },
      this.options.timeoutMs,
    );
    await requireOk(response, this.displayName);
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return {
      originalText: text,
      rewrittenText: cleanRewrite(payload.choices?.[0]?.message?.content ?? ""),
      action,
      providerId: this.id,
    };
  }
}
