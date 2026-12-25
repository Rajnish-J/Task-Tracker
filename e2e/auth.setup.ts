import { expect, test as setup } from "@playwright/test";

import { BASE_URL } from "./env";

setup("sign up the test user", async ({ request }) => {
  const response = await request.post("/api/auth/sign-up/email", {
    headers: { origin: BASE_URL },
    data: { name: "Test User", email: "e2e@example.invalid", password: "e2e-password-123" },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  await request.storageState({ path: "e2e/.auth/user.json" });
});
