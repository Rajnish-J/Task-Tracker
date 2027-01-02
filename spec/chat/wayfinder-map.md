# Chat Assistant: wayfinder map

<!-- gh-links -->
> **Posted:** [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387), labelled `wayfinder:map`, on 2026-12-24. The 9 tickets below are its sub-issues: 3 are decided and closed, and 6 are open. Each open ticket blocks the `CHAT-*` sub-issue it affects.

## Map body

### Destination

A complete set of chat specs (`spec/chat/`), with every blocking decision made, so anyone can build the next sub-issue without asking a product question. The result is a chat assistant that never loses a message, understands normal requests, and shows clearly what it did.

### Notes

- **Domain:** the AI chat of the Task-Tracker app: the `/chat` page, the floating widget and the Android chat, all on `/api/chat`.
- **Branches:** `develop` is the base. Each spec has its own branch and PR into `develop`. One PR then takes `develop` to `main`.
- **Skills to consult:** grilling and domain-modeling for decision tickets; `frontend-design` for the interface.
- **Standing preferences:**
  - Only add to the chat API. Installed Android apps must keep working.
  - Keep message text and titles encrypted, and never log them.
  - Wrap every scroll region in `components/ui/scroll-area.tsx`.
  - Tests use scripted AI replies. Real AI calls are few and run by hand.
  - Keep `ISSUES.md` and `spec/chat/` in step with GitHub.

### Decisions so far

