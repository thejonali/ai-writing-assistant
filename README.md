# AI Writing Assistant

AI Writing Assistant is a local-first Firefox extension for improving text directly inside browser writing fields. It is designed to provide grammar, spelling, punctuation, clarity, and rewrite suggestions without requiring a hosted account or sending text to a cloud service by default.

The project starts as a Firefox extension, while keeping its writing engine independent from browser APIs so it can later support stronger editor integrations and a standalone desktop companion.

## Project status

Version `0.1.0` is an early, runnable foundation. It currently:

- detects text inputs, textareas, and basic `contenteditable` fields;
- waits until typing pauses before checking text;
- finds lowercase `i`, selected common typos, repeated words, duplicate spaces, and lowercase sentence starts;
- shows a floating issue count and a correction card with a readable before-and-after change;
- lets the user apply or dismiss suggestions in place and advances through the remaining issues;
- offers 500 ms, 900 ms, and 1500 ms check delays; and
- performs all checks locally without network requests.

LanguageTool, Ollama, cloud API providers, specialized site adapters, full style analysis, and AI rewrites are planned features. They are not implemented yet.

## How it works

1. The content script detects a supported editor when it receives focus.
2. After the configured typing delay, the shared local rules engine checks its text.
3. A badge appears near the editor when issues are found.
4. The user opens the suggestion card and applies or dismisses the current suggestion.
5. Applying a suggestion updates only the affected text, preserves surrounding editor markup, and advances to the next issue.

For example, the initial rules can turn:

```text
i dont repeat repeat  words.
```

into suggestions for:

```text
I don’t repeat words.
```

## Supported editors

The initial generic editor integration supports:

- `<textarea>` elements;
- text-like `<input>` elements, including text, search, email, URL, and telephone fields; and
- basic `contenteditable` elements.

This provides a foundation for common writing forms such as comments, posts, issues, and messages. Gmail, GitHub, Reddit, LinkedIn, Google Docs, Word Online, Notion, and other complex editors may require dedicated adapters before every interaction works reliably.

### Current limitations

- Checks currently run against the entire active field rather than only the current sentence or paragraph.
- Targeted replacements preserve surrounding `contenteditable` markup, but complex custom editors can still require dedicated adapters.
- Suggestions are presented one at a time and do not yet render inline underlines.
- The local dictionary is intentionally small and does not provide comprehensive spell checking.
- Site-level disable controls and custom dictionaries are not implemented yet.
- The extension has been built and unit tested, but cross-site manual browser coverage is still in progress.

## Privacy and security

The current version is local-only:

- no telemetry or analytics;
- no cloud calls;
- no API keys;
- no logging or storage of writing-field text;
- only extension settings are stored in `browser.storage.local`; and
- password, payment-card, one-time-code, Social Security number, and similar sensitive fields are excluded using field types and semantic hints.

The extension requests `storage` to save its enabled state and check delay. It requests access to all sites because the content script must detect writing fields on arbitrary pages. It does not use that access to transmit page content. The Firefox manifest explicitly declares that the extension collects no data.

Future external providers must remain opt-in. Text should be sent to LanguageTool, Ollama, or a user-configured cloud endpoint only after that provider is enabled, and the project will never ship a paid provider key.

## Architecture

```text
ai-writing-assistant/
├── apps/
│   └── firefox-extension/
│       ├── entrypoints/       Background, content, and options entrypoints
│       └── lib/               Editor integration and settings
└── packages/
    └── core/                  Browser-independent rules and shared types
```

`packages/core` has no dependency on Firefox or the DOM. It owns writing issue types, local checks, ranges, and safe text replacement. `apps/firefox-extension` connects that engine to Firefox, editor events, settings storage, and the injected suggestion UI.

The provider boundary is intended to support these capabilities over time:

- `LocalRulesProvider` for automatic offline checks;
- optional LanguageTool integration for stronger grammar checks;
- user-triggered Ollama rewrites on a local machine; and
- user-triggered OpenAI-compatible bring-your-own API endpoints.

AI providers will be used for explicit rewrite actions rather than on every typing pause.

## Development

### Requirements

- Node.js 22 or newer
- npm
- Firefox 140 or newer

Install dependencies and start Firefox with the development extension:

```bash
npm install
npm run dev:firefox
```

Run the complete verification suite:

```bash
npm run check
```

The check runs strict TypeScript validation, unit and editor-integration tests, and a production Firefox Manifest V3 build.

Individual commands are also available:

```bash
npm run typecheck
npm test
npm run build:firefox
```

The production extension is written to:

```text
apps/firefox-extension/.output/firefox-mv3/
```

To load that build manually, open `about:debugging` in Firefox, choose **This Firefox**, select **Load Temporary Add-on**, and open the generated `manifest.json`.

## Testing

The automated tests currently cover:

- local rule detection and issue metadata;
- capitalization and range-safe replacement;
- stale replacement rejection;
- supported and sensitive editor detection;
- formatting-preserving `contenteditable` replacement;
- replacement events in textareas;
- suggestion cycling after applying or dismissing an issue; and
- focus events crossing the injected shadow UI boundary.

Manual browser testing should cover a plain textarea first, followed by representative GitHub, Reddit, LinkedIn, and Gmail writing surfaces. Rich document editors are outside the current supported scope.

## Roadmap

1. Improve sentence and paragraph extraction, caret mapping, inline issue rendering, and editor-safe replacements.
2. Expand local spelling, punctuation, readability, and custom dictionary support.
3. Add an optional local or user-configured LanguageTool provider.
4. Add user-triggered Ollama rewrite actions such as fix grammar, improve clarity, make professional, and make concise.
5. Add opt-in OpenAI-compatible bring-your-own API support with clear cloud-mode indicators.
6. Add specialized adapters and site controls for complex browser editors.
7. Prepare the shared engine and UI boundaries for a local desktop companion and later word-processor integrations.

## Version 1 non-goals

The first version will not include native system-wide overlays, native word-processor add-ins, iOS keyboard support, full-document analysis, team accounts, hosted billing, bundled paid API usage, background telemetry, or automation of consumer AI chat accounts.

## Contributing

Keep browser-independent writing behavior in `packages/core` and Firefox-specific behavior in `apps/firefox-extension`. New behavior should include focused tests, preserve local-only defaults, and pass:

```bash
npm run check
```

## License

Licensed under the [Apache License 2.0](LICENSE).
