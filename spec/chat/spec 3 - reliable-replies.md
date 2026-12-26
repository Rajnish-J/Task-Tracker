---
spec: "Reliable Replies"
slug: reliable-replies
module: chat
status: draft
branch: feat/chat-turns
order: 3
depends_on: ["chat-test-foundation", "new-chat-and-sending"]
---

# Spec: Reliable Replies

> **GitHub:** [Chat Spec 3 · Reliable Replies](https://github.com/Rajnish-J/Task-Tracker/issues/399) · map: [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · overview: [README](README.md)

**Goal:** The server owns each reply. Whatever happens to the browser, a refresh shows exactly what was done.

## 1. Context

- Replies are saved only when everything succeeds. After an error the actions are done but the reply and the action rows are gone.
- Nothing records whether a reply is running, finished, stopped or failed.
- Decided in [Who owns a reply](https://github.com/Rajnish-J/Task-Tracker/issues/389).

## 2. Main files

- `drizzle/` (new migration)
- `lib/db/schema.ts`
- `lib/security/protected-columns.ts`
- `app/api/chat/route.ts`
- `app/api/chat/conversations/[conversationId]/route.ts`
- `lib/ai/history.ts`

## 3. Sub-issues

### CHAT-TURN-01 · Turn table and message link

- **Issue:** [#415](https://github.com/Rajnish-J/Task-Tracker/issues/415)
- **Type:** Database
- **Priority:** P0
- **Blocked by:** none
- **Branch:** `feat/chat-turns` from `develop`

**Problem**

There is nowhere to save the state of a reply.

**Tasks**

- [ ] New table `ChatTurn`: conversation, status (`running`, `done`, `stopped`, `failed`), model, error code, token counts, start and end time.
- [ ] Nullable `ChatMessage.turnId`. Old messages stay without one.
- [ ] Row-level security policies like the other chat tables. Store no message text in the table; error codes only.
- [ ] Migration, apply script and rollback, following `drizzle/0017_row_level_security.sql`.

**Acceptance criteria**

- [ ] Old chats open unchanged.
- [ ] A user cannot read or change another user’s turns, checked by the RLS script.

---

### CHAT-TURN-02 · Save each step when it finishes

- **Issue:** [#416](https://github.com/Rajnish-J/Task-Tracker/issues/416)
- **Type:** Backend
- **Priority:** P0
- **Blocked by:** CHAT-TURN-01 ([#415](https://github.com/Rajnish-J/Task-Tracker/issues/415))
- **Branch:** `feat/chat-turns` from `develop`
- **Test finding:** 8 (listed in `spec/chat/README.md`)

**Problem**

Steps are saved after the whole reply succeeds, so an AI error loses the record of finished work.

**Tasks**

- [ ] Save messages when each step ends, using the AI SDK’s step callback.
- [ ] Save partial text when a reply is stopped or fails.
- [ ] Keep the encryption of message content and text.

**Acceptance criteria**

- [ ] A task created before an AI error is still shown in the chat after a refresh.
- [ ] The text visible at Stop is still there after a refresh.

---

### CHAT-TURN-03 · Save and show stopped and failed replies

- **Issue:** [#417](https://github.com/Rajnish-J/Task-Tracker/issues/417)
- **Type:** Full stack
- **Priority:** P0
- **Blocked by:** CHAT-TURN-01 ([#415](https://github.com/Rajnish-J/Task-Tracker/issues/415)), CHAT-TURN-02 ([#416](https://github.com/Rajnish-J/Task-Tracker/issues/416))
- **Branch:** `feat/chat-turns` from `develop`
- **Test finding:** 2 (listed in `spec/chat/README.md`)

**Problem**

An error disappears on refresh, and the AI is not told that an earlier request was cancelled.

**Tasks**

- [ ] Set the status of every turn, including turns left `running` by a crash.
- [ ] Tell the AI in the history that a stopped or failed request must not be continued unless the user asks.
- [ ] Return the status and error when a chat is opened.

**Acceptance criteria**

- [ ] After a refresh, a failed reply still shows its error.
- [ ] A stopped request is not carried out by the next message.

---

### CHAT-TURN-04 · Remember whether each action worked

- **Issue:** [#418](https://github.com/Rajnish-J/Task-Tracker/issues/418)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** none
- **Branch:** `feat/chat-turns` from `develop`
- **Test finding:** 9 (listed in `spec/chat/README.md`)

**Problem**

A failed action is red while live, but looks successful after a refresh, because failures are saved as ordinary text.

**Tasks**

- [ ] Save a success flag with each action result, and use it on reload.
- [ ] Never send the flag to the AI provider. Results without a flag keep today’s display.

**Acceptance criteria**

- [ ] A failed action is still red after a refresh.

---

### CHAT-TURN-05 · Finish the reply when the page closes

- **Issue:** [#419](https://github.com/Rajnish-J/Task-Tracker/issues/419)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** CHAT-TURN-02 ([#416](https://github.com/Rajnish-J/Task-Tracker/issues/416)), CHAT-TURN-03 ([#417](https://github.com/Rajnish-J/Task-Tracker/issues/417)), [Reply when the page closes](https://github.com/Rajnish-J/Task-Tracker/issues/393)
- **Branch:** `feat/chat-turns` from `develop`
- **Test finding:** 12 (listed in `spec/chat/README.md`)

**Problem**

Leaving the page cancels the reply, and the server cannot tell leaving from pressing Stop.

**Tasks**

- [ ] Continue the reply on the server when a client that sends a turn id disconnects.
- [ ] Add a Stop request, checked between steps and while streaming.
- [ ] Clients that send no turn id (installed Android apps) keep today’s behaviour: disconnecting stops the reply.
- [ ] Opening a chat with a running turn shows its progress.

**Acceptance criteria**

- [ ] Closing the tab mid-reply and opening the chat later shows the finished reply.
- [ ] Stop ends the reply, and no further action starts.
- [ ] An older Android build can still stop a reply.

---

### CHAT-TURN-06 · The same message can never run twice

- **Issue:** [#420](https://github.com/Rajnish-J/Task-Tracker/issues/420)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** CHAT-TURN-01 ([#415](https://github.com/Rajnish-J/Task-Tracker/issues/415))
- **Branch:** `feat/chat-turns` from `develop`

**Problem**

A repeated request, such as a double tap or a network retry, would run the actions twice. Two tabs sending at once can also clash on the message number.

**Tasks**

- [ ] The client creates the turn id. The server accepts each id once and returns the existing turn on a repeat.
- [ ] Number messages safely when two arrive together.
- [ ] One running reply per chat; a second one gets a clear message.

**Acceptance criteria**

- [ ] Sending the same request twice creates one task.
- [ ] Two tabs sending at once both get a valid result or a clear message.

## 4. Definition of done

- [ ] All 6 sub-issues merged into `develop`.
- [ ] Lint, typecheck, build and tests pass, including the browser tests.
- [ ] Checked signed in, at desktop and phone widths, and with an installed Android build.
