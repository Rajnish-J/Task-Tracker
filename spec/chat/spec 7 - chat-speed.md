---
spec: "Speed"
slug: chat-speed
module: chat
status: draft
branch: feat/chat-speed
order: 7
depends_on: ["chat-test-foundation"]
---

# Spec: Speed

> **GitHub:** [Chat Spec 7 · Speed](https://github.com/Rajnish-J/Task-Tracker/issues/403) · map: [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · overview: [README](README.md)

**Goal:** The first words of a simple answer appear in under 3 seconds on the live site, when not waiting for an AI limit.

## 1. Context

- A plain “hi” with an instant scripted reply took about 10 seconds from a developer computer. One database trip took 262 ms, and each normal query needs three.
- The live site may be much faster if it runs near the database, so measure first.

## 2. Main files

- `app/api/chat/route.ts`
- `lib/db/index.ts`
- `lib/ai/context.ts`
- `lib/ai/tools.ts`
- `lib/db/mutations.ts`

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

## 4. Definition of done

- [ ] All 4 sub-issues merged into `develop`.
- [ ] Lint, typecheck, build and tests pass, including the browser tests.
- [ ] Checked signed in, at desktop and phone widths.
