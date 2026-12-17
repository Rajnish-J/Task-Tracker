// Import first in scripts that run as a table owner through lib/db: it points
// the app connection at DATABASE_URL_ADMIN, since the restricted app role sees
// no rows without a user scope (row-level security).
if (process.env.DATABASE_URL_ADMIN) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_ADMIN;
}
