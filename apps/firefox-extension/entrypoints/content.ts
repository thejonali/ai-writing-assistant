import { checkLocalRules, type RewriteAction, type WritingIssue } from "@ai-writing-assistant/core";
import {
  applyEditorIssue,
  asSupportedEditor,
  getCurrentSentence,
  getEditorText,
  type SupportedEditor,
} from "../lib/editor";
import type { ProviderRequest, ProviderResponse } from "../lib/provider-bridge";
import { loadSettings, normalizeSettings, type ExtensionSettings } from "../lib/settings";
import { continueWithIssues } from "../lib/suggestion-session";
import { isEventFromUi } from "../lib/ui-events";

const UI_STYLES = `
  :host { all: initial; color-scheme: light; }
  * { box-sizing: border-box; }
  button { font: 600 13px/1.2 system-ui, sans-serif; cursor: pointer; }
  button:disabled { cursor: wait; opacity: .65; }
  .badge { position: fixed; z-index: 2147483647; min-width: 34px; height: 34px; padding: 0 10px; border: 0; border-radius: 999px; color: #fff; background: #3157d5; box-shadow: 0 5px 18px rgb(20 35 80 / 28%); }
  .card { position: fixed; z-index: 2147483647; width: min(360px, calc(100vw - 24px)); padding: 16px; border: 1px solid #dfe3ee; border-radius: 14px; background: #fff; box-shadow: 0 16px 40px rgb(20 28 48 / 20%); color: #182033; font: 14px/1.45 system-ui, sans-serif; }
  .eyebrow { margin: 0 0 5px; color: #607090; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
  h2 { margin: 0 0 10px; font-size: 16px; line-height: 1.3; }
  .change { margin: 0 0 10px; padding: 10px; border-radius: 9px; background: #f5f7fb; overflow-wrap: anywhere; }
  del { color: #a22d39; background: #fff0f1; }
  ins { color: #17643a; background: #eaf8ef; text-decoration: none; }
  .reason { margin: 0 0 14px; color: #4f5c72; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .actions button { min-height: 34px; padding: 0 12px; border-radius: 8px; }
  .apply { min-height: 34px; padding: 0 12px; border: 1px solid #3157d5; border-radius: 8px; color: #fff; background: #3157d5; }
  .dismiss { border: 1px solid #ccd3e1; color: #33405a; background: #fff; }
  .rewrite { margin-top: 14px; padding-top: 14px; border-top: 1px solid #e4e8f0; }
  .rewrite label { display: block; margin-bottom: 6px; color: #4f5c72; font-size: 12px; font-weight: 700; }
  .rewrite-row { display: flex; gap: 8px; }
  .rewrite select { min-width: 0; flex: 1; padding: 7px 8px; border: 1px solid #ccd3e1; border-radius: 8px; color: #33405a; background: #fff; font: 13px system-ui, sans-serif; }
  .status { margin: 10px 0 0; color: #a22d39; font-size: 12px; }
`;

