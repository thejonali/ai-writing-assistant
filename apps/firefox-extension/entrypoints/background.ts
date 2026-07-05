import { handleProviderRequest, isProviderRequest, requiredDataPermissions } from "../lib/provider-bridge";
import { DEFAULT_SETTINGS, loadSettings } from "../lib/settings";

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(async () => {
    const stored = await browser.storage.local.get("settings");
    if (!stored.settings) {
      await browser.storage.local.set({ settings: DEFAULT_SETTINGS });
    }
  });

  browser.runtime.onMessage.addListener(async (message) => {
    if (!isProviderRequest(message)) return undefined;
    const settings = await loadSettings();
    const granted = (await browser.permissions.getAll() as { data_collection?: string[] }).data_collection ?? [];
    const hasConsent = requiredDataPermissions(message, settings).every((permission) => granted.includes(permission));
    if (!hasConsent) return { ok: false, error: "Provider data permission was not granted." };
    return handleProviderRequest(message, settings);
  });
});
