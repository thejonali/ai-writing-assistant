import "./style.css";
import type { ProviderRequest, ProviderResponse } from "../../lib/provider-bridge";
import type { ProviderDataPermission } from "../../lib/provider-bridge";
import { loadSettings, saveSettings, type ExtensionSettings } from "../../lib/settings";

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing settings element: ${selector}`);
  return element;
}

const form = requiredElement<HTMLFormElement>("#settings-form");
const enabled = requiredElement<HTMLInputElement>("#enabled");
const checkDelay = requiredElement<HTMLSelectElement>("#check-delay");
const status = requiredElement<HTMLOutputElement>("#status");

function requiredInput(id: string): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>(`#${id}`);
  if (!input) throw new Error(`Missing settings input: ${id}`);
  return input;
}

const languageToolEnabled = requiredInput("language-tool-enabled");
const languageToolEndpoint = requiredInput("language-tool-endpoint");
const languageToolLanguage = requiredInput("language-tool-language");
const ollamaEnabled = requiredInput("ollama-enabled");
const ollamaEndpoint = requiredInput("ollama-endpoint");
const ollamaModel = requiredInput("ollama-model");
const cloudEnabled = requiredInput("cloud-enabled");
const cloudBaseUrl = requiredInput("cloud-base-url");
const cloudApiKey = requiredInput("cloud-api-key");
const cloudModel = requiredInput("cloud-model");
const cloudLabel = requiredInput("cloud-label");
const rewriteProvider = requiredElement<HTMLSelectElement>("#rewrite-provider");

function readForm(previous: ExtensionSettings): ExtensionSettings {
  return {
    enabled: enabled.checked,
    checkDelayMs: Number(checkDelay.value),
    languageTool: {
      ...previous.languageTool,
      enabled: languageToolEnabled.checked,
      endpoint: languageToolEndpoint.value.trim(),
      language: languageToolLanguage.value.trim() || "en-US",
    },
    ollama: {
      ...previous.ollama,
      enabled: ollamaEnabled.checked,
      endpoint: ollamaEndpoint.value.trim(),
      model: ollamaModel.value.trim(),
    },
    cloud: {
      ...previous.cloud,
      enabled: cloudEnabled.checked,
      baseUrl: cloudBaseUrl.value.trim(),
      apiKey: cloudApiKey.value,
      model: cloudModel.value.trim(),
      providerLabel: cloudLabel.value.trim() || "Cloud provider",
    },
    rewriteProvider: rewriteProvider.value === "cloud" ? "cloud" : "ollama",
  };
}

function showStatus(message: string, isError = false): void {
  status.textContent = message;
  status.classList.toggle("error", isError);
}

async function requestProviderConsent(includeAuthentication: boolean): Promise<boolean> {
  const dataCollection: ProviderDataPermission[] = ["personalCommunications", "websiteContent"];
  if (includeAuthentication) dataCollection.unshift("authenticationInfo");
  return browser.permissions.request(
    { data_collection: dataCollection } as unknown as Parameters<typeof browser.permissions.request>[0],
  );
}

async function testProvider(request: ProviderRequest, provider: ExtensionSettings["rewriteProvider"] | "language-tool") {
  const consented = await requestProviderConsent(provider === "cloud");
  if (!consented) {
    showStatus("Provider access was not enabled because data permission was denied.", true);
    return;
  }
  const current = readForm(await loadSettings());
  if (provider === "language-tool") {
    current.languageTool.enabled = true;
    languageToolEnabled.checked = true;
  } else {
    current.rewriteProvider = provider;
    current[provider].enabled = true;
    rewriteProvider.value = provider;
    if (provider === "ollama") ollamaEnabled.checked = true;
    else cloudEnabled.checked = true;
  }
  await saveSettings(current);
  showStatus("Testing connection…");
  try {
    const response = await browser.runtime.sendMessage(request) as ProviderResponse;
    showStatus(response.ok ? "Connection succeeded" : response.error, !response.ok);
  } catch (error) {
    showStatus(error instanceof Error ? error.message : "The connection test failed.", true);
  }
}

void loadSettings().then((settings) => {
  enabled.checked = settings.enabled;
  checkDelay.value = String(settings.checkDelayMs);
  languageToolEnabled.checked = settings.languageTool.enabled;
  languageToolEndpoint.value = settings.languageTool.endpoint;
  languageToolLanguage.value = settings.languageTool.language;
  ollamaEnabled.checked = settings.ollama.enabled;
  ollamaEndpoint.value = settings.ollama.endpoint;
  ollamaModel.value = settings.ollama.model;
  cloudEnabled.checked = settings.cloud.enabled;
  cloudBaseUrl.value = settings.cloud.baseUrl;
  cloudApiKey.value = settings.cloud.apiKey;
  cloudModel.value = settings.cloud.model;
  cloudLabel.value = settings.cloud.providerLabel;
  rewriteProvider.value = settings.rewriteProvider;
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (languageToolEnabled.checked || ollamaEnabled.checked || cloudEnabled.checked) {
    const consented = await requestProviderConsent(cloudEnabled.checked);
    if (!consented) {
      showStatus("Network providers were not enabled because data permission was denied.", true);
      return;
    }
  }
  const next = readForm(await loadSettings());
  await saveSettings(next);
  showStatus("Saved");
  window.setTimeout(() => {
    status.textContent = "";
  }, 2000);
});

document.querySelector("#test-language-tool")?.addEventListener("click", () => {
  void testProvider({ type: "check-language-tool", text: "This is a connection test." }, "language-tool");
});
document.querySelector("#test-ollama")?.addEventListener("click", () => {
  void testProvider({ type: "rewrite", text: "This is a connection test.", action: "concise" }, "ollama");
});
document.querySelector("#test-cloud")?.addEventListener("click", () => {
  void testProvider({ type: "rewrite", text: "This is a connection test.", action: "concise" }, "cloud");
});
document.querySelector("#clear-provider-data")?.addEventListener("click", async () => {
  const current = await loadSettings();
  current.languageTool.enabled = false;
  current.ollama.enabled = false;
  current.cloud.enabled = false;
  current.cloud.apiKey = "";
  await saveSettings(current);
  await browser.permissions.remove(
    {
      data_collection: ["authenticationInfo", "personalCommunications", "websiteContent"],
    } as unknown as Parameters<typeof browser.permissions.remove>[0],
  );
  languageToolEnabled.checked = false;
  ollamaEnabled.checked = false;
  cloudEnabled.checked = false;
  cloudApiKey.value = "";
  showStatus("Providers disabled, API key cleared, and data permission removed");
});
