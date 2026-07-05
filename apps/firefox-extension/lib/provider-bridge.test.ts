import { describe, expect, it } from "vitest";
import { handleProviderRequest, isProviderRequest, requiredDataPermissions } from "./provider-bridge";
import { DEFAULT_SETTINGS } from "./settings";

describe("provider bridge", () => {
  it("rejects malformed or unsupported runtime messages", () => {
    expect(isProviderRequest(null)).toBe(false);
    expect(isProviderRequest({ type: "rewrite", text: "draft", action: "delete-everything" })).toBe(false);
    expect(isProviderRequest({ type: "rewrite", text: "draft", action: "concise" })).toBe(true);
  });

  it("does not make LanguageTool requests while the provider is disabled", async () => {
    await expect(handleProviderRequest(
      { type: "check-language-tool", text: "draft" },
      DEFAULT_SETTINGS,
    )).resolves.toEqual({ ok: false, error: "LanguageTool is disabled." });
  });

  it("does not make rewrite requests while the selected provider is disabled", async () => {
    await expect(handleProviderRequest(
      { type: "rewrite", text: "draft", action: "concise" },
      DEFAULT_SETTINGS,
    )).resolves.toEqual({ ok: false, error: "Ollama is disabled." });
  });

  it("requires credential permission only for cloud rewrites", () => {
    expect(requiredDataPermissions(
      { type: "rewrite", text: "draft", action: "concise" },
      DEFAULT_SETTINGS,
    )).toEqual(["personalCommunications", "websiteContent"]);
    expect(requiredDataPermissions(
      { type: "rewrite", text: "draft", action: "concise" },
      { ...DEFAULT_SETTINGS, rewriteProvider: "cloud" },
    )).toEqual(["authenticationInfo", "personalCommunications", "websiteContent"]);
  });
});