- [Rewrite the chat or rebuild the middle](https://github.com/Rajnish-J/Task-Tracker/issues/388): keep the tools, ownership checks, encryption, saved chats and shared API; rebuild replies, tool selection, speed and limits.
- [Who owns a reply](https://github.com/Rajnish-J/Task-Tracker/issues/389): the server; each message is a saved turn with a status, and every step is saved as it finishes.
- [How tools are offered and deletes confirmed](https://github.com/Rajnish-J/Task-Tracker/issues/390): a fixed, shorter tool list with no guessing, and a Delete / Cancel card enforced by the server.
- [Reply when the page closes](https://github.com/Rajnish-J/Task-Tracker/issues/393): the server finishes it; only Stop stops it. Installed Android apps, which send no turn id, still stop by disconnecting.
- **Health and Finance in the chat**, decided on 2027-01-02, no issue yet ([spec 10](spec%2010%20-%20health-and-finance.md)):
  - one assistant for all three trackers, which opens a tracker’s tools when it needs them;
  - every model may be used, including the Gemini backup, after the user accepts a notice for that tracker;
  - in Health only deletes wait for a button; in Finance every change does.

### Not yet specified

- **Undo:** taking back the assistant’s last action. Depends on how turns and actions are saved.
- **Team boards:** letting the assistant work in a team space with team permissions.
- **Daily summary and suggestions:** what is due today and what to do next.
- **Mentions:** picking a task or board with `@`.

### Out of scope

- Moving to another chat library: it would break the Android app and not fix the server.
- Voice, file and image input.
- A public or shared chat link.

## Tickets

### Rewrite the chat or rebuild the middle

- **Issue:** [#388](https://github.com/Rajnish-J/Task-Tracker/issues/388) · `wayfinder:grilling` · ✅ Closed

**Question:** The chat page loses messages, refuses normal requests and is slow. Should it be rewritten, for example on another chat library, or should the weak parts be rebuilt on the current foundation?

**Resolution:**

- Keep the foundation: the tools use the same rules as the forms, chats are encrypted, and the web and Android share one API.
- Rebuild four parts: who owns a reply, how tools are offered, database trips, and AI limits.
- Only add to the API, so installed Android apps keep working.
- Not chosen: another chat library. It would break Android and would not fix the server problems.

### Who owns a reply

- **Issue:** [#389](https://github.com/Rajnish-J/Task-Tracker/issues/389) · `wayfinder:grilling` · ✅ Closed

**Question:** A reply belongs to the browser page that shows it, so leaving the page or an error loses it. Who should own the reply and its state?

**Resolution:**

- The server owns it. Each message creates a turn: running, done, stopped or failed.
- Every step is saved when it finishes.
- The client creates the turn id, so one message cannot run twice.
- What happens when the page closes is a separate question: [Reply when the page closes](https://github.com/Rajnish-J/Task-Tracker/issues/393).

### How tools are offered and deletes confirmed

- **Issue:** [#390](https://github.com/Rajnish-J/Task-Tracker/issues/390) · `wayfinder:grilling` · ✅ Closed

**Question:** Tools are chosen by matching words in the last message, so “yes” removes the delete tool. Should the matching be improved, or replaced? How should a delete be confirmed?

**Resolution:**

- Remove the word matching. Synonyms can never cover “yes” or every language.
- Always send every enabled tool, then make the list shorter.
- Large deletes wait for a button press that the server checks.

### AI provider plan and allowance

- **Issue:** [#391](https://github.com/Rajnish-J/Task-Tracker/issues/391) · `wayfinder:grilling` · ⬜ Open

**Question:** The current plan allows about one action a minute, shared by everyone. Will chat stay on this plan or move to a higher one? How many messages a day should each user get?

**Recommended default:** move to a higher plan if real users depend on chat, and decide the allowance from the numbers collected in CHAT-LIMIT-03 ([#444](https://github.com/Rajnish-J/Task-Tracker/issues/444)).

**Blocks:** CHAT-LIMIT-04 ([#445](https://github.com/Rajnish-J/Task-Tracker/issues/445))

### Backup model

- **Issue:** [#392](https://github.com/Rajnish-J/Task-Tracker/issues/392) · `wayfinder:grilling` · ⬜ Open

**Question:** When the main model is limited or down, which model takes over: GPT-OSS 20B at the same provider (weaker), or Gemini (a second company would receive task text)?

**Recommended default:** GPT-OSS 20B. No new company receives user data.

**Decided:** Gemini 3.5 Flash-Lite, knowing that a second company then receives chat and task text. `CHAT_BACKUP_MODEL` changes it or turns it off.

**Blocks:** CHAT-LIMIT-05 ([#446](https://github.com/Rajnish-J/Task-Tracker/issues/446))

### Reply when the page closes

- **Issue:** [#393](https://github.com/Rajnish-J/Task-Tracker/issues/393) · `wayfinder:grilling` · ⬜ Open

**Question:** If someone closes the page or loses the connection mid-reply, should the assistant finish the work or stop?

**Recommended default:** finish. Only the Stop button stops it.

**Decided** on 2026-12-25: the recommended default.

**Blocks:** CHAT-TURN-05 ([#419](https://github.com/Rajnish-J/Task-Tracker/issues/419))

### Live site timing

- **Issue:** [#394](https://github.com/Rajnish-J/Task-Tracker/issues/394) · `wayfinder:task` · ⬜ Open
- **Blocked by:** CHAT-SPEED-01 ([#438](https://github.com/Rajnish-J/Task-Tracker/issues/438))

**Question:** How slow is chat on the live site, and does the site run in the same region as the database?

**Checklist**

- [x] Check the function region: `iad1`, US East (read from the live site’s responses on 2026-12-26).
- [ ] Check the database region in Neon. The one in the local `.env` is `us-east-1`, also US East; confirm that production uses the same.
- [ ] After CHAT-SPEED-01 ([#438](https://github.com/Rajnish-J/Task-Tracker/issues/438)) is live, record the median and slowest times for one day.

**Recommended default:** none; this needs real numbers.

**Blocks:** CHAT-SPEED-04 ([#441](https://github.com/Rajnish-J/Task-Tracker/issues/441))

### One-trip queries with row-level security

- **Issue:** [#395](https://github.com/Rajnish-J/Task-Tracker/issues/395) · `wayfinder:research` · ⬜ Open

**Question:** Can each query set the user and run in a single database trip with the installed Neon driver and Drizzle, without weakening row-level security? Compare Neon’s HTTP batch transactions with a request-wide transaction. Cover result formats, errors, pooled connections and interactive transactions.

**Recommended default:** Neon’s batch transactions for single queries; interactive transactions stay as they are.

**Decided** on 2026-12-26: the recommended default, behind `DB_ONE_TRIP`.

- The batch runs as one transaction, so the user setting ends with it, also after an error.
- Error codes and constraint names arrive unchanged.
- The installed driver reads type settings only on each query. Set anywhere else they are ignored: times lose their milliseconds, and in raw SQL shift by the server’s time zone.
- Measured from a developer computer against Neon: 784 ms as usual, 257 ms in one trip (median of 20). On the live site, in the same region as the database, the gain is likely to be much smaller.
- A request-wide transaction was not chosen: it would hold a connection while waiting for the AI.

**Blocks:** CHAT-SPEED-04 ([#441](https://github.com/Rajnish-J/Task-Tracker/issues/441))

### Look of action rows and task cards

- **Issue:** [#396](https://github.com/Rajnish-J/Task-Tracker/issues/396) · `wayfinder:prototype` · ⬜ Open

**Question:** How should actions, task cards and the Delete / Cancel card look, on desktop, in the widget and on a phone?

**Recommended default:** one-line action rows with an Open link, and compact cards that reuse the board’s status and priority styles.

**Decided:** the recommended default.

**Blocks:** CHAT-UI-02 ([#448](https://github.com/Rajnish-J/Task-Tracker/issues/448))
