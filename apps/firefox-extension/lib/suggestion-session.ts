import { checkLocalRules, type WritingIssue } from "@ai-writing-assistant/core";

export interface SuggestionDisplayState {
  issues: WritingIssue[];
  expanded: boolean;
}

export function continueWithIssues(issues: WritingIssue[]): SuggestionDisplayState {
  return { issues, expanded: issues.length > 0 };
}

export function continueWithText(text: string): SuggestionDisplayState {
  return continueWithIssues(checkLocalRules(text).issues);
}
