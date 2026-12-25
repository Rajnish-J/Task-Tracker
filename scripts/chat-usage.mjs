// Daily chat totals by model (CHAT-LIMIT-03), to compare with the provider's
// dashboard and to choose a plan. Counts and tokens only: no message content and
// no users. Days are UTC.
// Run with:  npm run chat:usage -- [days]
import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

const url = process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL;
const days = Number(process.argv[2]) || 14;
const pool = new Pool({ connectionString: url });
try {
  const { rows } = await pool.query(
    `select to_char("startedAt", 'YYYY-MM-DD') as day,
            coalesce("backupModel", "model") as model,
            count(*)::int as replies,
            coalesce(sum("inputTokens"), 0)::int as input,
            coalesce(sum("cachedInputTokens"), 0)::int as cached,
            coalesce(sum("outputTokens"), 0)::int as output
       from "ChatTurn"
      where "startedAt" >= now() - make_interval(days => $1)
      group by 1, 2
      order by 1 desc, 2`,
    [days],
  );
  if (rows.length) console.table(rows);
  else console.log(`No replies in the last ${days} days.`);
} finally {
  await pool.end();
}
