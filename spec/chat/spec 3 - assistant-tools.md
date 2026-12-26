---
spec: "Assistant Tools & Safe Deletes"
slug: assistant-tools
module: chat
status: built
branch: feat/chat-tools
order: 3
depends_on: ["sending-and-tests", "reliable-replies"]
---

# Spec: Assistant Tools & Safe Deletes

> **GitHub:** [Chat Spec 3 · Assistant Tools & Safe Deletes](https://github.com/Rajnish-J/Task-Tracker/issues/401) · map: [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · overview: [README](README.md)

**Goal:** The assistant always has the actions it needs, changes only what was asked, and waits for a button press before large deletes.

## 1. Context

- Auto mode picks tools from the words in the last message. It missed the needed tool for 17 of 24 everyday phrases, including “yes” and “make it urgent”.
- The 22 tool descriptions take about 14,300 characters, roughly 80% of the fixed prompt.
- Decided in [How tools are offered and deletes confirmed](https://github.com/Rajnish-J/Task-Tracker/issues/390).
- Asking before a delete is only an instruction to the AI. The server does not enforce it.

## 2. Main files

- `lib/ai/tools.ts`
- `lib/ai/tool-set.ts`
- `lib/ai/tool-catalog.ts`
- `lib/ai/tool-select.ts`
- `lib/ai/system-prompt.ts`
- `lib/ai/context.ts`
- `lib/db/mutations.ts`
- `app/api/chat/route.ts`
- `lib/ai/chat-types.ts`
- `components/chat/` (new card)
- `mobile/src/components/chat/message.tsx`

## 3. Sub-issues

### CHAT-TOOL-01 · Stop guessing tools from the last message

- **Issue:** [#426](https://github.com/Rajnish-J/Task-Tracker/issues/426)
- **Type:** Full stack
- **Priority:** P0
- **Blocked by:** CHAT-TEST-03 ([#408](https://github.com/Rajnish-J/Task-Tracker/issues/408))
- **Branch:** `feat/chat-tools` from `develop`
- **Test finding:** 3 (listed in `spec/chat/README.md`)

**Problem**

“Delete the Mobile App project”, then “yes”: the assistant says it has no tool to delete projects. 2 of 2 tries, on both models.

**Tasks**

- [x] Always send every tool the user has enabled. Ignore `autoSelect` on the server, including from installed Android apps.
- [x] Remove the Auto button and switch from the web and Android.
- [x] Remove `tool-select.ts` and the “Selected 12 of 22 tools” row.

**Acceptance criteria**

- [x] Delete, then “yes”, deletes the project.
- [x] All 24 test phrases have the needed tool available.

---

### CHAT-TOOL-02 · Turning off all tools means no tools

- **Issue:** [#427](https://github.com/Rajnish-J/Task-Tracker/issues/427)
- **Type:** Backend
- **Priority:** P0
- **Blocked by:** none
- **Branch:** `feat/chat-tools` from `develop`
- **Test finding:** 6 (listed in `spec/chat/README.md`)

**Problem**

With 0 of 22 tools enabled, the assistant can still create tasks, because an empty list means “no filter”.

**Tasks**

- [x] A missing list means all tools. An empty list means none.
- [x] With no tools, send the request without tools and tell the AI it can only talk.
- [x] Check the disabled list on the server for every call.

**Acceptance criteria**

- [x] With everything off, no action can run.
- [x] With one group off, only that group is refused.

---

### CHAT-TOOL-03 · Refuse impossible dates

- **Issue:** [#428](https://github.com/Rajnish-J/Task-Tracker/issues/428)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** none
- **Branch:** `feat/chat-tools` from `develop`
- **Test finding:** 15 (listed in `spec/chat/README.md`)

**Problem**

31 February 2027 is saved as 3 March. `parseOptionalDate` in `lib/db/mutations.ts` is also used by the normal forms.

**Tasks**

- [x] Accept only real calendar dates in `YYYY-MM-DD` form.
- [x] Return a message the assistant can explain.
- [x] Check every other place that uses the function.

**Acceptance criteria**

- [x] 31 February and 2027-13-01 are refused in chat, in the forms and in `/api/v1`.
- [x] 29 February 2028 is accepted.

---

### CHAT-TOOL-04 · Clear a field only when asked

- **Issue:** [#429](https://github.com/Rajnish-J/Task-Tracker/issues/429)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** none
- **Branch:** `feat/chat-tools` from `develop`
- **Test finding:** 16 (listed in `spec/chat/README.md`)

**Problem**

In an update, `null` erases the field. Models do send `null` for fields they are not changing, so notes, links or due dates could be lost. Seen with scripted replies, not in 5 real edits.

**Tasks**

- [x] Treat `null` as “no change” in every update tool.
- [x] Add a `clear` list for fields the user asked to remove.

**Acceptance criteria**

- [x] Changing the priority with `null` in every other field changes only the priority.
- [x] “Remove the due date” still works.

---

### CHAT-TOOL-05 · Find tasks across all boards

- **Issue:** [#430](https://github.com/Rajnish-J/Task-Tracker/issues/430)
- **Type:** Backend
- **Priority:** P0
- **Blocked by:** CHAT-TOOL-01 ([#426](https://github.com/Rajnish-J/Task-Tracker/issues/426))
- **Branch:** `feat/chat-tools` from `develop`

**Problem**

“What’s due this week?” lists the projects, then reads every board. It took 68 to 101 seconds. “Delete the Fix login task” checked one board and said the task did not exist.

**Tasks**

- [x] New `find_tasks` tool: text, due from and to, overdue, status, priority, project; up to 50 results with their board and column ids.
- [x] Titles are encrypted, so filter by date and status in the database, then match text after decrypting.

**Acceptance criteria**

- [x] “What’s due this week?” needs at most 2 AI calls.
- [x] A task name that exists on two boards returns both, and the assistant asks which one.

---

### CHAT-TOOL-06 · Shorter descriptions and fewer tools

- **Issue:** [#431](https://github.com/Rajnish-J/Task-Tracker/issues/431)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** CHAT-TOOL-01 ([#426](https://github.com/Rajnish-J/Task-Tracker/issues/426)), CHAT-TOOL-05 ([#430](https://github.com/Rajnish-J/Task-Tracker/issues/430)), CHAT-TOOL-08 ([#433](https://github.com/Rajnish-J/Task-Tracker/issues/433))
- **Branch:** `feat/chat-tools` from `develop`

**Problem**

Tool descriptions use most of each request, and the per-minute token limit allows about one action a minute.

**Tasks**

- [x] Merge similar tools, from 22 to about 14: one save tool for each of section, project and column; one tool to add checklist items; one to update them.
- [x] Shorten the descriptions and results.
- [x] Map old tool names to new ones for saved chats, saved preferences and installed Android apps.

**Acceptance criteria**

- [x] All tool definitions together are under 1,800 tokens.
- [x] The phrase set scores no lower than before.
- [x] Old chats still show their actions.

---

### CHAT-TOOL-07 · Prompt order, today’s date and time zone

- **Issue:** [#432](https://github.com/Rajnish-J/Task-Tracker/issues/432)
- **Type:** Backend
- **Priority:** P1
- **Blocked by:** none
- **Branch:** `feat/chat-tools` from `develop`

**Problem**

The workspace snapshot sits early in the prompt and changes often, which prevents the provider from reusing earlier work. The app also never sends today’s date.

**Tasks**

- [x] Keep instructions and tools first and unchanged. Put the snapshot and the date at the end.
- [x] Send the user’s local date and time zone.
- [x] Limit the snapshot size for users with many boards.

**Acceptance criteria**

- [x] The start of the prompt is identical for two messages from the same user, checked by a test.
- [x] “Due today” is right for a user in India at 1 AM.

---

### CHAT-TOOL-08 · Phrase set to measure the assistant

- **Issue:** [#433](https://github.com/Rajnish-J/Task-Tracker/issues/433)
- **Type:** Testing
- **Priority:** P1
- **Blocked by:** CHAT-TOOL-01 ([#426](https://github.com/Rajnish-J/Task-Tracker/issues/426))
- **Branch:** `feat/chat-tools` from `develop`

**Problem**

There is no way to tell whether a prompt, tool or model change makes the assistant better or worse.

**Tasks**

- [x] About 40 real phrases with the expected action, including follow-ups, “yes”, other languages, ambiguous names, off-topic requests and hidden instructions in a task title.
- [x] A command that runs them on a chosen model, respects the limits and prints a score.
- [x] Run by hand before a release, not in CI.

**Acceptance criteria**

- [x] At least 90% of the phrases choose the right action on the default model.

---

### CHAT-SAFE-01 · The server waits for approval before deleting

- **Issue:** [#434](https://github.com/Rajnish-J/Task-Tracker/issues/434)
- **Type:** Backend
- **Priority:** P0
- **Blocked by:** CHAT-TURN-03 ([#417](https://github.com/Rajnish-J/Task-Tracker/issues/417)), CHAT-TOOL-01 ([#426](https://github.com/Rajnish-J/Task-Tracker/issues/426))
- **Branch:** `feat/chat-tools` from `develop`
- **Test finding:** 3 (listed in `spec/chat/README.md`)

**Problem**

The AI decides by itself whether to ask first.

**Tasks**

- [x] Require approval for deleting a project, section or column, and for deleting more than one task in a reply.
- [x] Try the approval support already in the installed AI SDK first.
- [x] An approval belongs to one user, one chat and one exact action. It works once and expires after 10 minutes.
- [x] Check that the item still exists and has not changed owner before deleting.

**Acceptance criteria**

- [x] No delete runs without an approval, even if the AI tries.
- [x] Another user, or a second use of the same approval, is refused.

---

### CHAT-SAFE-02 · Delete and Cancel card on the web

- **Issue:** [#435](https://github.com/Rajnish-J/Task-Tracker/issues/435)
- **Type:** Frontend
- **Priority:** P0
- **Blocked by:** CHAT-SAFE-01 ([#434](https://github.com/Rajnish-J/Task-Tracker/issues/434)), CHAT-CLIENT-02 ([#422](https://github.com/Rajnish-J/Task-Tracker/issues/422))
- **Branch:** `feat/chat-tools` from `develop`
- **Test finding:** 3 (listed in `spec/chat/README.md`)

**Problem**

Typing “yes” is unclear about what will be lost.

**Tasks**

- [x] A card with the item’s name and what goes with it, for example “Mobile App: 3 columns, 12 tasks”.
- [x] Delete and Cancel buttons that work by keyboard and in the widget.
- [x] Typing “yes” or “no” answers the open card.

**Acceptance criteria**

- [x] The card shows the real counts.
- [x] After a choice, the card shows the result and its buttons are gone.

---

### CHAT-SAFE-03 · Approvals on Android, and older apps

- **Issue:** [#436](https://github.com/Rajnish-J/Task-Tracker/issues/436)
- **Type:** Mobile
- **Priority:** P1
- **Blocked by:** CHAT-SAFE-01 ([#434](https://github.com/Rajnish-J/Task-Tracker/issues/434)), CHAT-CLIENT-01 ([#421](https://github.com/Rajnish-J/Task-Tracker/issues/421))
- **Branch:** `feat/chat-tools` from `develop`

**Problem**

Installed apps do not know about approval cards.

**Tasks**

- [x] Add the card to the Android chat.
- [x] Clients say that they support approvals. For those that do not, the assistant asks in text and the server accepts a clear “yes” to that one question.

**Acceptance criteria**

- [x] An older app can still delete a project by answering “yes”.
- [x] A new app shows the card.

---

### CHAT-SAFE-04 · Open approvals after a refresh

- **Issue:** [#437](https://github.com/Rajnish-J/Task-Tracker/issues/437)
- **Type:** Full stack
- **Priority:** P1
- **Blocked by:** CHAT-SAFE-02 ([#435](https://github.com/Rajnish-J/Task-Tracker/issues/435))
- **Branch:** `feat/chat-tools` from `develop`

**Problem**

A refresh or a second tab must not lose or repeat a pending delete.

**Tasks**

- [x] Show a pending card again when the chat is opened.
- [x] Show expired and cancelled cards as such.

**Acceptance criteria**

- [x] Refresh, then Delete: works once.
- [x] A card answered in one tab cannot be used in another.

## 4. Definition of done

- [x] All 12 sub-issues merged into `develop`.
- [x] Lint, typecheck, build and tests pass, including the browser tests.
- [x] Checked signed in, at desktop and phone widths.
- [ ] Checked with an installed Android build.
