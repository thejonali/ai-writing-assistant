import { describe, expect, it } from "vitest";
import { applyIssue, checkLocalRules } from "./local-rules";

describe("checkLocalRules", () => {
  it("finds the initial offline correction set", () => {
    const result = checkLocalRules("i dont repeat repeat  wrods.");
    expect(result.issues.map((issue) => issue.replacementText)).toEqual([
      "I",
      "don’t",
      "repeat",
      " ",
      "words",
    ]);
    expect(result.issues.every((issue) => issue.providerId === "local-rules")).toBe(true);
  });

  it("capitalizes sentence starts without replacing punctuation", () => {
    const result = checkLocalRules("Already correct. another sentence");
    expect(result.issues).toHaveLength(1);
    expect(applyIssue("Already correct. another sentence", result.issues[0]!)).toBe(
      "Already correct. Another sentence",
    );
  });

  it("rejects a stale replacement", () => {
    const issue = checkLocalRules("teh draft").issues[0]!;
    expect(() => applyIssue("the draft", issue)).toThrow(/text changed/i);
  });
});
