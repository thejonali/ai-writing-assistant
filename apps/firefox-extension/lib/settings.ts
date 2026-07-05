export interface ExtensionSettings {
  enabled: boolean;
  checkDelayMs: number;
  languageTool: {
    enabled: boolean;
    endpoint: string;
    language: string;
    timeoutMs: number;
  };
  ollama: {
    enabled: boolean;
    endpoint: string;
    model: string;
    timeoutMs: number;
  };
  cloud: {
    enabled: boolean;
    baseUrl: string;
    apiKey: string;
    model: string;
    providerLabel: string;
    timeoutMs: number;
  };
  rewriteProvider: "ollama" | "cloud";
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  checkDelayMs: 900,
  languageTool: {
    enabled: false,
    endpoint: "http://localhost:8081/v2/check",
    language: "en-US",
    timeoutMs: 3000,
  },
  ollama: {
    enabled: false,
    endpoint: "http://localhost:11434",
    model: "llama3.2",
    timeoutMs: 30000,
  },
  cloud: {
    enabled: false,
    baseUrl: "",
    apiKey: "",
    model: "",
    providerLabel: "Cloud provider",
    timeoutMs: 30000,
  },
  rewriteProvider: "ollama",
};

export function normalizeSettings(value?: Partial<ExtensionSettings>): ExtensionSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...value,
    languageTool: { ...DEFAULT_SETTINGS.languageTool, ...value?.languageTool },
    ollama: { ...DEFAULT_SETTINGS.ollama, ...value?.ollama },
    cloud: { ...DEFAULT_SETTINGS.cloud, ...value?.cloud },
  };
}

export async function loadSettings(): Promise<ExtensionSettings> {
  const stored = await browser.storage.local.get("settings");
  return normalizeSettings(stored.settings as Partial<ExtensionSettings> | undefined);
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  await browser.storage.local.set({ settings });
}
