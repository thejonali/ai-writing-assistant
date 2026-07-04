import type { GrammarResult, WritingIssue } from "./types";

const PROVIDER_ID = "local-rules";

interface RuleMatch {
  start: number;
  end: number;
  replacement: string;
  category: WritingIssue["category"];
  message: string;
  reason: string;
  confidence: number;
}

function issueFromMatch(text: string, match: RuleMatch): WritingIssue {
  const originalText = text.slice(match.start, match.end);
  return {
    id: `${PROVIDER_ID}:${match.start}:${match.end}:${match.replacement}`,
    severity: "suggestion",
    category: match.category,
    message: match.message,
    originalText,
    replacementText: match.replacement,
    reason: match.reason,
    range: { start: match.start, end: match.end },
    providerId: PROVIDER_ID,
    confidence: match.confidence,
  };
}

function collectRegexMatches(
  text: string,
  pattern: RegExp,
  createMatch: (match: RegExpExecArray) => RuleMatch,
): RuleMatch[] {
  const matches: RuleMatch[] = [];
  for (const match of text.matchAll(pattern)) {
    matches.push(createMatch(match));
  }
  return matches;
}

export function checkLocalRules(text: string): GrammarResult {
  const startedAt = performance.now();
  const matches: RuleMatch[] = [];

  matches.push(
    ...collectRegexMatches(text, /\bi\b/g, (match) => ({
      start: match.index,
      end: match.index + 1,
      replacement: "I",
      category: "grammar",
      message: "Capitalize the pronoun “I”",
      reason: "The first-person pronoun is always capitalized.",
      confidence: 1,
    })),
  );

  const commonTypos: Readonly<Record<string, string>> = {
    dont: "don’t",
    teh: "the",
    recieve: "receive",
    occured: "occurred",
    wrods: "words",
  };
  const typoPattern = new RegExp(`\\b(${Object.keys(commonTypos).join("|")})\\b`, "gi");
  matches.push(
    ...collectRegexMatches(text, typoPattern, (match) => {
      const original = match[0];
      const replacement = commonTypos[original.toLowerCase()] ?? original;
      return {
        start: match.index,
        end: match.index + original.length,
        replacement:
          original[0] === original[0]?.toUpperCase()
            ? replacement[0]?.toUpperCase() + replacement.slice(1)
            : replacement,
        category: "spelling",
        message: `Replace “${original}” with “${replacement}”`,
        reason: "This appears to be a common spelling or contraction error.",
        confidence: 0.99,
      };
    }),
  );

  matches.push(
    ...collectRegexMatches(text, /\b([\p{L}']+)(\s+)\1\b/giu, (match) => ({
      start: match.index,
      end: match.index + match[0].length,
      replacement: match[1] ?? match[0],
      category: "grammar",
      message: "Remove the repeated word",
      reason: "The same word appears twice in a row.",
      confidence: 0.98,
    })),
  );

  matches.push(
    ...collectRegexMatches(text, / {2,}/g, (match) => ({
      start: match.index,
      end: match.index + match[0].length,
      replacement: " ",
      category: "punctuation",
      message: "Use a single space",
      reason: "Consecutive spaces can make prose harder to scan.",
      confidence: 1,
    })),
  );

  matches.push(
    ...collectRegexMatches(text, /(^|[.!?]\s+)([a-z])/g, (match) => {
      const prefix = match[1] ?? "";
      const letter = match[2] ?? "";
      const start = match.index + prefix.length;
      return {
        start,
        end: start + letter.length,
        replacement: letter.toUpperCase(),
        category: "grammar",
        message: "Capitalize the start of the sentence",
        reason: "Sentences should begin with a capital letter.",
        confidence: 0.97,
      };
    }),
  );

  const issues = matches
    .map((match) => issueFromMatch(text, match))
    .filter(
      (issue, index, all) =>
        all.findIndex(
          (candidate) =>
            candidate.range.start === issue.range.start &&
            candidate.range.end === issue.range.end &&
            candidate.replacementText === issue.replacementText,
        ) === index,
    )
    .sort((left, right) => left.range.start - right.range.start);

  return {
    issues,
    providerId: PROVIDER_ID,
    elapsedMs: performance.now() - startedAt,
  };
}

export function applyIssue(text: string, issue: WritingIssue): string {
  const { start, end } = issue.range;
  if (text.slice(start, end) !== issue.originalText) {
    throw new Error("The text changed before this suggestion could be applied.");
  }
  return text.slice(0, start) + issue.replacementText + text.slice(end);
}
