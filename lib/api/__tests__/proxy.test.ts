import { describe, expect, it } from "vitest";

import { isApiPath } from "@/proxy";

describe("proxy API paths", () => {
  it.each(["/api/v1/me", "/api/v1/meta", "/api/chat", "/api/chat/status", "/api/chat/conversations/x", "/api/health/foods/search"])(
    "%s skips the cookie redirect",
    (p) => expect(isApiPath(p)).toBe(true),
  );
  it.each(["/", "/login", "/health", "/api/v10", "/api/chatty", "/api/health/foods"])("%s does not", (p) =>
    expect(isApiPath(p)).toBe(false),
  );
});
