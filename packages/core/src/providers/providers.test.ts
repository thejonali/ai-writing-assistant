import { describe, expect, it, vi } from "vitest";
import { LanguageToolProvider } from "./language-tool";
import { OllamaProvider } from "./ollama";
import { OpenAICompatibleProvider } from "./openai-compatible";

describe("provider clients", () => {
  it("maps actionable LanguageTool matches into shared issues", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      matches: [
        {
          message: "Possible spelling mistake",
          offset: 0,
          length: 3,
          replacements: [{ value: "the" }],
          rule: { id: "MORFOLOGIK_RULE_EN_US", issueType: "misspelling" },
        },
        { message: "No replacement", offset: 4, length: 5, replacements: [] },
      ],
    }), { status: 200 }));
    const provider = new LanguageToolProvider({ endpoint: "http://localhost:8081/v2/check", fetcher });

    const result = await provider.checkGrammar!("teh draft");

    expect(result.issues).toMatchObject([{
      originalText: "teh",
      replacementText: "the",
      category: "spelling",
      providerId: "language-tool",
      range: { start: 0, end: 3 },
    }]);
    expect(fetcher).toHaveBeenCalledWith(
      "http://localhost:8081/v2/check",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("requests and cleans an Ollama rewrite", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ response: "```text\nA concise draft.\n```" }), { status: 200 }),
    );
    const provider = new OllamaProvider({ endpoint: "http://localhost:11434/", model: "llama3.2", fetcher });

    const result = await provider.rewrite!("This is a draft that is concise.", "concise");

    expect(result.rewrittenText).toBe("A concise draft.");
    expect(fetcher).toHaveBeenCalledWith(
      "http://localhost:11434/api/generate",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("sends credentials only in an explicit OpenAI-compatible request", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: "A professional draft." } }],
    }), { status: 200 }));
    const provider = new OpenAICompatibleProvider({
      baseUrl: "https://example.test/v1/",
      apiKey: "secret",
      model: "example-model",
      fetcher,
    });

    const result = await provider.rewrite!("draft", "professional");

    expect(result.rewrittenText).toBe("A professional draft.");
    expect(fetcher).toHaveBeenCalledWith(
      "https://example.test/v1/chat/completions",
      expect.objectContaining({
        headers: expect.objectContaining({ authorization: "Bearer secret" }),
      }),
    );
  });

  it("surfaces provider HTTP failures without leaking unbounded response bodies", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("invalid endpoint", { status: 404 }),
    );
    const provider = new OllamaProvider({ endpoint: "http://localhost:11434", model: "model", fetcher });

    await expect(provider.rewrite!("draft", "direct")).rejects.toThrow(
      "Ollama request failed (404): invalid endpoint",
    );
  });
});
