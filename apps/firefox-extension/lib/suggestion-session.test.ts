import { describe, expect, it } from "vitest";
import { applyIssue, checkLocalRules } from "@ai-writing-assistant/core";
import { continueWithIssues, continueWithText } from "./suggestion-session";

describe("suggestion display state", () => {
  it("keeps the card open on the next issue after applying a correction", () => {
    const text = "I dont repeat repeat words.";
    const contraction = checkLocalRules(text).issues.find(
      (issue) => issue.originalText === "dont",
    );

    expect(contraction).toBeDefined();
    const state = continueWithText(applyIssue(text, contraction!));

    expect(state.expanded).toBe(true);
    expect(state.issues[0]?.message).toBe("Remove the repeated word");
  });

  it("closes the card after the final issue is dismissed", () => {
    expect(continueWithIssues([])).toEqual({ issues: [], expanded: false });
  });

  it("keeps the card open on the next issue after dismissing one", () => {
    const issues = checkLocalRules("i dont").issues;

    const state = continueWithIssues(issues.slice(1));

    expect(state.expanded).toBe(true);
    expect(state.issues[0]?.originalText).toBe("dont");
  });
});
