---
spec: "New Chat & Sending Messages"
slug: new-chat-and-sending
module: chat
status: draft
branch: fix/chat-sending
order: 2
depends_on: ["chat-test-foundation"]
---

# Spec: New Chat & Sending Messages

> **GitHub:** [Chat Spec 2 · New Chat & Sending Messages](https://github.com/Rajnish-J/Task-Tracker/issues/398) · map: [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · overview: [README](README.md)

**Goal:** Every message that is sent gets an answer or a clear error, and typed text is never lost.

## 1. Context

- The first message in every new chat gets no reply: 5 of 5 tries on the chat page. The floating widget is not affected.
- Lost messages stay in the history and are carried out later, which created duplicate tasks.

## 2. Main files

- `components/chat/chat-page.tsx`
- `components/chat/use-chat.ts`
- `components/chat/chat-composer.tsx`
- `app/api/chat/route.ts`
- `lib/ai/history.ts`

## 3. Sub-issues

### CHAT-SEND-01 · The first message in a new chat gets its reply

- **Issue:** [#410](https://github.com/Rajnish-J/Task-Tracker/issues/410)
- **Type:** Frontend
- **Priority:** P0
- **Blocked by:** CHAT-TEST-02 ([#407](https://github.com/Rajnish-J/Task-Tracker/issues/407))
- **Branch:** `fix/chat-sending` from `develop`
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
- **Branch:** `fix/chat-sending` from `develop`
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
- **Branch:** `fix/chat-sending` from `develop`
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
- **Branch:** `fix/chat-sending` from `develop`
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
- **Branch:** `fix/chat-sending` from `develop`
- **Test finding:** 17 (listed in `spec/chat/README.md`)

**Problem**

A wrong or deleted chat link opens a normal empty chat with a small error line.

**Tasks**

- [ ] Show “Chat not found” with buttons for New chat and All chats.
- [ ] Show a different message with Retry when loading failed for another reason.

**Acceptance criteria**

- [ ] `/chat/does-not-exist` shows the page and no composer.

## 4. Definition of done

- [ ] All 5 sub-issues merged into `develop`.
- [ ] Lint, typecheck, build and tests pass, including the browser tests.
- [ ] Checked signed in, at desktop and phone widths.
