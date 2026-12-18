import { expo } from "@better-auth/expo";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer } from "better-auth/plugins";

import { adminDb } from "@/lib/db";
import * as schema from "@/lib/db/schema";

// Email/password + Google authentication. better-auth reads the session
// cookie/JWT and maps users to the Drizzle
// `user`/`session`/`account`/`verification` tables.
export const auth = betterAuth({
  database: drizzleAdapter(adminDb, {
    provider: "pg",
    schema,
  }),
  // The Android app (Expo) signs in over the same endpoints. `expo()` handles
  // the app's origin and the Google redirect; `bearer()` lets a client send the
  // session token as `Authorization: Bearer <token>`, which getSession resolves
  // to the same user as the web cookie. Sign-in responses carry the token in
  // the `set-auth-token` header.
  plugins: [expo(), bearer()],
  trustedOrigins: [
    "tasktracker://",
    // Expo development builds, only outside production.
    ...(process.env.NODE_ENV === "production" ? [] : ["exp://", "exp://**"]),
  ],
  emailAndPassword: {
    enabled: true,
    // Sign the user in immediately after a successful sign-up so the client
    // redirect to `callbackURL` lands on an authenticated session.
    autoSignIn: true,
  },
  user: {
    // Allow the client `deleteUser()` flow used by the settings Danger zone.
    // Deleting a user cascades through session/account and our
    // Project/Section/Tag.userId FKs (and onward to columns/tasks/storyTasks).
    deleteUser: {
      enabled: true,
      // Crypto-shred: drop the user's data key so no copy of their ciphertext,
      // backups included, can be decrypted again (AND-SEC-07).
      afterDelete: async (deleted) => {
        const { shredOwnerKey } = await import("@/lib/security/shred");
        await shredOwnerKey({ type: "user", id: deleted.id });
      },
    },
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
  },
});
