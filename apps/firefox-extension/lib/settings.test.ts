import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, normalizeSettings } from "./settings";

describe("normalizeSettings", () => {
  it("migrates older flat settings without enabling network providers", () => {
    const settings = normalizeSettings({ enabled: false, checkDelayMs: 500 });

    expect(settings.enabled).toBe(false);
    expect(settings.checkDelayMs).toBe(500);
    expect(settings.languageTool.enabled).toBe(false);
    expect(settings.ollama.enabled).toBe(false);
    expect(settings.cloud.enabled).toBe(false);
    expect(settings.cloud.baseUrl).toBe(DEFAULT_SETTINGS.cloud.baseUrl);
  });

  it("merges nested provider settings with safe defaults", () => {
    const settings = normalizeSettings({
      languageTool: { ...DEFAULT_SETTINGS.languageTool, enabled: true, language: "en-GB" },
    });

    expect(settings.languageTool.enabled).toBe(true);
    expect(settings.languageTool.language).toBe("en-GB");
    expect(settings.languageTool.timeoutMs).toBe(3000);
  });
});
