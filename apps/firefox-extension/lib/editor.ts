import type { WritingIssue } from "@ai-writing-assistant/core";

export type SupportedEditor = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

const SUPPORTED_INPUT_TYPES = new Set(["text", "search", "email", "url", "tel"]);
const SENSITIVE_HINT = /(password|passcode|credit.?card|card.?number|cc-(number|csc|exp)|cvc|cvv|otp|one.?time|security.?code|ssn|social.?security)/i;

function contentEditableEnabled(element: HTMLElement): boolean {
  const value = element.getAttribute("contenteditable");
  return element.isContentEditable || value === "" || value === "true" || value === "plaintext-only";
}

export function isSensitiveEditor(element: Element): boolean {
  if (element instanceof HTMLInputElement && element.type === "password") return true;

  const hints = [
    element.getAttribute("autocomplete"),
    element.getAttribute("name"),
    element.getAttribute("id"),
    element.getAttribute("aria-label"),
    element.getAttribute("placeholder"),
  ]
    .filter(Boolean)
    .join(" ");

  return SENSITIVE_HINT.test(hints);
}

export function asSupportedEditor(element: Element | null): SupportedEditor | null {
  if (!element || isSensitiveEditor(element)) return null;
  if (element instanceof HTMLTextAreaElement) return element;
  if (element instanceof HTMLInputElement && SUPPORTED_INPUT_TYPES.has(element.type)) return element;
  if (element instanceof HTMLElement && contentEditableEnabled(element)) return element;
  return null;
}

export function getEditorText(editor: SupportedEditor): string {
  if (editor instanceof HTMLInputElement || editor instanceof HTMLTextAreaElement) {
    return editor.value;
  }
  return editor.textContent ?? "";
}

export interface EditorTextRange {
  text: string;
  start: number;
  end: number;
}

function selectionOffsets(editor: SupportedEditor): { start: number; end: number } | null {
  if (editor instanceof HTMLInputElement || editor instanceof HTMLTextAreaElement) {
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    return start === null || end === null ? null : { start, end };
  }

  const selection = editor.ownerDocument.defaultView?.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return null;
  const beforeStart = editor.ownerDocument.createRange();
  beforeStart.selectNodeContents(editor);
  beforeStart.setEnd(range.startContainer, range.startOffset);
  const beforeEnd = editor.ownerDocument.createRange();
  beforeEnd.selectNodeContents(editor);
  beforeEnd.setEnd(range.endContainer, range.endOffset);
  return { start: beforeStart.toString().length, end: beforeEnd.toString().length };
}

export function getCurrentSentence(editor: SupportedEditor): EditorTextRange | null {
  const fullText = getEditorText(editor);
  if (!fullText.trim()) return null;
  const selection = selectionOffsets(editor) ?? { start: fullText.length, end: fullText.length };
  if (selection.end > selection.start) {
    return { text: fullText.slice(selection.start, selection.end), ...selection };
  }

  const caret = Math.max(0, Math.min(selection.start, fullText.length));
  const left = fullText.slice(0, caret);
  const previousBoundary = Math.max(
    left.lastIndexOf("."),
    left.lastIndexOf("!"),
    left.lastIndexOf("?"),
    left.lastIndexOf("\n"),
  );
  const right = fullText.slice(caret);
  const nextMatch = right.match(/[.!?](?:\s|$)|\n/);
  const rawStart = previousBoundary < 0 ? 0 : previousBoundary + 1;
  const rawEnd = nextMatch?.index === undefined ? fullText.length : caret + nextMatch.index + (nextMatch[0].startsWith("\n") ? 0 : 1);
  const segment = fullText.slice(rawStart, rawEnd);
  const leading = segment.match(/^\s*/)?.[0].length ?? 0;
  const trailing = segment.match(/\s*$/)?.[0].length ?? 0;
  const start = rawStart + leading;
  const end = Math.max(start, rawEnd - trailing);
  return start === end ? null : { text: fullText.slice(start, end), start, end };
}

interface TextPoint {
  node: Text;
  offset: number;
}

function findTextPoint(
  editor: HTMLElement,
  targetOffset: number,
  boundary: "start" | "end",
): TextPoint {
  const walker = editor.ownerDocument.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let consumed = 0;
  let current = walker.nextNode();

  while (current) {
    const textNode = current as Text;
    const nextOffset = consumed + textNode.data.length;
    if (targetOffset < nextOffset || (targetOffset === nextOffset && boundary === "end")) {
      return { node: textNode, offset: targetOffset - consumed };
    }
    consumed = nextOffset;
    current = walker.nextNode();
  }

  throw new Error("The replacement range is outside the editor text.");
}

function replaceContentEditableRange(editor: HTMLElement, issue: WritingIssue): void {
  const start = findTextPoint(editor, issue.range.start, "start");
  const end = findTextPoint(editor, issue.range.end, "end");
  const range = editor.ownerDocument.createRange();
  if (start.node === end.node) {
    start.node.replaceData(
      start.offset,
      end.offset - start.offset,
      issue.replacementText,
    );
    range.setStart(start.node, start.offset + issue.replacementText.length);
  } else {
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    range.deleteContents();

    const replacement = editor.ownerDocument.createTextNode(issue.replacementText);
    range.insertNode(replacement);
    range.setStartAfter(replacement);
  }
  range.collapse(true);

  const selection = editor.ownerDocument.defaultView?.getSelection();
  if (selection) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
}

export function applyEditorIssue(editor: SupportedEditor, issue: WritingIssue): void {
  const text = getEditorText(editor);
  if (text.slice(issue.range.start, issue.range.end) !== issue.originalText) {
    throw new Error("The editor changed before this suggestion could be applied.");
  }

  if (editor instanceof HTMLInputElement || editor instanceof HTMLTextAreaElement) {
    editor.setRangeText(issue.replacementText, issue.range.start, issue.range.end, "end");
  } else {
    replaceContentEditableRange(editor, issue);
  }

  editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertReplacementText" }));
}
