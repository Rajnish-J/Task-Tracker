// Daily chat totals by model (CHAT-LIMIT-03), to compare with the provider's
// dashboard and to choose a plan. Counts and tokens only: no message content and
// no users. Days are UTC. Not counted: a step that was stopped or failed (it reports
// no tokens), and `npm run chat:eval`, which uses the same keys.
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
    `select day, model,
            sum(replies)::int as replies,
            sum("inputTokens")::int as input,
            sum("cachedInputTokens")::int as cached,
            sum("outputTokens")::int as output
       from "ChatTokenUsage"
      where day > to_char(now() at time zone 'utc' - make_interval(days => $1), 'YYYY-MM-DD')
      group by 1, 2
      order by 1 desc, 2`,
    [days],
  );
  if (rows.length) console.table(rows);
  else console.log(`No replies in the last ${days} days.`);
} finally {
  await pool.end();
}
