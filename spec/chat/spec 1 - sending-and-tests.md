---
spec: "Sending Messages & Tests"
slug: sending-and-tests
module: chat
status: draft
branch: feat/chat-sending
order: 1
depends_on: []
---

# Spec: Sending Messages & Tests

> **GitHub:** [Chat Spec 1 · Sending Messages & Tests](https://github.com/Rajnish-J/Task-Tracker/issues/397) · map: [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · overview: [README](README.md)

**Goal:** Every message that is sent gets an answer or a clear error, and tests keep it that way.

## 1. Context

- There are no tests for tool selection, tool execution, saving, reloading or the chat page. One browser test would have caught the lost first message.
- Testing with the real AI is slow and limited by the provider, so tests need scripted AI replies.
- The first message in every new chat gets no reply: 5 of 5 tries on the chat page. The floating widget is not affected.
- Lost messages stay in the history and are carried out later, which created duplicate tasks.

## 2. Main files

- `e2e/` (new)
- `lib/ai/__tests__/` (new)
- `.github/workflows/ci.yml`
- `vitest.config.ts`
- `package.json`
- `components/chat/chat-page.tsx`
- `components/chat/use-chat.ts`
- `components/chat/chat-composer.tsx`
- `app/api/chat/route.ts`
- `lib/ai/history.ts`

## 3. Sub-issues

### CHAT-TEST-01 · Scripted AI for tests

- **Issue:** [#406](https://github.com/Rajnish-J/Task-Tracker/issues/406)
- **Type:** Testing
- **Priority:** P0
- **Blocked by:** none
- **Branch:** `feat/chat-sending` from `develop`

**Problem**

Tests cannot depend on a live AI: replies vary and the quota is small.

**Tasks**

- [ ] A test-only fake of the provider that streams scripted steps: text, tool calls, delays and errors (429, 400, dropped connection).
- [ ] Switched on by an environment variable, and refused when `NODE_ENV=production` runs on the live site.
- [ ] A short README with one example script.

**Acceptance criteria**

- [ ] The app answers a scripted message with no network call to the provider.
- [ ] A script can create a task, then fail on the next step.

---

### CHAT-TEST-02 · Browser tests for the main chat flows

- **Issue:** [#407](https://github.com/Rajnish-J/Task-Tracker/issues/407)
- **Type:** Testing
- **Priority:** P0
- **Blocked by:** CHAT-TEST-01 ([#406](https://github.com/Rajnish-J/Task-Tracker/issues/406))
- **Branch:** `feat/chat-sending` from `develop`

**Problem**

The chat page has never been tested in a browser automatically.

**Tasks**

- [ ] Add Playwright with a signed-in test user on a separate test database, never the live one.
- [ ] Cover: first message in a new chat, follow-up, Stop, refresh, switching chats, the widget, delete and confirm, an AI error.
- [ ] Tests for bugs that are still open are marked as expected failures, and unmarked by the sub-issue that fixes them.

**Acceptance criteria**

- [ ] `npm run test:e2e` runs locally with one command.
- [ ] The new-chat test fails on version 0.22.1, which proves it catches the bug.

---

### CHAT-TEST-03 · Unit tests for history, tools and the stream

- **Issue:** [#408](https://github.com/Rajnish-J/Task-Tracker/issues/408)
- **Type:** Testing
- **Priority:** P0
- **Blocked by:** none
- **Branch:** `feat/chat-sending` from `develop`

**Problem**

`lib/ai` has no tests of its own.

**Tasks**

- [ ] `lib/ai/history.ts`: old and new message formats, trimming, failed actions.
- [ ] `lib/ai/tool-set.ts`: allowed tools, optional fields, failures.
- [ ] The conversation reload route: messages and actions come back in order.

**Acceptance criteria**

- [ ] The tests run in `npm test` with no database and no network.

---

### CHAT-TEST-04 · Run chat tests on every pull request

- **Issue:** [#409](https://github.com/Rajnish-J/Task-Tracker/issues/409)
- **Type:** CI
- **Priority:** P0
- **Blocked by:** CHAT-TEST-02 ([#407](https://github.com/Rajnish-J/Task-Tracker/issues/407)), CHAT-TEST-03 ([#408](https://github.com/Rajnish-J/Task-Tracker/issues/408))
- **Branch:** `feat/chat-sending` from `develop`

**Problem**

CI runs only for pull requests into the branches listed in `ci.yml`. `develop` is not one of them.

**Tasks**

- [ ] Add `develop` to the pull request branches in `.github/workflows/ci.yml`.
- [ ] Run the browser tests as a separate job, against a test database given by a repository secret.
- [ ] Skip that job with a clear notice when the secret is missing, for example on forks.

**Acceptance criteria**

- [ ] A pull request into `develop` runs lint, build, unit tests and browser tests.
- [ ] Screenshots of failed browser tests are attached to the run.

---

### CHAT-SEND-01 · The first message in a new chat gets its reply

- **Issue:** [#410](https://github.com/Rajnish-J/Task-Tracker/issues/410)
- **Type:** Frontend
- **Priority:** P0
- **Blocked by:** CHAT-TEST-02 ([#407](https://github.com/Rajnish-J/Task-Tracker/issues/407))
- **Branch:** `feat/chat-sending` from `develop`
- **Test finding:** 1 (listed in `spec/chat/README.md`)

**Problem**

When the server returns the new chat’s id, the address is still `/chat`, so the effect in `chat-page.tsx` calls `reset()` and cancels the request. No reply, no error, and the task is not created.

**Tasks**

- [ ] Do not reset while a new chat is being created.
- [ ] Make sure the change from `/chat` to `/chat/<id>` does not cancel the stream either. The two addresses are different pages, and `use-chat.ts` aborts when its page unmounts.
- [ ] Keep the Back button behaviour: Back leaves the chat instead of returning to an empty page.

**Acceptance criteria**

- [ ] The first message gets a full reply 20 times out of 20 in the browser test.
- [ ] The address becomes `/chat/<id>` with no flash of the start page or “Loading conversation…”.
- [ ] A refresh shows the message and the reply.

---

### CHAT-SEND-02 · Block sending while a chat is loading

- **Issue:** [#411](https://github.com/Rajnish-J/Task-Tracker/issues/411)
- **Type:** Frontend
- **Priority:** P0
- **Blocked by:** CHAT-TEST-02 ([#407](https://github.com/Rajnish-J/Task-Tracker/issues/407))
- **Branch:** `feat/chat-sending` from `develop`
- **Test finding:** 7 (listed in `spec/chat/README.md`)

**Problem**

A message sent during “Loading conversation…” goes into a different, new chat and is cancelled. 5 of 5 tries.

**Tasks**

- [ ] Disable Send and Enter until the saved chat has loaded. Typing stays possible.
- [ ] Use the chat id from the address, not only the loaded state.

**Acceptance criteria**

- [ ] Text typed while loading stays in the box and can be sent once the chat appears.
- [ ] No extra chat is created.

---

### CHAT-SEND-03 · Do not run unanswered messages later

- **Issue:** [#412](https://github.com/Rajnish-J/Task-Tracker/issues/412)
- **Type:** Backend
- **Priority:** P0
- **Blocked by:** CHAT-TEST-01 ([#406](https://github.com/Rajnish-J/Task-Tracker/issues/406))
- **Branch:** `feat/chat-sending` from `develop`
- **Test finding:** 2 (listed in `spec/chat/README.md`)

**Problem**

The message is saved before the reply. If the reply is cancelled, the next message sends both to the AI, and it carries out the old request too.

**Tasks**

- [ ] Leave user messages that never got an answer out of the history sent to the AI.
- [ ] Still show them in the chat, marked as not answered.
- [ ] CHAT-TURN-03 ([#417](https://github.com/Rajnish-J/Task-Tracker/issues/417)) replaces this rule with a saved status.

**Acceptance criteria**

- [ ] After a cancelled “create task A”, sending “create task B” creates only B.

---

### CHAT-SEND-04 · Keep the typed text when sending fails

- **Issue:** [#413](https://github.com/Rajnish-J/Task-Tracker/issues/413)
- **Type:** Frontend
- **Priority:** P1
- **Blocked by:** none
- **Branch:** `feat/chat-sending` from `develop`
- **Test finding:** 11 (listed in `spec/chat/README.md`)

**Problem**

The box is cleared before the send succeeds. After an error, or when a message is over 20,000 characters, the text is gone.

**Tasks**

- [ ] Clear the box only when the server accepts the message.
- [ ] Show a character count close to the limit.
- [ ] Match the Android composer, which already keeps the text.

**Acceptance criteria**

- [ ] After a server error, offline, or an over-long message, the full text is still in the box.

---

### CHAT-SEND-05 · “Chat not found” page

- **Issue:** [#414](https://github.com/Rajnish-J/Task-Tracker/issues/414)
- **Type:** Frontend
- **Priority:** P1
- **Blocked by:** none
- **Branch:** `feat/chat-sending` from `develop`
- **Test finding:** 17 (listed in `spec/chat/README.md`)

**Problem**

A wrong or deleted chat link opens a normal empty chat with a small error line.

**Tasks**

- [ ] Show “Chat not found” with buttons for New chat and All chats.
- [ ] Show a different message with Retry when loading failed for another reason.

**Acceptance criteria**

- [ ] `/chat/does-not-exist` shows the page and no composer.

## 4. Definition of done

- [ ] All 9 sub-issues merged into `develop`.
- [ ] Lint, typecheck, build and tests pass.
- [ ] Checked signed in, at desktop and phone widths.
