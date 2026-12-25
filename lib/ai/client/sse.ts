// Server-sent events as /api/chat writes them: `event: x\ndata: {json}\n\n`.
// Chunks can split anywhere, so the unfinished tail is kept for the next one.
export type SseEvent = { event: string; data: Record<string, unknown> };

export function createSseParser() {
  let buffer = "";
  return (chunk: string): SseEvent[] => {
    buffer += chunk;
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    const events: SseEvent[] = [];
    for (const frame of frames) {
      let event = "message";
      let data = "";
      for (const line of frame.split("\n")) {
        if (line.startsWith("event: ")) event = line.slice(7).trim();
        else if (line.startsWith("data: ")) data += line.slice(6);
      }
      if (!data) continue;
      try {
        events.push({ event, data: JSON.parse(data) as Record<string, unknown> });
      } catch {
        // Malformed frame — skip.
      }
    }
    return events;
  };
}
