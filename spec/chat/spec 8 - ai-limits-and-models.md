---
spec: "AI Limits & Models"
slug: ai-limits-and-models
module: chat
status: draft
branch: feat/chat-limits
order: 8
depends_on: ["reliable-replies"]
---

# Spec: AI Limits & Models

> **GitHub:** [Chat Spec 8 · AI Limits & Models](https://github.com/Rajnish-J/Task-Tracker/issues/404) · map: [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · overview: [README](README.md)

**Goal:** When the AI is busy, users see it and their work is finished or clearly explained.

## 1. Context

- The AI provider limits tokens per minute and requests per day. Today the app retries silently: replies took 40 to 100 seconds showing only “Thinking…”, and some stopped halfway.

## 2. Main files

- `app/api/chat/route.ts`
- `lib/ai/client.ts`
- `lib/ai/model-catalog.ts`
- `components/chat/model-picker.tsx`

## 3. Sub-issues

### CHAT-LIMIT-01 · Remove the Compound model

- **Issue:** [#442](https://github.com/Rajnish-J/Task-Tracker/issues/442)
- **Type:** Backend
- **Priority:** P0
- **Blocked by:** none
- **Branch:** `feat/chat-limits` from `develop`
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
- **Branch:** `feat/chat-limits` from `develop`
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
- **Branch:** `feat/chat-limits` from `develop`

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
- **Branch:** `feat/chat-limits` from `develop`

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
- **Branch:** `feat/chat-limits` from `develop`

**Problem**

When the chosen model is limited or down, chat stops.

**Tasks**

- [ ] Switch to the backup for the rest of the reply, between steps only.
- [ ] Show which model answered.

**Acceptance criteria**

- [ ] With the main model limited, a message is still completed.
- [ ] No action runs twice because of the switch.

## 4. Definition of done

- [ ] All 5 sub-issues merged into `develop`.
- [ ] Lint, typecheck, build and tests pass, including the browser tests.
- [ ] Checked signed in, at desktop and phone widths.
