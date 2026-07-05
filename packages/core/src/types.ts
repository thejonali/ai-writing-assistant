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

export type RewriteAction =
  | "fix-grammar"
  | "improve-clarity"
  | "professional"
  | "concise"
  | "friendly"
  | "direct";

export interface RewriteResult {
  originalText: string;
  rewrittenText: string;
  action: RewriteAction;
  providerId: string;
  explanation?: string;
}

export type WritingCapability =
  | "spelling"
  | "grammar"
  | "punctuation"
  | "clarity"
  | "tone"
  | "rewrite"
  | "explain";

export interface WritingProvider {
  id: string;
  displayName: string;
  supports: readonly WritingCapability[];
  checkGrammar?(text: string): Promise<GrammarResult>;
  rewrite?(text: string, action: RewriteAction): Promise<RewriteResult>;
}
