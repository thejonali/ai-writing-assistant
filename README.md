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
- offers 500 ms, 900 ms, and 1500 ms check delays;
- can add optional LanguageTool results to the same suggestion flow;
- supports user-triggered Ollama and OpenAI-compatible rewrites for the active sentence or selection; and
- keeps every network provider disabled until the user explicitly enables it.

Specialized site adapters, inline underlines, comprehensive spell checking, and full style analysis remain planned features.

## How it works

1. The content script detects a supported editor when it receives focus.
2. After the configured typing delay, the shared local rules engine checks its text.
3. A badge appears near the editor when issues are found.
4. The user opens the suggestion card and applies or dismisses the current suggestion.
5. Applying a suggestion updates only the affected text, preserves surrounding editor markup, and advances to the next issue.
6. If a rewrite provider is enabled, the user can explicitly rewrite the current sentence or selected text and review the result before applying it.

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

- Automatic local and LanguageTool checks currently run against the entire active field; rewrite requests are limited to the selection or current sentence.
- Targeted replacements preserve surrounding `contenteditable` markup, but complex custom editors can still require dedicated adapters.
- Suggestions are presented one at a time and do not yet render inline underlines.
- The local dictionary is intentionally small and does not provide comprehensive spell checking.
- Site-level disable controls and custom dictionaries are not implemented yet.
- The extension has been built and unit tested, but cross-site manual browser coverage is still in progress.

## Privacy and security

The default configuration is local-only:

- no telemetry or analytics;
- no network calls until a provider is enabled;
- no bundled API keys;
- no logging or storage of writing-field text;
- only extension settings are stored in `browser.storage.local`; and
- password, payment-card, one-time-code, Social Security number, and similar sensitive fields are excluded using field types and semantic hints.

The extension requests `storage` for settings and provider configuration. It requests access to all sites because the content script must detect writing fields on arbitrary pages. The manifest declares provider transmission categories as optional, and Firefox asks for built-in data permission before a provider is enabled. With those permissions denied, the background bridge rejects provider requests and local rules continue to work.

LanguageTool and Ollama can target local services. LanguageTool receives active-field text during automatic checks only when enabled. Ollama and OpenAI-compatible providers receive only the selected text or current sentence after the user clicks Rewrite. Cloud credentials are stored in `browser.storage.local`; the project does not ship a provider key.

## Optional providers

Open the extension settings page to configure providers:

- **LanguageTool:** enable it and set a local or user-controlled `/v2/check` endpoint. Its suggestions are normalized into the shared issue format, and failures do not stop local rules.
- **Ollama:** enable it, set the endpoint and installed model, then choose Ollama as the rewrite provider.
- **OpenAI-compatible:** explicitly enable cloud mode and supply a base URL ending in `/v1`, API key, model, and display label. The extension calls `/chat/completions` only from a rewrite action.

Each provider has a connection test. Connection tests request Firefox's optional data permission, then save the visible provider configuration and enable the provider being tested. The privacy control can disable all providers, clear the stored cloud API key, and revoke those optional data permissions.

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

The provider boundary supports:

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
- current-sentence and explicit-selection rewrite scoping;
- provider response mapping, request shape, and HTTP failures;
- disabled-provider guards and runtime-message validation; and
- backward-compatible settings normalization with network providers off by default.

Manual browser testing should cover a plain textarea first, followed by representative GitHub, Reddit, LinkedIn, and Gmail writing surfaces. Rich document editors are outside the current supported scope.

## Roadmap

1. Improve sentence and paragraph extraction, caret mapping, inline issue rendering, and editor-safe replacements.
2. Expand local spelling, punctuation, readability, and custom dictionary support.
3. Add specialized adapters, inline issue rendering, and site controls for complex browser editors.
4. Improve provider result ranking, overlap handling, and per-provider privacy controls.
5. Prepare the shared engine and UI boundaries for a local desktop companion and later word-processor integrations.

## Version 1 non-goals

The first version will not include native system-wide overlays, native word-processor add-ins, iOS keyboard support, full-document analysis, team accounts, hosted billing, bundled paid API usage, background telemetry, or automation of consumer AI chat accounts.

## Contributing

Keep browser-independent writing behavior in `packages/core` and Firefox-specific behavior in `apps/firefox-extension`. New behavior should include focused tests, preserve local-only defaults, and pass:

```bash
npm run check
```

## License

Licensed under the [Apache License 2.0](LICENSE).
