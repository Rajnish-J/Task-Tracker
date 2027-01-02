# Chat Assistant: plan and spec set

The plan for making the AI chat reliable, fast and easy to use. It covers the `/chat` page, the floating widget and the Android chat, which all use `/api/chat`.

It keeps the foundation (tools, ownership checks, encryption, saved chats, one API) and rebuilds four parts: who owns a reply, how tools are offered, database trips, and AI limits.

| File | Purpose |
|---|---|
| [wayfinder-map.md](wayfinder-map.md) | Destination, decisions so far, open decisions, what is not yet specified, out of scope |
| [spec 10](spec%2010%20-%20health-and-finance.md) | Health and Finance in the chat. Built on `feat/chat-trackers`, not merged; no GitHub issue yet |
| `spec 1` … `spec 5` | One spec per feature. Each is a GitHub issue, and its `CHAT-*` sections are the sub-issues |
| this README | Findings, decisions, build order and the issue list |

<!-- gh-links -->
> **Status:** all five specs are built and merged into `develop`, and none of it is on `main` yet. Still open: a day of live timings ([#438](https://github.com/Rajnish-J/Task-Tracker/issues/438)), a comparison with the providers’ dashboards ([#444](https://github.com/Rajnish-J/Task-Tracker/issues/444)), switching on one-trip queries ([#441](https://github.com/Rajnish-J/Task-Tracker/issues/441)), and a check with an installed Android build. **Posted on 2026-12-24:** [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387), 9 decision tickets, 5 specs and 48 sub-issues. The plan began as 9 specs and was merged into 5. The four closed specs ([#398](https://github.com/Rajnish-J/Task-Tracker/issues/398), [#400](https://github.com/Rajnish-J/Task-Tracker/issues/400), [#402](https://github.com/Rajnish-J/Task-Tracker/issues/402), [#404](https://github.com/Rajnish-J/Task-Tracker/issues/404)) say where their sub-issues went.

---

## 1. What testing found

Version 0.22.1 was tested on 2026-12-24 as a normal user, in a real browser. Specs refer to these numbers as “test finding”.

| # | Severity | Finding | Fixed by |
|---|---|---|---|
| 1 | Critical | The first message in a new chat never gets a reply | CHAT-SEND-01 ([#410](https://github.com/Rajnish-J/Task-Tracker/issues/410)) |
| 2 | Critical | Unanswered messages run later and create surprise or duplicate tasks | CHAT-SEND-03 ([#412](https://github.com/Rajnish-J/Task-Tracker/issues/412)), CHAT-TURN-03 ([#417](https://github.com/Rajnish-J/Task-Tracker/issues/417)) |
| 3 | High | Saying “yes” to a delete does not work | CHAT-TOOL-01 ([#426](https://github.com/Rajnish-J/Task-Tracker/issues/426)), CHAT-SAFE-01 ([#434](https://github.com/Rajnish-J/Task-Tracker/issues/434)), CHAT-SAFE-02 ([#435](https://github.com/Rajnish-J/Task-Tracker/issues/435)) |
| 4 | High | About one action a minute, then a long silence or an error | CHAT-LIMIT-02 ([#443](https://github.com/Rajnish-J/Task-Tracker/issues/443)) |
| 5 | High | Every message is slow, even without the AI | CHAT-SPEED-01 ([#438](https://github.com/Rajnish-J/Task-Tracker/issues/438)), CHAT-SPEED-02 ([#439](https://github.com/Rajnish-J/Task-Tracker/issues/439)), CHAT-SPEED-03 ([#440](https://github.com/Rajnish-J/Task-Tracker/issues/440)), CHAT-SPEED-04 ([#441](https://github.com/Rajnish-J/Task-Tracker/issues/441)) |
| 6 | High | Turning off all tools leaves them all on | CHAT-TOOL-02 ([#427](https://github.com/Rajnish-J/Task-Tracker/issues/427)) |
| 7 | High | Sending while a chat is still loading loses the message | CHAT-SEND-02 ([#411](https://github.com/Rajnish-J/Task-Tracker/issues/411)) |
| 8 | High | After an error, the reply disappears although the work was done | CHAT-TURN-02 ([#416](https://github.com/Rajnish-J/Task-Tracker/issues/416)) |
| 9 | Medium | A failed action looks successful after a refresh | CHAT-TURN-04 ([#418](https://github.com/Rajnish-J/Task-Tracker/issues/418)) |
| 10 | Medium | If the connection drops, the reply just stops, with no error | CHAT-CLIENT-04 ([#424](https://github.com/Rajnish-J/Task-Tracker/issues/424)) |
| 11 | Medium | After an error the typed text is gone and there is no Retry button | CHAT-SEND-04 ([#413](https://github.com/Rajnish-J/Task-Tracker/issues/413)), CHAT-UI-07 ([#453](https://github.com/Rajnish-J/Task-Tracker/issues/453)) |
| 12 | Medium | After Stop, or leaving mid-reply, the half-written answer is lost | CHAT-TURN-05 ([#419](https://github.com/Rajnish-J/Task-Tracker/issues/419)), CHAT-CLIENT-03 ([#423](https://github.com/Rajnish-J/Task-Tracker/issues/423)), CHAT-CLIENT-05 ([#425](https://github.com/Rajnish-J/Task-Tracker/issues/425)) |
| 13 | Medium | The Compound model always fails | CHAT-LIMIT-01 ([#442](https://github.com/Rajnish-J/Task-Tracker/issues/442)) |
| 14 | Medium | Sentences from separate steps run together | CHAT-CLIENT-02 ([#422](https://github.com/Rajnish-J/Task-Tracker/issues/422)) |
| 15 | Medium | Impossible dates are changed silently | CHAT-TOOL-03 ([#428](https://github.com/Rajnish-J/Task-Tracker/issues/428)) |
| 16 | Medium | Risk of losing notes, description, link and due date when editing one field | CHAT-TOOL-04 ([#429](https://github.com/Rajnish-J/Task-Tracker/issues/429)) |
| 17 | Low | Smaller interface and keyboard problems | CHAT-SEND-05 ([#414](https://github.com/Rajnish-J/Task-Tracker/issues/414)), CHAT-UI-01 ([#447](https://github.com/Rajnish-J/Task-Tracker/issues/447)), CHAT-UI-03 ([#449](https://github.com/Rajnish-J/Task-Tracker/issues/449)), CHAT-UI-04 ([#450](https://github.com/Rajnish-J/Task-Tracker/issues/450)), CHAT-UI-05 ([#451](https://github.com/Rajnish-J/Task-Tracker/issues/451)), CHAT-UI-06 ([#452](https://github.com/Rajnish-J/Task-Tracker/issues/452)) |

All 22 tools worked when they were called correctly.

### Measurements

Taken from a development computer, not the live site. [Live site timing](https://github.com/Rajnish-J/Task-Tracker/issues/394) covers the live numbers.

| What | Result |
|---|---|
| One database trip | 262 ms |
| One normal query (begin, query, commit) | 773 ms |
| New database connection | 1,036 ms |
| A plain “hi”, with an instant fake AI | about 10 seconds |
| System prompt | 3,482 characters |
| All 22 tool descriptions | 14,334 characters, about 80% of the fixed prompt |
| Everyday phrases where Auto offered the wrong tools | 17 of 24 |

## 2. Decisions

Decided:

- **[Rewrite the chat or rebuild the middle](https://github.com/Rajnish-J/Task-Tracker/issues/388):** keep the tools, ownership checks, encryption, saved chats and shared API; rebuild replies, tool selection, speed and limits.
- **[Who owns a reply](https://github.com/Rajnish-J/Task-Tracker/issues/389):** the server; each message is a saved turn with a status, and every step is saved as it finishes.
- **[How tools are offered and deletes confirmed](https://github.com/Rajnish-J/Task-Tracker/issues/390):** a fixed, shorter tool list with no guessing, and a Delete / Cancel card enforced by the server.
- **[Reply when the page closes](https://github.com/Rajnish-J/Task-Tracker/issues/393):** the server finishes it; only Stop stops it. Installed Android apps, which send no turn id, still stop by disconnecting.
- **[Backup model](https://github.com/Rajnish-J/Task-Tracker/issues/392):** Gemini 3.5 Flash-Lite, knowing that a second company then receives chat and task text. `CHAT_BACKUP_MODEL` changes it or turns it off.
- **[Look of action rows and task cards](https://github.com/Rajnish-J/Task-Tracker/issues/396):** the recommended default, one-line action rows with an Open link and compact cards in the board’s status and priority styles.
- **[Daily allowance](https://github.com/Rajnish-J/Task-Tracker/issues/391):** replies are counted, but no limit applies until `CHAT_DAILY_LIMIT` is set. The AI plan itself is still open.
- **[One-trip queries with row-level security](https://github.com/Rajnish-J/Task-Tracker/issues/395):** Neon’s batch transactions for single queries, behind `DB_ONE_TRIP`; interactive transactions stay as they are.

Still open. Each has a recommended default, except the one that needs real numbers:

| Decision | Recommended default | Blocks |
|---|---|---|
| [AI provider plan and allowance](https://github.com/Rajnish-J/Task-Tracker/issues/391) | move to a higher plan if real users depend on chat, and set the limit from the numbers collected in CHAT-LIMIT-03 ([#444](https://github.com/Rajnish-J/Task-Tracker/issues/444)). | the value of `CHAT_DAILY_LIMIT` |
| [Live site timing](https://github.com/Rajnish-J/Task-Tracker/issues/394) | none; this needs real numbers. | switching on CHAT-SPEED-04 ([#441](https://github.com/Rajnish-J/Task-Tracker/issues/441)) |

## 3. Specs

| Spec | Goal | Branch | Depends on | Issue | Sub-issues |
|---|---|---|---|---|---|
| [1. Sending Messages & Tests](spec%201%20-%20sending-and-tests.md) | Every message that is sent gets an answer or a clear error, and tests keep it that way. | `feat/chat-sending` | – | [#397](https://github.com/Rajnish-J/Task-Tracker/issues/397) | 9 |
| [2. Reliable Replies](spec%202%20-%20reliable-replies.md) | A reply is never lost. The server saves each step, and the page, widget and Android app all show the same result. | `feat/chat-replies` | Spec 1 | [#399](https://github.com/Rajnish-J/Task-Tracker/issues/399) | 11 |
| [3. Assistant Tools & Safe Deletes](spec%203%20-%20assistant-tools.md) | The assistant always has the actions it needs, changes only what was asked, and waits for a button press before large deletes. | `feat/chat-tools` | Spec 1, Spec 2 | [#401](https://github.com/Rajnish-J/Task-Tracker/issues/401) | 12 |
| [4. Speed & AI Limits](spec%204%20-%20speed-and-limits.md) | Simple answers start in under 3 seconds on the live site. When the AI is busy, users see why and for how long. | `feat/chat-speed` | Spec 1, Spec 2 | [#403](https://github.com/Rajnish-J/Task-Tracker/issues/403) | 9 |
| [5. Chat Interface](spec%205%20-%20chat-interface.md) | Replies are easy to read, results are easy to open, and everything works on a phone and by keyboard. | `feat/chat-interface` | Spec 2, Spec 3 | [#405](https://github.com/Rajnish-J/Task-Tracker/issues/405) | 7 |

## 4. Build order

1. **Stop losing messages:** Spec 1, then CHAT-TOOL-01 to CHAT-TOOL-03 from Spec 3. Release these first, because chat is close to unusable without them.
2. **Reliable replies:** Spec 2.
3. **The rest:** Specs 3, 4 and 5. Specs 3 and 4 can run side by side.

### Branches

- `develop` is the base. Each spec has its own branch and PR into `develop`.
- One PR then takes `develop` to `main`. Nothing is committed to `main` directly.
- CI runs on pull requests into `develop`, including the browser tests (CHAT-TEST-04, [#409](https://github.com/Rajnish-J/Task-Tracker/issues/409)).

### Rules for every spec

- Only add to the chat API. Installed Android apps must keep working.
- Keep message text and titles encrypted, and never log them.
- Wrap every scroll region in `components/ui/scroll-area.tsx`.
- Tests use scripted AI replies.

### Before and after the release to `main`

1. Run `npm run db:chat-turns`, `npm run db:chat-approvals` and `npm run db:chat-usage` against the production database first. Chat fails without them. They only add things, and are safe to run again.
2. After a day, run `npm run chat:timings` and `npm run chat:usage`. Compare the tokens with the Groq and Gemini dashboards.
3. Set `DB_ONE_TRIP=1`, and compare the timings again. Unset it to go back.

## 5. GitHub issues

Labels: specs have `spec`, `feature` and `chat`. Sub-issues have `chat`, a priority, and `bug` or `enhancement`. The map and its tickets have only `wayfinder:` labels. Parents and blocking are native GitHub links.

**[Chat Spec 1 · Sending Messages & Tests](https://github.com/Rajnish-J/Task-Tracker/issues/397)**

- [#406](https://github.com/Rajnish-J/Task-Tracker/issues/406) CHAT-TEST-01 · Scripted AI for tests (P0)
- [#407](https://github.com/Rajnish-J/Task-Tracker/issues/407) CHAT-TEST-02 · Browser tests for the main chat flows (P0)
- [#408](https://github.com/Rajnish-J/Task-Tracker/issues/408) CHAT-TEST-03 · Unit tests for history, tools and the stream (P0)
- [#409](https://github.com/Rajnish-J/Task-Tracker/issues/409) CHAT-TEST-04 · Run chat tests on every pull request (P0)
- [#410](https://github.com/Rajnish-J/Task-Tracker/issues/410) CHAT-SEND-01 · The first message in a new chat gets its reply (P0)
- [#411](https://github.com/Rajnish-J/Task-Tracker/issues/411) CHAT-SEND-02 · Block sending while a chat is loading (P0)
- [#412](https://github.com/Rajnish-J/Task-Tracker/issues/412) CHAT-SEND-03 · Do not run unanswered messages later (P0)
- [#413](https://github.com/Rajnish-J/Task-Tracker/issues/413) CHAT-SEND-04 · Keep the typed text when sending fails (P1)
- [#414](https://github.com/Rajnish-J/Task-Tracker/issues/414) CHAT-SEND-05 · “Chat not found” page (P1)

**[Chat Spec 2 · Reliable Replies](https://github.com/Rajnish-J/Task-Tracker/issues/399)**

- [#415](https://github.com/Rajnish-J/Task-Tracker/issues/415) CHAT-TURN-01 · Turn table and message link (P0)
- [#416](https://github.com/Rajnish-J/Task-Tracker/issues/416) CHAT-TURN-02 · Save each step when it finishes (P0)
- [#417](https://github.com/Rajnish-J/Task-Tracker/issues/417) CHAT-TURN-03 · Save and show stopped and failed replies (P0)
- [#418](https://github.com/Rajnish-J/Task-Tracker/issues/418) CHAT-TURN-04 · Remember whether each action worked (P1)
- [#419](https://github.com/Rajnish-J/Task-Tracker/issues/419) CHAT-TURN-05 · Finish the reply when the page closes (P1)
- [#420](https://github.com/Rajnish-J/Task-Tracker/issues/420) CHAT-TURN-06 · The same message can never run twice (P1)
- [#421](https://github.com/Rajnish-J/Task-Tracker/issues/421) CHAT-CLIENT-01 · One stream reader and message updater (P0)
- [#422](https://github.com/Rajnish-J/Task-Tracker/issues/422) CHAT-CLIENT-02 · Show text and actions in the order they happened (P0)
- [#423](https://github.com/Rajnish-J/Task-Tracker/issues/423) CHAT-CLIENT-03 · One chat store for the page and the widget (P0)
- [#424](https://github.com/Rajnish-J/Task-Tracker/issues/424) CHAT-CLIENT-04 · Notice a dropped connection and offer Retry (P0)
- [#425](https://github.com/Rajnish-J/Task-Tracker/issues/425) CHAT-CLIENT-05 · Refresh boards after Stop and errors (P1)

**[Chat Spec 3 · Assistant Tools & Safe Deletes](https://github.com/Rajnish-J/Task-Tracker/issues/401)**

- [#426](https://github.com/Rajnish-J/Task-Tracker/issues/426) CHAT-TOOL-01 · Stop guessing tools from the last message (P0)
- [#427](https://github.com/Rajnish-J/Task-Tracker/issues/427) CHAT-TOOL-02 · Turning off all tools means no tools (P0)
- [#428](https://github.com/Rajnish-J/Task-Tracker/issues/428) CHAT-TOOL-03 · Refuse impossible dates (P1)
- [#429](https://github.com/Rajnish-J/Task-Tracker/issues/429) CHAT-TOOL-04 · Clear a field only when asked (P1)
- [#430](https://github.com/Rajnish-J/Task-Tracker/issues/430) CHAT-TOOL-05 · Find tasks across all boards (P0)
- [#431](https://github.com/Rajnish-J/Task-Tracker/issues/431) CHAT-TOOL-06 · Shorter descriptions and fewer tools (P1)
- [#432](https://github.com/Rajnish-J/Task-Tracker/issues/432) CHAT-TOOL-07 · Prompt order, today’s date and time zone (P1)
- [#433](https://github.com/Rajnish-J/Task-Tracker/issues/433) CHAT-TOOL-08 · Phrase set to measure the assistant (P1)
- [#434](https://github.com/Rajnish-J/Task-Tracker/issues/434) CHAT-SAFE-01 · The server waits for approval before deleting (P0)
- [#435](https://github.com/Rajnish-J/Task-Tracker/issues/435) CHAT-SAFE-02 · Delete and Cancel card on the web (P0)
- [#436](https://github.com/Rajnish-J/Task-Tracker/issues/436) CHAT-SAFE-03 · Approvals on Android, and older apps (P1)
- [#437](https://github.com/Rajnish-J/Task-Tracker/issues/437) CHAT-SAFE-04 · Open approvals after a refresh (P1)

**[Chat Spec 4 · Speed & AI Limits](https://github.com/Rajnish-J/Task-Tracker/issues/403)**

- [#438](https://github.com/Rajnish-J/Task-Tracker/issues/438) CHAT-SPEED-01 · Record where the time goes (P0)
- [#439](https://github.com/Rajnish-J/Task-Tracker/issues/439) CHAT-SPEED-02 · Fewer and grouped queries per message (P1)
- [#440](https://github.com/Rajnish-J/Task-Tracker/issues/440) CHAT-SPEED-03 · Add checklist items in one go (P1)
- [#441](https://github.com/Rajnish-J/Task-Tracker/issues/441) CHAT-SPEED-04 · One database trip per query, app-wide (P1)
- [#442](https://github.com/Rajnish-J/Task-Tracker/issues/442) CHAT-LIMIT-01 · Remove the Compound model (P0)
- [#443](https://github.com/Rajnish-J/Task-Tracker/issues/443) CHAT-LIMIT-02 · Show when the AI is busy (P0)
- [#444](https://github.com/Rajnish-J/Task-Tracker/issues/444) CHAT-LIMIT-03 · Record tokens for each reply (P1)
- [#445](https://github.com/Rajnish-J/Task-Tracker/issues/445) CHAT-LIMIT-04 · Fair use per user (P1)
- [#446](https://github.com/Rajnish-J/Task-Tracker/issues/446) CHAT-LIMIT-05 · Backup model (P1)

**[Chat Spec 5 · Chat Interface](https://github.com/Rajnish-J/Task-Tracker/issues/405)**

- [#447](https://github.com/Rajnish-J/Task-Tracker/issues/447) CHAT-UI-01 · Actions in plain words (P0)
- [#448](https://github.com/Rajnish-J/Task-Tracker/issues/448) CHAT-UI-02 · Task cards in replies (P1)
- [#449](https://github.com/Rajnish-J/Task-Tracker/issues/449) CHAT-UI-03 · Complete formatting (P1)
- [#450](https://github.com/Rajnish-J/Task-Tracker/issues/450) CHAT-UI-04 · Phone and widget layout (P0)
- [#451](https://github.com/Rajnish-J/Task-Tracker/issues/451) CHAT-UI-05 · Keyboard, touch and screen readers (P1)
- [#452](https://github.com/Rajnish-J/Task-Tracker/issues/452) CHAT-UI-06 · Use the shared ScrollArea (P1)
- [#453](https://github.com/Rajnish-J/Task-Tracker/issues/453) CHAT-UI-07 · Copy and Retry on replies (P1)

Status is tracked in [ISSUES.md](../../ISSUES.md#chat-assistant).
