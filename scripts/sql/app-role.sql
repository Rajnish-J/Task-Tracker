-- Run once per database as the owner/admin. Replace the password.
-- The app role does not own the tables and cannot bypass row-level security.
CREATE ROLE tasktracker_app LOGIN PASSWORD 'CHANGE_ME' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
GRANT USAGE ON SCHEMA public TO tasktracker_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO tasktracker_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO tasktracker_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO tasktracker_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO tasktracker_app;
