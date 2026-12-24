---
spec: "Speed & AI Limits"
slug: speed-and-limits
module: chat
status: draft
branch: feat/chat-speed
order: 4
depends_on: ["sending-and-tests", "reliable-replies"]
---

# Spec: Speed & AI Limits

> **GitHub:** [Chat Spec 4 · Speed & AI Limits](https://github.com/Rajnish-J/Task-Tracker/issues/403) · map: [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · overview: [README](README.md)

**Goal:** Simple answers start in under 3 seconds on the live site. When the AI is busy, users see why and for how long.

## 1. Context

- A plain “hi” with an instant scripted reply took about 10 seconds from a developer computer. One database trip took 262 ms, and each normal query needs three.
- The live site may be much faster if it runs near the database, so measure first.
- The AI provider limits tokens per minute and requests per day. Today the app retries silently: replies took 40 to 100 seconds showing only “Thinking…”, and some stopped halfway.

## 2. Main files

- `app/api/chat/route.ts`
- `lib/db/index.ts`
- `lib/ai/context.ts`
- `lib/ai/tools.ts`
- `lib/db/mutations.ts`
- `lib/ai/client.ts`
- `lib/ai/model-catalog.ts`
- `components/chat/model-picker.tsx`

## 3. Sub-issues

### CHAT-SPEED-01 · Record where the time goes

- **Issue:** [#438](https://github.com/Rajnish-J/Task-Tracker/issues/438)
- **Type:** Backend
- **Priority:** P0
- **Blocked by:** none
- **Branch:** `feat/chat-speed` from `develop`
- **Test finding:** 5 (listed in `spec/chat/README.md`)

**Problem**

The delay has only been measured locally.

**Tasks**

- [ ] Record the time to sign-in check, first event, first word, each action and the end, plus the number of queries.
- [ ] No message text or titles in the logs.
- [ ] Collect a day of live numbers for [Live site timing](https://github.com/Rajnish-J/Task-Tracker/issues/394).

**Acceptance criteria**

- [ ] One log line per reply explains its total time to within 10%.

---

### CHAT-SPEED-02 · Fewer and grouped queries per message

- **Issue:** [#439](https://github.com/Rajnish-J/Task-Tracker/issues/439)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** CHAT-SPEED-01 ([#438](https://github.com/Rajnish-J/Task-Tracker/issues/438)), CHAT-TURN-02 ([#416](https://github.com/Rajnish-J/Task-Tracker/issues/416))
- **Branch:** `feat/chat-speed` from `develop`
- **Test finding:** 5 (listed in `spec/chat/README.md`)

**Problem**

The route runs its queries one after another and looks up the last message number before every save.

**Tasks**

- [ ] Load the chat, history and snapshot together, in one transaction where possible.
- [ ] Save a step’s messages in one insert.
- [ ] Never keep a transaction open while waiting for the AI.

**Acceptance criteria**

- [ ] Database trips for a simple message fall by at least half, measured with CHAT-SPEED-01 ([#438](https://github.com/Rajnish-J/Task-Tracker/issues/438)).

---

### CHAT-SPEED-03 · Add checklist items in one go

- **Issue:** [#440](https://github.com/Rajnish-J/Task-Tracker/issues/440)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** none
- **Branch:** `feat/chat-speed` from `develop`
- **Test finding:** 5 (listed in `spec/chat/README.md`)

**Problem**

Items are created one at a time: 2 items took 9 seconds. A full list of 25 could approach the 120-second limit.

**Tasks**

- [ ] Check ownership once, then insert all valid items together.
- [ ] Still report exactly which items failed.
- [ ] Keep the order and the “all done moves the task” rule.

**Acceptance criteria**

- [ ] 25 items take about as long as one.
- [ ] One invalid title fails alone, and the others are created.

---

### CHAT-SPEED-04 · One database trip per query, app-wide

- **Issue:** [#441](https://github.com/Rajnish-J/Task-Tracker/issues/441)
- **Type:** Database
- **Priority:** P1
- **Blocked by:** CHAT-SPEED-01 ([#438](https://github.com/Rajnish-J/Task-Tracker/issues/438)), [One-trip queries with row-level security](https://github.com/Rajnish-J/Task-Tracker/issues/395), [Live site timing](https://github.com/Rajnish-J/Task-Tracker/issues/394)
- **Branch:** `feat/db-one-trip` from `develop`
- **Test finding:** 5 (listed in `spec/chat/README.md`)

**Problem**

The row-level security wrapper in `lib/db/index.ts` sends begin, query and commit separately. This slows every page.

**Tasks**

- [ ] Follow the result of [One-trip queries with row-level security](https://github.com/Rajnish-J/Task-Tracker/issues/395).
- [ ] Build it on its own branch, `feat/db-one-trip`, with a switch to return to today’s behaviour.
- [ ] Run every RLS and integration test, and add a two-user test with parallel requests.

**Acceptance criteria**

- [ ] A single query takes one trip.
- [ ] No request can read rows as another user, including after an error.
- [ ] Interactive transactions behave as before.

---

### CHAT-LIMIT-01 · Remove the Compound model

- **Issue:** [#442](https://github.com/Rajnish-J/Task-Tracker/issues/442)
- **Type:** Backend
- **Priority:** P0
- **Blocked by:** none
- **Branch:** `feat/chat-speed` from `develop`
- **Test finding:** 13 (listed in `spec/chat/README.md`)

**Problem**

Compound always fails with error 404, and it cannot use board actions anyway.

**Tasks**

- [ ] Remove it from the model list.
- [ ] Users who saved it get the default model.

**Acceptance criteria**

- [ ] Every model in the list answers.
- [ ] A saved Compound choice falls back without an error.

---

### CHAT-LIMIT-02 · Show when the AI is busy

- **Issue:** [#443](https://github.com/Rajnish-J/Task-Tracker/issues/443)
- **Type:** Full stack
- **Priority:** P0
- **Blocked by:** CHAT-TURN-03 ([#417](https://github.com/Rajnish-J/Task-Tracker/issues/417))
- **Branch:** `feat/chat-speed` from `develop`
- **Test finding:** 4 (listed in `spec/chat/README.md`)

**Problem**

A wait for the limit looks frozen.

**Tasks**

- [ ] Read the provider’s wait time. Handle the retry in the app, so it can be shown.
- [ ] Send a new `waiting` event with the seconds left. Older apps ignore it.
- [ ] Stop works while waiting. Give up after a set time and say what was and was not done.

**Acceptance criteria**

- [ ] A limited reply shows “The AI is busy, continuing in 20 s”.
- [ ] If it gives up after creating one of two items, the message says so.

---

### CHAT-LIMIT-03 · Record tokens for each reply

- **Issue:** [#444](https://github.com/Rajnish-J/Task-Tracker/issues/444)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** CHAT-TURN-01 ([#415](https://github.com/Rajnish-J/Task-Tracker/issues/415))
- **Branch:** `feat/chat-speed` from `develop`

**Problem**

There are no numbers to choose a plan or to check savings.

**Tasks**

- [ ] Save input, cached and output tokens and the model on the turn.
- [ ] A script that prints daily totals without message content.

**Acceptance criteria**

- [ ] The totals match the provider’s dashboard to within 5%.

---

### CHAT-LIMIT-04 · Fair use per user

- **Issue:** [#445](https://github.com/Rajnish-J/Task-Tracker/issues/445)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** CHAT-LIMIT-03 ([#444](https://github.com/Rajnish-J/Task-Tracker/issues/444)), [AI provider plan and allowance](https://github.com/Rajnish-J/Task-Tracker/issues/391)
- **Branch:** `feat/chat-speed` from `develop`

**Problem**

People cannot see how much AI use they have left.

**Tasks**

- [ ] A daily allowance per user, counted in the database.
- [ ] Show what is left when it runs low, and when it resets.

**Acceptance criteria**

- [ ] Reaching the allowance shows a clear message and does not affect other users.

---

### CHAT-LIMIT-05 · Backup model

- **Issue:** [#446](https://github.com/Rajnish-J/Task-Tracker/issues/446)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** CHAT-LIMIT-02 ([#443](https://github.com/Rajnish-J/Task-Tracker/issues/443)), [Backup model](https://github.com/Rajnish-J/Task-Tracker/issues/392)
- **Branch:** `feat/chat-speed` from `develop`

**Problem**

When the chosen model is limited or down, chat stops.

**Tasks**

- [ ] Switch to the backup for the rest of the reply, between steps only.
- [ ] Show which model answered.

**Acceptance criteria**

- [ ] With the main model limited, a message is still completed.
- [ ] No action runs twice because of the switch.

## 4. Definition of done

- [ ] All 9 sub-issues merged into `develop`.
- [ ] Lint, typecheck, build and tests pass, including the browser tests.
- [ ] Checked signed in, at desktop and phone widths.
