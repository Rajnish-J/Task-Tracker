---
spec: "Chat Interface"
slug: chat-interface
module: chat
status: draft
branch: feat/chat-interface
order: 5
depends_on: ["reliable-replies", "assistant-tools"]
---

# Spec: Chat Interface

> **GitHub:** [Chat Spec 5 · Chat Interface](https://github.com/Rajnish-J/Task-Tracker/issues/405) · map: [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · overview: [README](README.md)

**Goal:** Replies are easy to read, results are easy to open, and everything works on a phone and by keyboard.

## 1. Context

- Actions are shown as code, such as `create_task(columnId="po96…")`.
- Some formatting shows as raw symbols, and the Send button sits outside its box on phones and in the widget.

## 2. Main files

- `components/chat/`
- `lib/ai/markdown.ts`
- `lib/ai/tool-catalog.ts`
- `mobile/src/components/chat/`

## 3. Sub-issues

### CHAT-UI-01 · Actions in plain words

- **Issue:** [#447](https://github.com/Rajnish-J/Task-Tracker/issues/447)
- **Type:** Frontend
- **Priority:** P0
- **Blocked by:** CHAT-CLIENT-02 ([#422](https://github.com/Rajnish-J/Task-Tracker/issues/422))
- **Branch:** `feat/chat-interface` from `develop`
- **Test finding:** 17 (listed in `spec/chat/README.md`)

**Problem**

Normal users cannot read tool names and ids.

**Tasks**

- [ ] Show “Created task: Login screen” with an Open link to the board.
- [ ] Clear states for running, done and failed, not by colour alone.
- [ ] Keep the technical details behind a click.
- [ ] Use the same wording on Android.

**Acceptance criteria**

- [ ] No ids or tool names are visible by default.
- [ ] Open goes to the right board and task.

---

### CHAT-UI-02 · Task cards in replies

- **Issue:** [#448](https://github.com/Rajnish-J/Task-Tracker/issues/448)
- **Type:** Frontend
- **Priority:** P1
- **Blocked by:** CHAT-TOOL-05 ([#430](https://github.com/Rajnish-J/Task-Tracker/issues/430)), CHAT-UI-01 ([#447](https://github.com/Rajnish-J/Task-Tracker/issues/447)), [Look of action rows and task cards](https://github.com/Rajnish-J/Task-Tracker/issues/396)
- **Branch:** `feat/chat-interface` from `develop`

**Problem**

Task lists arrive as plain tables with no links.

**Tasks**

- [ ] Show found tasks as cards with status, priority and due date.
- [ ] Build them from the tool result, not from the AI’s text.

**Acceptance criteria**

- [ ] “What’s due this week?” shows cards that open the task.

---

### CHAT-UI-03 · Complete formatting

- **Issue:** [#449](https://github.com/Rajnish-J/Task-Tracker/issues/449)
- **Type:** Shared code
- **Priority:** P1
- **Blocked by:** none
- **Branch:** `feat/chat-interface` from `develop`
- **Test finding:** 17 (listed in `spec/chat/README.md`)

**Problem**

`*italic*`, `~~strike~~`, code blocks, dividers and `<br>` in tables show as raw symbols. Numbered lists with sub-points restart at 1.

**Tasks**

- [ ] Add them to `lib/ai/markdown.ts` and to both renderers.
- [ ] Never render raw HTML from the AI; only treat `<br>` as a line break.
- [ ] Unit tests, including half-finished text while streaming.

**Acceptance criteria**

- [ ] The sample from the test report looks right on the web and Android.

---

### CHAT-UI-04 · Phone and widget layout

- **Issue:** [#450](https://github.com/Rajnish-J/Task-Tracker/issues/450)
- **Type:** Frontend
- **Priority:** P0
- **Blocked by:** none
- **Branch:** `feat/chat-interface` from `develop`
- **Test finding:** 17 (listed in `spec/chat/README.md`)

**Problem**

The Send button sticks out of the message box on phones and in the widget. Long words and links run outside the bubble.

**Tasks**

- [ ] Let the model name shrink before the Send button moves.
- [ ] Break long words in messages.

**Acceptance criteria**

- [ ] Everything stays inside its box at 320, 360 and 390 px and in the widget.

---

### CHAT-UI-05 · Keyboard, touch and screen readers

- **Issue:** [#451](https://github.com/Rajnish-J/Task-Tracker/issues/451)
- **Type:** Frontend
- **Priority:** P1
- **Blocked by:** none
- **Branch:** `feat/chat-interface` from `develop`
- **Test finding:** 17 (listed in `spec/chat/README.md`)

**Problem**

Quick-start cards cannot be reached by keyboard. The delete button in the history drawer appears only on mouse hover.

**Tasks**

- [ ] Make the cards real buttons.
- [ ] Show the delete button on focus and on touch screens, and add Rename to the drawer.
- [ ] Announce new replies and errors to screen readers, without reading every word as it streams.

**Acceptance criteria**

- [ ] Every chat action can be done with the keyboard alone.

---

### CHAT-UI-06 · Use the shared ScrollArea

- **Issue:** [#452](https://github.com/Rajnish-J/Task-Tracker/issues/452)
- **Type:** Frontend
- **Priority:** P1
- **Blocked by:** none
- **Branch:** `feat/chat-interface` from `develop`
- **Test finding:** 17 (listed in `spec/chat/README.md`)

**Problem**

Four chat areas use native scrollbars: the messages, the history drawer, the tools dialog and the action details.

**Tasks**

- [ ] Move them to `components/ui/scroll-area.tsx`.
- [ ] Keep “Jump to latest” and following the reply while it streams.

**Acceptance criteria**

- [ ] No native scrollbar is visible in chat.
- [ ] Scrolling up during a reply still stops the following.

---

### CHAT-UI-07 · Copy and Retry on replies

- **Issue:** [#453](https://github.com/Rajnish-J/Task-Tracker/issues/453)
- **Type:** Frontend
- **Priority:** P1
- **Blocked by:** CHAT-CLIENT-04 ([#424](https://github.com/Rajnish-J/Task-Tracker/issues/424))
- **Branch:** `feat/chat-interface` from `develop`
- **Test finding:** 11 (listed in `spec/chat/README.md`)

**Problem**

A reply cannot be copied or asked for again.

**Tasks**

- [ ] Copy on every reply. Retry on failed and stopped replies.
- [ ] Say before a Retry when some actions were already done.

**Acceptance criteria**

- [ ] Copy keeps lists and tables readable.
- [ ] Retry does not repeat finished actions.

## 4. Definition of done

- [ ] All 7 sub-issues merged into `develop`.
- [ ] Lint, typecheck, build and tests pass, including the browser tests.
- [ ] Checked signed in, at desktop and phone widths.
