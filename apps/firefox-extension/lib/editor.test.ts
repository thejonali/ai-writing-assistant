import { describe, expect, it, vi } from "vitest";
import { checkLocalRules } from "@ai-writing-assistant/core";
import { applyEditorIssue, asSupportedEditor, getCurrentSentence, getEditorText, isSensitiveEditor } from "./editor";

describe("editor support", () => {
  it("accepts basic writing fields and rejects sensitive fields", () => {
    const textarea = document.createElement("textarea");
    const password = document.createElement("input");
    password.type = "password";
    const card = document.createElement("input");
    card.autocomplete = "cc-number";
    const discussion = document.createElement("textarea");
    discussion.name = "discarded-draft";

    expect(asSupportedEditor(textarea)).toBe(textarea);
    expect(asSupportedEditor(password)).toBeNull();
    expect(isSensitiveEditor(card)).toBe(true);
    expect(asSupportedEditor(discussion)).toBe(discussion);
  });

  it("reads basic contenteditable fields", () => {
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    editor.textContent = "Draft text";
    expect(asSupportedEditor(editor)).toBe(editor);
    expect(getEditorText(editor)).toBe("Draft text");
  });

  it("applies a replacement and emits an input event", () => {
    const textarea = document.createElement("textarea");
    textarea.value = "teh draft";
    const onInput = vi.fn();
    textarea.addEventListener("input", onInput);

    applyEditorIssue(textarea, checkLocalRules(textarea.value).issues[0]!);

    expect(textarea.value).toBe("the draft");
    expect(onInput).toHaveBeenCalledOnce();
  });

  it("preserves rich contenteditable structure when applying one issue", () => {
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    editor.innerHTML = [
      "<h1>AI Writing Assistant</h1>",
      "<p>Local-first writing help.</p>",
      "<p>I <strong>dont</strong> repeat repeat words.</p>",
    ].join("");
    const issue = checkLocalRules(getEditorText(editor)).issues.find(
      (candidate) => candidate.originalText === "dont",
    );

    expect(issue).toBeDefined();
    applyEditorIssue(editor, issue!);

    expect(editor.querySelector("h1")?.textContent).toBe("AI Writing Assistant");
    expect(editor.querySelectorAll("p")).toHaveLength(2);
    expect(editor.querySelector("strong")?.textContent).toBe("don’t");
    expect(editor.textContent).toContain("I don’t repeat repeat words.");
  });

  it("extracts the sentence at the caret without including surrounding text", () => {
    const textarea = document.createElement("textarea");
    textarea.value = "First sentence.  rewrite this sentence please! Final sentence.";
    textarea.setSelectionRange(30, 30);

    expect(getCurrentSentence(textarea)).toEqual({
      text: "rewrite this sentence please!",
      start: 17,
      end: 46,
    });
  });

  it("uses an explicit selection as the rewrite scope", () => {
    const input = document.createElement("input");
    input.value = "Keep this selected phrase only.";
    input.setSelectionRange(10, 25);

    expect(getCurrentSentence(input)).toEqual({
      text: "selected phrase",
      start: 10,
      end: 25,
    });
  });
});
