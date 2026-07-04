export function isEventFromUi(
  event: Pick<Event, "composedPath">,
  uiHost: EventTarget,
): boolean {
  return event.composedPath().includes(uiHost);
}
