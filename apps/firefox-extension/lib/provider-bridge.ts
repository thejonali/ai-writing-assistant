import {
  LanguageToolProvider,
  OllamaProvider,
  OpenAICompatibleProvider,
  type GrammarResult,
  type RewriteAction,
  type RewriteResult,
} from "@ai-writing-assistant/core";
import type { ExtensionSettings } from "./settings";

export type ProviderRequest =
  | { type: "check-language-tool"; text: string }
  | { type: "rewrite"; text: string; action: RewriteAction };

export type ProviderResponse =
  | { ok: true; grammar: GrammarResult }
  | { ok: true; rewrite: RewriteResult }
  | { ok: false; error: string };

export type ProviderDataPermission =
  | "authenticationInfo"
  | "personalCommunications"
  | "websiteContent";

const REWRITE_ACTIONS = new Set<RewriteAction>([
  "fix-grammar",
  "improve-clarity",
  "professional",
  "concise",
  "friendly",
  "direct",
]);

export function requiredDataPermissions(
  request: ProviderRequest,
  settings: ExtensionSettings,
): ProviderDataPermission[] {
  const permissions: ProviderDataPermission[] = ["personalCommunications", "websiteContent"];
  if (request.type === "rewrite" && settings.rewriteProvider === "cloud") {
    permissions.unshift("authenticationInfo");
  }
  return permissions;
}

export async function handleProviderRequest(
  request: ProviderRequest,
  settings: ExtensionSettings,
): Promise<ProviderResponse> {
  try {
    if (request.type === "check-language-tool") {
      if (!settings.languageTool.enabled) throw new Error("LanguageTool is disabled.");
      const provider = new LanguageToolProvider(settings.languageTool);
      return { ok: true, grammar: await provider.checkGrammar!(request.text) };
    }

    if (settings.rewriteProvider === "ollama") {
      if (!settings.ollama.enabled) throw new Error("Ollama is disabled.");
      const provider = new OllamaProvider(settings.ollama);
      return { ok: true, rewrite: await provider.rewrite!(request.text, request.action) };
    }

    if (!settings.cloud.enabled) throw new Error("The cloud provider is disabled.");
    if (!settings.cloud.baseUrl || !settings.cloud.apiKey || !settings.cloud.model) {
      throw new Error("The cloud provider configuration is incomplete.");
    }
    const provider = new OpenAICompatibleProvider(settings.cloud);
    return { ok: true, rewrite: await provider.rewrite!(request.text, request.action) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The provider request failed." };
  }
}

export function isProviderRequest(value: unknown): value is ProviderRequest {
  if (!value || typeof value !== "object") return false;
  const request = value as Record<string, unknown>;
  if (request.type === "check-language-tool") return typeof request.text === "string";
  return request.type === "rewrite" &&
    typeof request.text === "string" &&
    REWRITE_ACTIONS.has(request.action as RewriteAction);
}
