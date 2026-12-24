---
spec: "Chat Test Foundation"
slug: chat-test-foundation
module: chat
status: draft
branch: feat/chat-tests
order: 1
depends_on: []
---

# Spec: Chat Test Foundation

> **GitHub:** [Chat Spec 1 · Chat Test Foundation](https://github.com/Rajnish-J/Task-Tracker/issues/397) · map: [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · overview: [README](README.md)

**Goal:** Browser and unit tests that run without spending AI quota, so a broken chat cannot be released again.

## 1. Context

- There are no tests for tool selection, tool execution, saving, reloading or the chat page. One browser test would have caught the lost first message.
- Testing with the real AI is slow and limited by the provider, so tests need scripted AI replies.

## 2. Main files

- `e2e/` (new)
- `lib/ai/__tests__/` (new)
- `.github/workflows/ci.yml`
- `vitest.config.ts`
- `package.json`

## 3. Sub-issues

### CHAT-TEST-01 · Scripted AI for tests

- **Issue:** [#406](https://github.com/Rajnish-J/Task-Tracker/issues/406)
- **Type:** Testing
- **Priority:** P0
- **Blocked by:** none
- **Branch:** `feat/chat-tests` from `develop`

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
- **Branch:** `feat/chat-tests` from `develop`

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
- **Branch:** `feat/chat-tests` from `develop`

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
- **Branch:** `feat/chat-tests` from `develop`

**Problem**

CI runs only for pull requests into the branches listed in `ci.yml`. `develop` is not one of them.

**Tasks**

- [ ] Add `develop` to the pull request branches in `.github/workflows/ci.yml`.
- [ ] Run the browser tests as a separate job, against a test database given by a repository secret.
- [ ] Skip that job with a clear notice when the secret is missing, for example on forks.

**Acceptance criteria**

- [ ] A pull request into `develop` runs lint, build, unit tests and browser tests.
- [ ] Screenshots of failed browser tests are attached to the run.

## 4. Definition of done

- [ ] All 4 sub-issues merged into `develop`.
- [ ] Lint, typecheck, build and tests pass.
- [ ] Checked signed in, at desktop and phone widths.
