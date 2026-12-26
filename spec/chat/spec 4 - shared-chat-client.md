---
spec: "Shared Chat Client"
slug: shared-chat-client
module: chat
status: draft
branch: feat/chat-client
order: 4
depends_on: ["new-chat-and-sending", "reliable-replies"]
---

# Spec: Shared Chat Client

> **GitHub:** [Chat Spec 4 · Shared Chat Client](https://github.com/Rajnish-J/Task-Tracker/issues/400) · map: [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · overview: [README](README.md)

**Goal:** One tested chat client for the page, the widget and Android, with replies that continue while you move around.

## 1. Context

- The web and Android each have their own stream reader and message updater. Android’s are cleaner and tested.
- The page and the widget hold separate copies of the same chat.

## 2. Main files

- `lib/ai/client/` (new)
- `components/chat/chat-provider.tsx` (new)
- `components/chat/use-chat.ts`
- `components/chat/chat-widget.tsx`
- `components/app-shell.tsx`
- `mobile/src/lib/chat/`

## 3. Sub-issues

### CHAT-CLIENT-01 · One stream reader and message updater

- **Issue:** [#421](https://github.com/Rajnish-J/Task-Tracker/issues/421)
- **Type:** Shared code
- **Priority:** P0
- **Blocked by:** CHAT-TEST-03 ([#408](https://github.com/Rajnish-J/Task-Tracker/issues/408))
- **Branch:** `feat/chat-client` from `develop`

**Problem**

The same logic is written twice and can drift apart.

**Tasks**

- [ ] Move the Android versions of the reader and updater to `lib/ai/client/`, with their tests.
- [ ] Use them on the web and in the app.
- [ ] Keep them free of browser, Next.js and React Native imports.

**Acceptance criteria**

- [ ] The web and Android tests both pass on the shared code.
- [ ] `use-chat.ts` has no stream parsing of its own.

---

### CHAT-CLIENT-02 · Show text and actions in the order they happened

- **Issue:** [#422](https://github.com/Rajnish-J/Task-Tracker/issues/422)
- **Type:** Full stack
- **Priority:** P0
- **Blocked by:** CHAT-CLIENT-01 ([#421](https://github.com/Rajnish-J/Task-Tracker/issues/421))
- **Branch:** `feat/chat-client` from `develop`
- **Test finding:** 14 (listed in `spec/chat/README.md`)

**Problem**

All actions are shown first and all text after. Text from separate steps is joined without a space: “look at the board first.Now I will list sections.”

**Tasks**

- [ ] Add an ordered list of parts to the message format. Keep `text` and `toolCalls` for installed Android apps.
- [ ] Return the same order when a chat is reloaded.

**Acceptance criteria**

- [ ] A reply with text, action, text looks the same live and after a refresh.

---

### CHAT-CLIENT-03 · One chat store for the page and the widget

- **Issue:** [#423](https://github.com/Rajnish-J/Task-Tracker/issues/423)
- **Type:** Frontend
- **Priority:** P0
- **Blocked by:** CHAT-CLIENT-01 ([#421](https://github.com/Rajnish-J/Task-Tracker/issues/421)), CHAT-SEND-01 ([#410](https://github.com/Rajnish-J/Task-Tracker/issues/410))
- **Branch:** `feat/chat-client` from `develop`
- **Test finding:** 12 (listed in `spec/chat/README.md`)

**Problem**

Moving between the page and the widget, or to another chat, drops the reply in progress.

**Tasks**

- [ ] A provider in the app layout that holds chats by id and their running replies.
- [ ] The page and the widget both read from it.
- [ ] Clear it on sign-out.

**Acceptance criteria**

- [ ] Start a reply in the widget, open the full page: it continues there.
- [ ] Switch to another chat and back: the reply is still arriving or finished.

---

### CHAT-CLIENT-04 · Notice a dropped connection and offer Retry

- **Issue:** [#424](https://github.com/Rajnish-J/Task-Tracker/issues/424)
- **Type:** Frontend
- **Priority:** P0
- **Blocked by:** CHAT-CLIENT-01 ([#421](https://github.com/Rajnish-J/Task-Tracker/issues/421)), CHAT-TURN-06 ([#420](https://github.com/Rajnish-J/Task-Tracker/issues/420))
- **Branch:** `feat/chat-client` from `develop`
- **Test finding:** 10 (listed in `spec/chat/README.md`)

**Problem**

If the connection drops, half a sentence stays on screen with “Creating task…” forever and no error.

**Tasks**

- [ ] Treat a stream that ends without the `done` event as interrupted.
- [ ] Show “Connection lost” with Retry. Retry first loads what the server saved, then sends the same turn id.

**Acceptance criteria**

- [ ] Cutting the connection mid-reply shows the message, and no action stays on “running”.
- [ ] Retry never repeats an action that already worked.

---

### CHAT-CLIENT-05 · Refresh boards after Stop and errors

- **Issue:** [#425](https://github.com/Rajnish-J/Task-Tracker/issues/425)
- **Type:** Frontend
- **Priority:** P1
- **Blocked by:** CHAT-CLIENT-01 ([#421](https://github.com/Rajnish-J/Task-Tracker/issues/421))
- **Branch:** `feat/chat-client` from `develop`
- **Test finding:** 12 (listed in `spec/chat/README.md`)

**Problem**

Boards and sidebar counts refresh only when a reply finishes normally.

**Tasks**

- [ ] Refresh whenever at least one changing action succeeded, however the reply ended.
- [ ] Refresh once per reply, not once per action.

**Acceptance criteria**

- [ ] Create a task, press Stop: the sidebar count is right within 2 seconds.

## 4. Definition of done

- [ ] All 5 sub-issues merged into `develop`.
- [ ] Lint, typecheck, build and tests pass, including the browser tests.
- [ ] Checked signed in, at desktop and phone widths, and with an installed Android build.
