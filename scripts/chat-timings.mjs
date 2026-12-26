// Where chat replies spend their time (CHAT-SPEED-01), by server region. Numbers
// only: no message content and no users. A deleted chat takes its timings along.
// Run with:  npm run chat:timings -- [days]
import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

const MEASURES = {
  "sign-in ms": "authMs",
  "load ms": "loadMs",
  "first word ms": "firstWordMs",
  "waiting for the AI ms": "waitMs",
  "total ms": "totalMs",
  "database trips": "queries",
};

const url = process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL;
const days = Number(process.argv[2]) || 1;
const pool = new Pool({ connectionString: url });
try {
  const { rows } = await pool.query(
    `select timing from "ChatTurn"
      where timing is not null and "startedAt" >= now() - make_interval(days => $1)`,
    [days],
  );
  const byRegion = Map.groupBy(rows, (row) => row.timing.region ?? "not on Vercel");
  if (!rows.length) console.log(`No timed replies in the last ${days} day(s).`);
  for (const [region, replies] of byRegion) {
    console.log(`\n${region}: ${replies.length} replies`);
    console.table(
      Object.fromEntries(
        Object.entries(MEASURES).map(([label, key]) => {
          const values = replies
            .map((row) => row.timing[key])
            .filter((value) => value !== null)
            .sort((a, b) => a - b);
          const at = (share) => values[Math.max(0, Math.ceil(values.length * share) - 1)];
          return [label, { median: at(0.5), "95%": at(0.95), slowest: values.at(-1) }];
        }),
      ),
    );
  }
} finally {
  await pool.end();
}