function mergeIssues(local: WritingIssue[], external: WritingIssue[]): WritingIssue[] {
  return [...local, ...external]
    .filter((issue, index, all) => all.findIndex((candidate) =>
      candidate.range.start === issue.range.start &&
      candidate.range.end === issue.range.end &&
      candidate.replacementText === issue.replacementText
    ) === index)
    .sort((left, right) => left.range.start - right.range.start);
}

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
    let requestSequence = 0;
    let providerError = "";
    let rewriteBusy = false;

    const sendProviderRequest = async (request: ProviderRequest): Promise<ProviderResponse> => {
      try {
        return await browser.runtime.sendMessage(request) as ProviderResponse;
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : "The provider request failed.",
        };
      }
    };

    const host = document.createElement("ai-writing-assistant");
    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    const surface = document.createElement("div");
    style.textContent = UI_STYLES;
    shadow.append(style, surface);
    document.documentElement.append(host);

    const rewriteEnabled = () => settings?.rewriteProvider === "ollama"
      ? settings.ollama.enabled
      : Boolean(settings?.cloud.enabled);

    const positionSurface = (element: HTMLElement) => {
      if (!editor) return;
      const rect = editor.getBoundingClientRect();
      const width = expanded ? 360 : 60;
      const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
      const preferredTop = rect.bottom + 8;
      const top = expanded && preferredTop + 310 > window.innerHeight
        ? Math.max(12, rect.top - 318)
        : Math.min(preferredTop, window.innerHeight - 46);
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
    };

    const render = () => {
      surface.replaceChildren();
      if (!editor || (issues.length === 0 && !rewriteEnabled())) return;

      if (!expanded) {
        const badge = document.createElement("button");
        badge.className = "badge";
        badge.type = "button";
        badge.textContent = issues.length > 0 ? String(issues.length) : "✦";
        badge.title = issues.length > 0
          ? `${issues.length} writing ${issues.length === 1 ? "suggestion" : "suggestions"}`
          : "Rewrite the current sentence";
        badge.setAttribute("aria-label", badge.title);
        badge.addEventListener("click", () => {
          expanded = true;
          render();
        });
        surface.append(badge);
        positionSurface(badge);
        return;
      }

      const issue = issues[0];
      const card = document.createElement("section");
      card.className = "card";
      card.setAttribute("role", "dialog");
      card.setAttribute("aria-label", "Writing suggestion");

      const eyebrow = document.createElement("p");
      eyebrow.className = "eyebrow";
      eyebrow.textContent = issue
        ? `${issue.category} · ${issue.providerId === "language-tool" ? "LanguageTool" : issue.providerId === "local-rules" ? "local rules" : "rewrite"} · ${issues.length} remaining`
        : `${settings?.rewriteProvider === "cloud" ? settings.cloud.providerLabel : "Ollama"} · rewrite`;
      const title = document.createElement("h2");
      title.textContent = issue?.message ?? "Rewrite the current sentence";
      card.append(eyebrow, title);

      if (issue) {
        const change = document.createElement("p");
        change.className = "change";
        const removed = document.createElement("del");
        removed.textContent = issue.originalText;
        const inserted = document.createElement("ins");
        inserted.textContent = issue.replacementText;
        change.append(removed, document.createTextNode(" → "), inserted);
        const reason = document.createElement("p");
        reason.className = "reason";
        reason.textContent = issue.reason ?? "Suggested by the writing provider.";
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
            providerError = "";
          } catch (error) {
            providerError = error instanceof Error ? error.message : "The suggestion could not be applied.";
          } finally {
            applyingSuggestion = false;
          }
          void runCheck(true);
        });
        const dismiss = document.createElement("button");
        dismiss.className = "dismiss";
        dismiss.type = "button";
        dismiss.textContent = "Dismiss";
        dismiss.addEventListener("click", () => {
          issues = issues.slice(1);
          expanded = issues.length > 0 || rewriteEnabled();
          render();
        });
        actions.append(apply, dismiss);
        card.append(change, reason, actions);
      }

      if (rewriteEnabled()) {
        const rewrite = document.createElement("div");
        rewrite.className = "rewrite";
        const label = document.createElement("label");
        label.textContent = "Rewrite current sentence";
        const row = document.createElement("div");
        row.className = "rewrite-row";
        const select = document.createElement("select");
        const rewriteActions: Array<[RewriteAction, string]> = [
          ["fix-grammar", "Fix grammar"],
          ["improve-clarity", "Improve clarity"],
          ["professional", "Professional"],
          ["concise", "Concise"],
          ["friendly", "Friendly"],
          ["direct", "Direct"],
        ];
        for (const [value, text] of rewriteActions) {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = text;
          select.append(option);
        }
        const button = document.createElement("button");
        button.className = "apply";
        button.type = "button";
        button.disabled = rewriteBusy;
        button.textContent = rewriteBusy ? "Rewriting…" : "Rewrite";
        button.addEventListener("click", async () => {
          if (!editor || rewriteBusy) return;
          const target = getCurrentSentence(editor);
          if (!target) {
            providerError = "Place the caret in a sentence to rewrite it.";
            render();
            return;
          }
          rewriteBusy = true;
          providerError = "";
          render();
          const request: ProviderRequest = {
            type: "rewrite",
            text: target.text,
            action: select.value as RewriteAction,
          };
          const response = await sendProviderRequest(request);
          rewriteBusy = false;
          if (!response.ok) {
            providerError = response.error;
          } else if ("rewrite" in response && editor && getEditorText(editor).slice(target.start, target.end) === target.text) {
            issues = [{
              id: `${response.rewrite.providerId}:rewrite:${target.start}:${target.end}`,
              severity: "suggestion",
              category: "clarity",
              message: "Review the rewritten sentence",
              originalText: target.text,
              replacementText: response.rewrite.rewrittenText,
              reason: `Generated by ${response.rewrite.providerId === "ollama" ? "Ollama" : settings?.cloud.providerLabel ?? "the cloud provider"}.`,
              range: { start: target.start, end: target.end },
              providerId: response.rewrite.providerId,
              confidence: 0.8,
            }, ...issues];
          } else {
            providerError = "The editor changed while the rewrite was running. Try again.";
          }
          expanded = true;
          render();
        });
        row.append(select, button);
        rewrite.append(label, row);
        card.append(rewrite);
      }

      if (providerError) {
        const status = document.createElement("p");
        status.className = "status";
        status.setAttribute("role", "status");
        status.textContent = providerError;
        card.append(status);
      }
      surface.append(card);
      positionSurface(card);
    };

    const runCheck = async (keepExpanded = false) => {
      const sequence = ++requestSequence;
      if (!editor || !settings?.enabled) {
        issues = [];
        expanded = false;
        render();
        return;
      }
      const checkedEditor = editor;
      const text = getEditorText(checkedEditor);
      const localIssues = checkLocalRules(text).issues;
      issues = localIssues;
      expanded = keepExpanded && (continueWithIssues(issues).expanded || rewriteEnabled());
      render();

      if (!settings.languageTool.enabled || !text.trim()) return;
      const response = await sendProviderRequest({
        type: "check-language-tool",
        text,
      });
      if (sequence !== requestSequence || editor !== checkedEditor || getEditorText(checkedEditor) !== text) return;
      if (response.ok && "grammar" in response) {
        issues = mergeIssues(localIssues, response.grammar.issues);
        expanded = keepExpanded && (continueWithIssues(issues).expanded || rewriteEnabled());
        providerError = "";
      } else if (!response.ok) {
        providerError = response.error;
      }
      render();
    };

    const scheduleCheck = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = ctx.setTimeout(() => void runCheck(), settings?.checkDelayMs ?? 900);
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
      providerError = "";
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
        settings = normalizeSettings(changes.settings.newValue as Partial<ExtensionSettings>);
        void runCheck();
      }
    });
  },
});
