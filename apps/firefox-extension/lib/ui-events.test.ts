import { describe, expect, it } from "vitest";
import { isEventFromUi } from "./ui-events";

describe("isEventFromUi", () => {
  it("recognizes focus events retargeted from the extension shadow tree", () => {
    const host = document.createElement("ai-writing-assistant");
    const event = {
      composedPath: () => [document.createElement("button"), host, document],
    };

    expect(isEventFromUi(event, host)).toBe(true);
  });

  it("does not ignore focus events from the host page", () => {
    const host = document.createElement("ai-writing-assistant");
    const textarea = document.createElement("textarea");
    const event = { composedPath: () => [textarea, document] };

    expect(isEventFromUi(event, host)).toBe(false);
  });
});
