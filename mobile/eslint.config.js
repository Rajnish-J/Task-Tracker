const { defineConfig, globalIgnores } = require("eslint/config");
const expo = require("eslint-config-expo/flat");

// Shared code from ../lib must stay pure: no database, no Next.js, no Node-only modules.
const banned = [
  { group: ["@/lib/db", "@/lib/db/*", "**/lib/db/**"], message: "The database is server-only." },
  { group: ["next", "next/*"], message: "Next.js is server/web-only." },
  { group: ["@/lib/auth", "@/lib/auth-session", "@/lib/security/*", "@/lib/api/handler", "@/lib/api/auth"], message: "Server-only module." },
  { group: ["@/lib/ai/tools", "@/lib/ai/tool-select", "@/lib/ai/model", "@/lib/ai/history"], message: "Server-only AI module." },
  { group: ["node:*", "fs", "path", "crypto", "stream", "child_process", "os"], message: "Node-only module." },
];

module.exports = defineConfig([
  globalIgnores(["dist/*", ".expo/*", "node_modules/*"]),
  expo,
  { rules: { "no-restricted-imports": ["error", { patterns: banned }] } },
  { files: ["*.config.js", "__tests__/**", "**/*.test.ts"], rules: { "no-restricted-imports": "off" } },
]);
