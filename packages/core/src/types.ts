export interface TextRange {
  start: number;
  end: number;
}

export interface WritingIssue {
  id: string;
  severity: "info" | "suggestion" | "warning" | "critical";
  category: "spelling" | "grammar" | "punctuation" | "clarity" | "tone";
  message: string;
  originalText: string;
  replacementText: string;
  reason?: string;
  range: TextRange;
  providerId: string;
  confidence: number;
}

export interface GrammarResult {
  issues: WritingIssue[];
  providerId: string;
  elapsedMs: number;
}
