# Encryption key runbook (Android Spec 2 · AND-SEC-07)

Master keys wrap one data key per user or team (table `DataKey`); data keys encrypt the fields.

## Set the keys
1. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
2. Store as `ENCRYPTION_MASTER_KEY_V1`:
   - **Vercel**: Project Settings → Environment Variables → add for **Production** and **Preview** (mark Sensitive).
   - **Development**: `.env` (git-ignored). Use a different key from production.
3. Back the key up in a password manager. **Losing a master key makes every row wrapped by it unreadable.**
4. Create the table once per database: `npm run db:data-key`.

## Rotate the master key
1. Generate a new key and add it as `ENCRYPTION_MASTER_KEY_V2`. **Keep V1 set.**
2. Redeploy so new keys wrap under V2 (the highest version is active; pin with `ENCRYPTION_ACTIVE_KEY_VERSION`).
3. Run `npm run db:keys:rotate` against each database. It re-wraps every data key under V2 and never touches data. Safe to re-run.
4. Confirm the app works, then remove V1 from Vercel and `.env`.

## Crypto-shred
Deleting a user (better-auth `deleteUser`) or a team (`deleteTeamCore`) deletes their `DataKey` row, so any copy of their ciphertext, backups included, can never be decrypted.

## Cutover: drop the plaintext columns (AND-SEC-08, human step)
Prepared, **not applied**. Until it runs, every protected value still has a plaintext copy beside its ciphertext.
Do this per database (dev first, then production):
1. `npm run db:data-key`, then `npm run db:encrypted-columns` (tables and `…Enc` columns).
2. `npm run db:encrypt:backfill`, then `npm run db:encrypt:verify`. It must end with "All protected columns round-trip".
3. Deploy a build that no longer reads or writes the plaintext columns (remove them from `lib/db/*schema.ts`, the cores and the `open*` fallbacks; `tsc` lists every use). The current branch still dual-writes, so it needs this follow-up before step 4.
4. `npm run db:encrypt:cutover` (dry run: prints the statements), then `npm run db:encrypt:cutover -- --confirm`. It refuses if any row lacks ciphertext. The same SQL is in `drizzle/cutover/0017_drop_plaintext.sql` for review.
5. `npm run db:security:verify` (every protected column holds only `enc1:` values).
6. Neon keeps plaintext in its point-in-time history and any older branches until retention ends:
   - shorten the history window, or wait it out;
   - delete stale branches;
   - record the date in `ISSUES.md` (Android Spec 2 · AND-SEC-08).

## App database role (row-level security)

`DATABASE_URL` must connect as `tasktracker_app` (created by `scripts/sql/app-role.sql`), which does not own the tables and has no `BYPASSRLS`. `DATABASE_URL_ADMIN` is the table owner, used by `drizzle-kit`, the `scripts/` and better-auth's tables. Set both in Vercel (production and preview) and in `.env`. Per-request code runs through `withUserDb(uid, fn)` in `lib/db/index.ts`.
