# Chat Assistant: plan and spec set

The plan for making the AI chat reliable, fast and easy to use. It covers the `/chat` page, the floating widget and the Android chat, which all use `/api/chat`.

It keeps the foundation (tools, ownership checks, encryption, saved chats, one API) and rebuilds four parts: who owns a reply, how tools are offered, database trips, and AI limits.

| File | Purpose |
|---|---|
| [wayfinder-map.md](wayfinder-map.md) | Destination, decisions so far, open decisions, what is not yet specified, out of scope |
| `spec 1` … `spec 9` | One spec per feature. Each is a GitHub issue, and its `CHAT-*` sections are the sub-issues |
| this README | Findings, decisions, build order and the issue list |

<!-- gh-links -->
> **Status:** draft; nothing is built yet. **Posted on 2026-12-24:** [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387), 9 decision tickets, 9 specs and 48 sub-issues. The issues name these files by path only, until the files are pushed.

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

Still open. Each has a recommended default, except the one that needs real numbers:

| Decision | Recommended default | Blocks |
|---|---|---|
| [AI provider plan and allowance](https://github.com/Rajnish-J/Task-Tracker/issues/391) | move to a higher plan if real users depend on chat, and decide the allowance from the numbers collected in CHAT-LIMIT-03 ([#444](https://github.com/Rajnish-J/Task-Tracker/issues/444)). | CHAT-LIMIT-04 ([#445](https://github.com/Rajnish-J/Task-Tracker/issues/445)) |
| [Backup model](https://github.com/Rajnish-J/Task-Tracker/issues/392) | GPT-OSS 20B. No new company receives user data. | CHAT-LIMIT-05 ([#446](https://github.com/Rajnish-J/Task-Tracker/issues/446)) |
| [Reply when the page closes](https://github.com/Rajnish-J/Task-Tracker/issues/393) | finish. Only the Stop button stops it. | CHAT-TURN-05 ([#419](https://github.com/Rajnish-J/Task-Tracker/issues/419)) |
| [Live site timing](https://github.com/Rajnish-J/Task-Tracker/issues/394) | none; this needs real numbers. | CHAT-SPEED-04 ([#441](https://github.com/Rajnish-J/Task-Tracker/issues/441)) |
| [One-trip queries with row-level security](https://github.com/Rajnish-J/Task-Tracker/issues/395) | Neon’s batch transactions for single queries; interactive transactions stay as they are. | CHAT-SPEED-04 ([#441](https://github.com/Rajnish-J/Task-Tracker/issues/441)) |
| [Look of action rows and task cards](https://github.com/Rajnish-J/Task-Tracker/issues/396) | one-line action rows with an Open link, and compact cards that reuse the board’s status and priority styles. | CHAT-UI-02 ([#448](https://github.com/Rajnish-J/Task-Tracker/issues/448)) |

## 3. Specs

| Spec | Goal | Branch | Depends on | Issue | Sub-issues |
|---|---|---|---|---|---|
| [1. Chat Test Foundation](spec%201%20-%20chat-test-foundation.md) | Browser and unit tests that run without spending AI quota, so a broken chat cannot be released again. | `feat/chat-tests` | – | [#397](https://github.com/Rajnish-J/Task-Tracker/issues/397) | 4 |
| [2. New Chat & Sending Messages](spec%202%20-%20new-chat-and-sending.md) | Every message that is sent gets an answer or a clear error, and typed text is never lost. | `fix/chat-sending` | Spec 1 | [#398](https://github.com/Rajnish-J/Task-Tracker/issues/398) | 5 |
| [3. Reliable Replies](spec%203%20-%20reliable-replies.md) | The server owns each reply. Whatever happens to the browser, a refresh shows exactly what was done. | `feat/chat-turns` | Spec 1, Spec 2 | [#399](https://github.com/Rajnish-J/Task-Tracker/issues/399) | 6 |
| [4. Shared Chat Client](spec%204%20-%20shared-chat-client.md) | One tested chat client for the page, the widget and Android, with replies that continue while you move around. | `feat/chat-client` | Spec 2, Spec 3 | [#400](https://github.com/Rajnish-J/Task-Tracker/issues/400) | 5 |
| [5. Assistant Tools](spec%205%20-%20assistant-tools.md) | The assistant always has the actions it needs, uses fewer tokens, and changes only what was asked. | `feat/chat-tools` | Spec 1 | [#401](https://github.com/Rajnish-J/Task-Tracker/issues/401) | 8 |
| [6. Safe Deletes](spec%206%20-%20safe-deletes.md) | Large deletes always wait for a button press, checked by the server. | `feat/chat-safe-deletes` | Spec 3, Spec 4, Spec 5 | [#402](https://github.com/Rajnish-J/Task-Tracker/issues/402) | 4 |
| [7. Speed](spec%207%20-%20chat-speed.md) | The first words of a simple answer appear in under 3 seconds on the live site, when not waiting for an AI limit. | `feat/chat-speed` | Spec 1 | [#403](https://github.com/Rajnish-J/Task-Tracker/issues/403) | 4 |
| [8. AI Limits & Models](spec%208%20-%20ai-limits-and-models.md) | When the AI is busy, users see it and their work is finished or clearly explained. | `feat/chat-limits` | Spec 3 | [#404](https://github.com/Rajnish-J/Task-Tracker/issues/404) | 5 |
| [9. Chat Interface](spec%209%20-%20chat-interface.md) | Replies are easy to read, results are easy to open, and everything works on a phone and by keyboard. | `feat/chat-interface` | Spec 4 | [#405](https://github.com/Rajnish-J/Task-Tracker/issues/405) | 7 |

## 4. Build order

1. **Stop losing messages:** Spec 1, Spec 2, then CHAT-TOOL-01 to CHAT-TOOL-03. Release Specs 1 and 2 with CHAT-TOOL-01 first, because chat is close to unusable without them.
2. **Reliable replies:** Spec 3, then Spec 4.
3. **The rest:** Specs 5 to 9, in the order their dependencies allow. Spec 7 needs only Spec 1, so it can run alongside the others.

### Branches

- `develop` is the base. Each spec has its own branch and PR into `develop`.
- One PR then takes `develop` to `main`. Nothing is committed to `main` directly.
- CI does not run on `develop` yet. CHAT-TEST-04 ([#409](https://github.com/Rajnish-J/Task-Tracker/issues/409)) adds it.

### Rules for every spec

- Only add to the chat API. Installed Android apps must keep working.
- Keep message text and titles encrypted, and never log them.
- Wrap every scroll region in `components/ui/scroll-area.tsx`.
- Tests use scripted AI replies.

## 5. GitHub issues

Labels: specs have `spec`, `feature` and `chat`. Sub-issues have `chat`, a priority, and `bug` or `enhancement`. The map and its tickets have only `wayfinder:` labels. Parents and blocking are native GitHub links.

**[Chat Spec 1 · Chat Test Foundation](https://github.com/Rajnish-J/Task-Tracker/issues/397)**

- [#406](https://github.com/Rajnish-J/Task-Tracker/issues/406) CHAT-TEST-01 · Scripted AI for tests (P0)
- [#407](https://github.com/Rajnish-J/Task-Tracker/issues/407) CHAT-TEST-02 · Browser tests for the main chat flows (P0)
- [#408](https://github.com/Rajnish-J/Task-Tracker/issues/408) CHAT-TEST-03 · Unit tests for history, tools and the stream (P0)
- [#409](https://github.com/Rajnish-J/Task-Tracker/issues/409) CHAT-TEST-04 · Run chat tests on every pull request (P0)

**[Chat Spec 2 · New Chat & Sending Messages](https://github.com/Rajnish-J/Task-Tracker/issues/398)**

- [#410](https://github.com/Rajnish-J/Task-Tracker/issues/410) CHAT-SEND-01 · The first message in a new chat gets its reply (P0)
- [#411](https://github.com/Rajnish-J/Task-Tracker/issues/411) CHAT-SEND-02 · Block sending while a chat is loading (P0)
- [#412](https://github.com/Rajnish-J/Task-Tracker/issues/412) CHAT-SEND-03 · Do not run unanswered messages later (P0)
- [#413](https://github.com/Rajnish-J/Task-Tracker/issues/413) CHAT-SEND-04 · Keep the typed text when sending fails (P1)
- [#414](https://github.com/Rajnish-J/Task-Tracker/issues/414) CHAT-SEND-05 · “Chat not found” page (P1)

**[Chat Spec 3 · Reliable Replies](https://github.com/Rajnish-J/Task-Tracker/issues/399)**

- [#415](https://github.com/Rajnish-J/Task-Tracker/issues/415) CHAT-TURN-01 · Turn table and message link (P0)
- [#416](https://github.com/Rajnish-J/Task-Tracker/issues/416) CHAT-TURN-02 · Save each step when it finishes (P0)
- [#417](https://github.com/Rajnish-J/Task-Tracker/issues/417) CHAT-TURN-03 · Save and show stopped and failed replies (P0)
- [#418](https://github.com/Rajnish-J/Task-Tracker/issues/418) CHAT-TURN-04 · Remember whether each action worked (P1)
- [#419](https://github.com/Rajnish-J/Task-Tracker/issues/419) CHAT-TURN-05 · Finish the reply when the page closes (P1)
- [#420](https://github.com/Rajnish-J/Task-Tracker/issues/420) CHAT-TURN-06 · The same message can never run twice (P1)

**[Chat Spec 4 · Shared Chat Client](https://github.com/Rajnish-J/Task-Tracker/issues/400)**

- [#421](https://github.com/Rajnish-J/Task-Tracker/issues/421) CHAT-CLIENT-01 · One stream reader and message updater (P0)
- [#422](https://github.com/Rajnish-J/Task-Tracker/issues/422) CHAT-CLIENT-02 · Show text and actions in the order they happened (P0)
- [#423](https://github.com/Rajnish-J/Task-Tracker/issues/423) CHAT-CLIENT-03 · One chat store for the page and the widget (P0)
- [#424](https://github.com/Rajnish-J/Task-Tracker/issues/424) CHAT-CLIENT-04 · Notice a dropped connection and offer Retry (P0)
- [#425](https://github.com/Rajnish-J/Task-Tracker/issues/425) CHAT-CLIENT-05 · Refresh boards after Stop and errors (P1)

**[Chat Spec 5 · Assistant Tools](https://github.com/Rajnish-J/Task-Tracker/issues/401)**

- [#426](https://github.com/Rajnish-J/Task-Tracker/issues/426) CHAT-TOOL-01 · Stop guessing tools from the last message (P0)
- [#427](https://github.com/Rajnish-J/Task-Tracker/issues/427) CHAT-TOOL-02 · Turning off all tools means no tools (P0)
- [#428](https://github.com/Rajnish-J/Task-Tracker/issues/428) CHAT-TOOL-03 · Refuse impossible dates (P1)
- [#429](https://github.com/Rajnish-J/Task-Tracker/issues/429) CHAT-TOOL-04 · Clear a field only when asked (P1)
- [#430](https://github.com/Rajnish-J/Task-Tracker/issues/430) CHAT-TOOL-05 · Find tasks across all boards (P0)
- [#431](https://github.com/Rajnish-J/Task-Tracker/issues/431) CHAT-TOOL-06 · Shorter descriptions and fewer tools (P1)
- [#432](https://github.com/Rajnish-J/Task-Tracker/issues/432) CHAT-TOOL-07 · Prompt order, today’s date and time zone (P1)
- [#433](https://github.com/Rajnish-J/Task-Tracker/issues/433) CHAT-TOOL-08 · Phrase set to measure the assistant (P1)

**[Chat Spec 6 · Safe Deletes](https://github.com/Rajnish-J/Task-Tracker/issues/402)**

- [#434](https://github.com/Rajnish-J/Task-Tracker/issues/434) CHAT-SAFE-01 · The server waits for approval before deleting (P0)
- [#435](https://github.com/Rajnish-J/Task-Tracker/issues/435) CHAT-SAFE-02 · Delete and Cancel card on the web (P0)
- [#436](https://github.com/Rajnish-J/Task-Tracker/issues/436) CHAT-SAFE-03 · Approvals on Android, and older apps (P1)
- [#437](https://github.com/Rajnish-J/Task-Tracker/issues/437) CHAT-SAFE-04 · Open approvals after a refresh (P1)

**[Chat Spec 7 · Speed](https://github.com/Rajnish-J/Task-Tracker/issues/403)**

- [#438](https://github.com/Rajnish-J/Task-Tracker/issues/438) CHAT-SPEED-01 · Record where the time goes (P0)
- [#439](https://github.com/Rajnish-J/Task-Tracker/issues/439) CHAT-SPEED-02 · Fewer and grouped queries per message (P1)
- [#440](https://github.com/Rajnish-J/Task-Tracker/issues/440) CHAT-SPEED-03 · Add checklist items in one go (P1)
- [#441](https://github.com/Rajnish-J/Task-Tracker/issues/441) CHAT-SPEED-04 · One database trip per query, app-wide (P1)

**[Chat Spec 8 · AI Limits & Models](https://github.com/Rajnish-J/Task-Tracker/issues/404)**

- [#442](https://github.com/Rajnish-J/Task-Tracker/issues/442) CHAT-LIMIT-01 · Remove the Compound model (P0)
- [#443](https://github.com/Rajnish-J/Task-Tracker/issues/443) CHAT-LIMIT-02 · Show when the AI is busy (P0)
- [#444](https://github.com/Rajnish-J/Task-Tracker/issues/444) CHAT-LIMIT-03 · Record tokens for each reply (P1)
- [#445](https://github.com/Rajnish-J/Task-Tracker/issues/445) CHAT-LIMIT-04 · Fair use per user (P1)
- [#446](https://github.com/Rajnish-J/Task-Tracker/issues/446) CHAT-LIMIT-05 · Backup model (P1)

**[Chat Spec 9 · Chat Interface](https://github.com/Rajnish-J/Task-Tracker/issues/405)**

- [#447](https://github.com/Rajnish-J/Task-Tracker/issues/447) CHAT-UI-01 · Actions in plain words (P0)
- [#448](https://github.com/Rajnish-J/Task-Tracker/issues/448) CHAT-UI-02 · Task cards in replies (P1)
- [#449](https://github.com/Rajnish-J/Task-Tracker/issues/449) CHAT-UI-03 · Complete formatting (P1)
- [#450](https://github.com/Rajnish-J/Task-Tracker/issues/450) CHAT-UI-04 · Phone and widget layout (P0)
- [#451](https://github.com/Rajnish-J/Task-Tracker/issues/451) CHAT-UI-05 · Keyboard, touch and screen readers (P1)
- [#452](https://github.com/Rajnish-J/Task-Tracker/issues/452) CHAT-UI-06 · Use the shared ScrollArea (P1)
- [#453](https://github.com/Rajnish-J/Task-Tracker/issues/453) CHAT-UI-07 · Copy and Retry on replies (P1)

Status is tracked in [ISSUES.md](../../ISSUES.md#chat-assistant).
