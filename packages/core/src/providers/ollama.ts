import type { RewriteAction, RewriteResult, WritingProvider } from "../types";
import { cleanRewrite, fetchWithTimeout, type Fetcher, requireOk, REWRITE_INSTRUCTIONS } from "./shared";

export interface OllamaOptions {
  endpoint: string;
  model: string;
  timeoutMs?: number;
  fetcher?: Fetcher;
}

export class OllamaProvider implements WritingProvider {
  readonly id = "ollama";
  readonly displayName = "Ollama";
  readonly supports = ["rewrite"] as const;
  private readonly options: Required<Omit<OllamaOptions, "fetcher">> & { fetcher: Fetcher };

  constructor(options: OllamaOptions) {
    this.options = {
      endpoint: options.endpoint.replace(/\/$/, ""),
      model: options.model,
      timeoutMs: options.timeoutMs ?? 30000,
      fetcher: options.fetcher ?? fetch,
    };
  }

  async rewrite(text: string, action: RewriteAction): Promise<RewriteResult> {
    const response = await fetchWithTimeout(
      this.options.fetcher,
      `${this.options.endpoint}/api/generate`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: this.options.model,
          stream: false,
          prompt: `${REWRITE_INSTRUCTIONS[action]} Return only the rewritten text.\n\nText:\n${text}`,
        }),
      },
      this.options.timeoutMs,
    );
    await requireOk(response, this.displayName);
    const payload = (await response.json()) as { response?: string };
    return {
      originalText: text,
      rewrittenText: cleanRewrite(payload.response ?? ""),
      action,
      providerId: this.id,
    };
  }
}
