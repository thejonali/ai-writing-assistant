import "./style.css";
import { loadSettings, saveSettings } from "../../lib/settings";

const form = document.querySelector<HTMLFormElement>("#settings-form");
const enabled = document.querySelector<HTMLInputElement>("#enabled");
const checkDelay = document.querySelector<HTMLSelectElement>("#check-delay");
const status = document.querySelector<HTMLOutputElement>("#status");

if (!form || !enabled || !checkDelay || !status) {
  throw new Error("The settings page could not be initialized.");
}

void loadSettings().then((settings) => {
  enabled.checked = settings.enabled;
  checkDelay.value = String(settings.checkDelayMs);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  await saveSettings({
    enabled: enabled.checked,
    checkDelayMs: Number(checkDelay.value),
  });
  status.textContent = "Saved";
  window.setTimeout(() => {
    status.textContent = "";
  }, 2000);
});
