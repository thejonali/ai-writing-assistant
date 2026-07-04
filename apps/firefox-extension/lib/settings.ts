export interface ExtensionSettings {
  enabled: boolean;
  checkDelayMs: number;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  checkDelayMs: 900,
};

export async function loadSettings(): Promise<ExtensionSettings> {
  const stored = await browser.storage.local.get("settings");
  return { ...DEFAULT_SETTINGS, ...(stored.settings as Partial<ExtensionSettings> | undefined) };
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  await browser.storage.local.set({ settings });
}
