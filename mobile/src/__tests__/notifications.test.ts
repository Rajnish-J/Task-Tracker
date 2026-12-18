import { messageFor, pollInterval, POLL_MS } from "~/lib/notifications";

const base = { id: "1", readAt: null, createdAt: "2026-12-17T00:00:00Z" };

describe("notifications", () => {
  it("polls every 15 seconds in the foreground and not in the background", () => {
    expect(POLL_MS).toBe(15_000);
    expect(pollInterval(true)).toBe(15_000);
    expect(pollInterval(false)).toBe(false);
  });

  it("words notifications like the web", () => {
    expect(messageFor({ ...base, type: "team_invite", payload: { actorName: "Sam", teamName: "Core" } })).toBe("Sam invited you to join Core.");
    expect(messageFor({ ...base, type: "member_removed", payload: { actorEmail: "a@b.co" } })).toBe("You were removed from a team by a@b.co.");
    expect(messageFor({ ...base, type: "other", payload: {} })).toBe("You have a new notification.");
  });
});
