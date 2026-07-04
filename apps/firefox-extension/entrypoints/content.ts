import { checkLocalRules, type WritingIssue } from "@ai-writing-assistant/core";
import { applyEditorIssue, asSupportedEditor, getEditorText, type SupportedEditor } from "../lib/editor";
import { loadSettings, type ExtensionSettings } from "../lib/settings";
import { continueWithIssues, continueWithText } from "../lib/suggestion-session";
import { isEventFromUi } from "../lib/ui-events";

const UI_STYLES = `
  :host { all: initial; color-scheme: light; }
  * { box-sizing: border-box; }
  button { font: 600 13px/1.2 system-ui, sans-serif; cursor: pointer; }
  .badge { position: fixed; z-index: 2147483647; min-width: 34px; height: 34px; padding: 0 10px; border: 0; border-radius: 999px; color: #fff; background: #3157d5; box-shadow: 0 5px 18px rgb(20 35 80 / 28%); }
  .card { position: fixed; z-index: 2147483647; width: min(360px, calc(100vw - 24px)); padding: 16px; border: 1px solid #dfe3ee; border-radius: 14px; background: #fff; box-shadow: 0 16px 40px rgb(20 28 48 / 20%); color: #182033; font: 14px/1.45 system-ui, sans-serif; }
  .eyebrow { margin: 0 0 5px; color: #607090; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
  h2 { margin: 0 0 10px; font-size: 16px; line-height: 1.3; }
  .change { margin: 0 0 10px; padding: 10px; border-radius: 9px; background: #f5f7fb; overflow-wrap: anywhere; }
  del { color: #a22d39; background: #fff0f1; }
  ins { color: #17643a; background: #eaf8ef; text-decoration: none; }
  .reason { margin: 0 0 14px; color: #4f5c72; }
  .actions { display: flex; gap: 8px; }
  .actions button { min-height: 34px; padding: 0 12px; border-radius: 8px; }
  .apply { border: 1px solid #3157d5; color: #fff; background: #3157d5; }
  .dismiss { border: 1px solid #ccd3e1; color: #33405a; background: #fff; }
`;

export default defineContentScript({
  matches: ["<all_urls>"],
  runAt: "document_idle",
  main(ctx) {
    let editor: SupportedEditor | null = null;
    let issues: WritingIssue[] = [];
    let settings: ExtensionSettings | null = null;
    let timer: number | undefined;
    let expanded = false;
    let applyingSuggestion = false;

    const host = document.createElement("ai-writing-assistant");
    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    const surface = document.createElement("div");
    style.textContent = UI_STYLES;
    shadow.append(style, surface);
    document.documentElement.append(host);

    const positionSurface = (element: HTMLElement) => {
      if (!editor) return;
      const rect = editor.getBoundingClientRect();
      const width = expanded ? 360 : 60;
      const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
      const preferredTop = rect.bottom + 8;
      const top = expanded && preferredTop + 250 > window.innerHeight
        ? Math.max(12, rect.top - 258)
        : Math.min(preferredTop, window.innerHeight - 46);
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
    };

    const render = () => {
      surface.replaceChildren();
      if (!editor || issues.length === 0) return;

      if (!expanded) {
        const badge = document.createElement("button");
        badge.className = "badge";
        badge.type = "button";
        badge.textContent = String(issues.length);
        badge.title = `${issues.length} writing ${issues.length === 1 ? "suggestion" : "suggestions"}`;
        badge.setAttribute("aria-label", badge.title);
        badge.addEventListener("click", () => {
          expanded = true;
          render();
        });
        surface.append(badge);
        positionSurface(badge);
        return;
      }

      const issue = issues[0]!;
      const card = document.createElement("section");
      card.className = "card";
      card.setAttribute("role", "dialog");
      card.setAttribute("aria-label", "Writing suggestion");

      const eyebrow = document.createElement("p");
      eyebrow.className = "eyebrow";
      eyebrow.textContent = `${issue.category} · local rules · ${issues.length} remaining`;
      const title = document.createElement("h2");
      title.textContent = issue.message;
      const change = document.createElement("p");
      change.className = "change";
      const removed = document.createElement("del");
      removed.textContent = issue.originalText;
      const separator = document.createTextNode(" → ");
      const inserted = document.createElement("ins");
      inserted.textContent = issue.replacementText;
      change.append(removed, separator, inserted);
      const reason = document.createElement("p");
      reason.className = "reason";
      reason.textContent = issue.reason ?? "Suggested by the local writing rules.";
      const actions = document.createElement("div");
      actions.className = "actions";
      const apply = document.createElement("button");
      apply.className = "apply";
      apply.type = "button";
      apply.textContent = "Apply";
      apply.addEventListener("click", () => {
        if (!editor) return;
        try {
          applyingSuggestion = true;
          applyEditorIssue(editor, issue);
          ({ issues, expanded } = continueWithText(getEditorText(editor)));
        } catch {
          ({ issues, expanded } = continueWithText(getEditorText(editor)));
        } finally {
          applyingSuggestion = false;
        }
        render();
      });
      const dismiss = document.createElement("button");
      dismiss.className = "dismiss";
      dismiss.type = "button";
      dismiss.textContent = "Dismiss";
      dismiss.addEventListener("click", () => {
        ({ issues, expanded } = continueWithIssues(issues.slice(1)));
        render();
      });
      actions.append(apply, dismiss);
      card.append(eyebrow, title, change, reason, actions);
      surface.append(card);
      positionSurface(card);
    };

    const runCheck = () => {
      if (!editor || !settings?.enabled) {
        issues = [];
      } else {
        issues = checkLocalRules(getEditorText(editor)).issues;
      }
      expanded = false;
      render();
    };

    const scheduleCheck = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = ctx.setTimeout(runCheck, settings?.checkDelayMs ?? 900);
    };

    void loadSettings().then((loaded) => {
      settings = loaded;
      if (editor) scheduleCheck();
    });

    ctx.addEventListener(document, "focusin", (event) => {
      if (isEventFromUi(event, host)) return;
      editor = asSupportedEditor(event.target instanceof Element ? event.target : null);
      issues = [];
      expanded = false;
      render();
      if (editor) scheduleCheck();
    });
    ctx.addEventListener(document, "input", (event) => {
      if (applyingSuggestion) return;
      const target = asSupportedEditor(event.target instanceof Element ? event.target : null);
      if (!target) return;
      editor = target;
      scheduleCheck();
    });
    ctx.addEventListener(window, "scroll", render, { capture: true });
    ctx.addEventListener(window, "resize", render);
    browser.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "local" && changes.settings?.newValue) {
        settings = { ...settings, ...(changes.settings.newValue as ExtensionSettings) } as ExtensionSettings;
        runCheck();
      }
    });
  },
});
