/**
 * Minimal Server-Sent Events parser for a streamed response body.
 * `feed(text)` takes any chunk; `onEvent({ event, data })` fires per event
 * (default event "message"), `onRetry(ms)` when the server sets `retry:`.
 * Comment lines (": ping") are ignored.
 */
export function createSseParser({ onEvent, onRetry } = {}) {
  let buffer = "";
  let event = "message";
  let data = [];

  const dispatch = () => {
    if (data.length) onEvent?.({ event, data: data.join("\n") });
    event = "message";
    data = [];
  };

  const line = (text) => {
    if (text === "") return dispatch();
    if (text.startsWith(":")) return undefined;
    const colon = text.indexOf(":");
    const field = colon === -1 ? text : text.slice(0, colon);
    let value = colon === -1 ? "" : text.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") event = value || "message";
    else if (field === "data") data.push(value);
    else if (field === "retry" && /^\d+$/.test(value)) onRetry?.(Number(value));
    return undefined;
  };

  return {
    feed(chunk) {
      buffer += chunk;
      const parts = buffer.split(/\r\n|\r|\n/);
      buffer = parts.pop();
      parts.forEach(line);
    },
  };
}
