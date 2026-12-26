---
spec: "Safe Deletes"
slug: safe-deletes
module: chat
status: draft
branch: feat/chat-safe-deletes
order: 6
depends_on: ["reliable-replies", "shared-chat-client", "assistant-tools"]
---

# Spec: Safe Deletes

> **GitHub:** [Chat Spec 6 · Safe Deletes](https://github.com/Rajnish-J/Task-Tracker/issues/402) · map: [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · overview: [README](README.md)

**Goal:** Large deletes always wait for a button press, checked by the server.

## 1. Context

- Asking before a delete is only an instruction to the AI. The server does not enforce it.
- Decided in [How tools are offered and deletes confirmed](https://github.com/Rajnish-J/Task-Tracker/issues/390).

## 2. Main files

- `lib/ai/tools.ts`
- `app/api/chat/route.ts`
- `lib/ai/chat-types.ts`
- `components/chat/` (new card)
- `mobile/src/components/chat/message.tsx`

## 3. Sub-issues

### CHAT-SAFE-01 · The server waits for approval before deleting

- **Issue:** [#434](https://github.com/Rajnish-J/Task-Tracker/issues/434)
- **Type:** Backend
- **Priority:** P0
- **Blocked by:** CHAT-TURN-03 ([#417](https://github.com/Rajnish-J/Task-Tracker/issues/417)), CHAT-TOOL-01 ([#426](https://github.com/Rajnish-J/Task-Tracker/issues/426))
- **Branch:** `feat/chat-safe-deletes` from `develop`
- **Test finding:** 3 (listed in `spec/chat/README.md`)

**Problem**

The AI decides by itself whether to ask first.

**Tasks**

- [ ] Require approval for deleting a project, section or column, and for deleting more than one task in a reply.
- [ ] Try the approval support already in the installed AI SDK first.
- [ ] An approval belongs to one user, one chat and one exact action. It works once and expires after 10 minutes.
- [ ] Check that the item still exists and has not changed owner before deleting.

**Acceptance criteria**

- [ ] No delete runs without an approval, even if the AI tries.
- [ ] Another user, or a second use of the same approval, is refused.

---

### CHAT-SAFE-02 · Delete and Cancel card on the web

- **Issue:** [#435](https://github.com/Rajnish-J/Task-Tracker/issues/435)
- **Type:** Frontend
- **Priority:** P0
- **Blocked by:** CHAT-SAFE-01 ([#434](https://github.com/Rajnish-J/Task-Tracker/issues/434)), CHAT-CLIENT-02 ([#422](https://github.com/Rajnish-J/Task-Tracker/issues/422))
- **Branch:** `feat/chat-safe-deletes` from `develop`
- **Test finding:** 3 (listed in `spec/chat/README.md`)

**Problem**

Typing “yes” is unclear about what will be lost.

**Tasks**

- [ ] A card with the item’s name and what goes with it, for example “Mobile App: 3 columns, 12 tasks”.
- [ ] Delete and Cancel buttons that work by keyboard and in the widget.
- [ ] Typing “yes” or “no” answers the open card.

**Acceptance criteria**

- [ ] The card shows the real counts.
- [ ] After a choice, the card shows the result and its buttons are gone.

---

### CHAT-SAFE-03 · Approvals on Android, and older apps

- **Issue:** [#436](https://github.com/Rajnish-J/Task-Tracker/issues/436)
- **Type:** Mobile
- **Priority:** P1
- **Blocked by:** CHAT-SAFE-01 ([#434](https://github.com/Rajnish-J/Task-Tracker/issues/434)), CHAT-CLIENT-01 ([#421](https://github.com/Rajnish-J/Task-Tracker/issues/421))
- **Branch:** `feat/chat-safe-deletes` from `develop`

**Problem**

Installed apps do not know about approval cards.

**Tasks**

- [ ] Add the card to the Android chat.
- [ ] Clients say that they support approvals. For those that do not, the assistant asks in text and the server accepts a clear “yes” to that one question.

**Acceptance criteria**

- [ ] An older app can still delete a project by answering “yes”.
- [ ] A new app shows the card.

---

### CHAT-SAFE-04 · Open approvals after a refresh

- **Issue:** [#437](https://github.com/Rajnish-J/Task-Tracker/issues/437)
- **Type:** Full stack
- **Priority:** P1
- **Blocked by:** CHAT-SAFE-02 ([#435](https://github.com/Rajnish-J/Task-Tracker/issues/435))
- **Branch:** `feat/chat-safe-deletes` from `develop`

**Problem**

A refresh or a second tab must not lose or repeat a pending delete.

**Tasks**

- [ ] Show a pending card again when the chat is opened.
- [ ] Show expired and cancelled cards as such.

**Acceptance criteria**

- [ ] Refresh, then Delete: works once.
- [ ] A card answered in one tab cannot be used in another.

## 4. Definition of done

- [ ] All 4 sub-issues merged into `develop`.
- [ ] Lint, typecheck, build and tests pass, including the browser tests.
- [ ] Checked signed in, at desktop and phone widths, and with an installed Android build.
