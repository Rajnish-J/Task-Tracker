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
