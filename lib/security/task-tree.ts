// Tasks and chat (AND-SEC-06). Task, story-task and conversation text is
// stored encrypted beside the plaintext column, under the key of the space
// that owns it: the team's key in a team space, the user's key otherwise.
// Reads happen after the space and permission checks, so a caller only ever
// decrypts rows its own space already returned.
import { fieldCipher, type FieldCipher } from "./cipher";
import { ownerCipher, type Owner } from "./crypto";

export const TASK = "Task";
export const STORY = "StoryTask";
export const CONVERSATION = "Conversation";
export const MESSAGE = "ChatMessage";

/** The key owner for a space: its team, or the user in a personal space. */
export function spaceOwner(space: { uid: string; teamId: string | null }): Owner {
  return space.teamId ? { type: "team", id: space.teamId } : { type: "user", id: space.uid };
}

export async function spaceCipher(space: { uid: string; teamId: string | null }): Promise<FieldCipher> {
  return fieldCipher(await ownerCipher(spaceOwner(space)));
}

const isPlain = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && Object.getPrototypeOf(v) === Object.prototype;

function openFields(c: FieldCipher, table: string, obj: Record<string, unknown>, fields: readonly string[]) {
  for (const field of fields) {
    const enc = obj[`${field}Enc`];
    if (typeof enc === "string") obj[field] = c.openText(table, field, enc, null);
    delete obj[`${field}Enc`];
  }
}

/**
 * Decrypts, in place, every task and story-task object found anywhere in
 * `value` (query results nest them under projects, columns and tags). An
 * object counts as a story task when it has `taskId` or sits under a
 * `storyTasks` key; anything else carrying `titleEnc` is a task. Rows without
 * ciphertext keep their plaintext columns.
 */
export async function openTaskTree<T>(value: T, space: { uid: string; teamId: string | null }): Promise<T> {
  let cipher: FieldCipher | null = null;
  const found: { obj: Record<string, unknown>; story: boolean }[] = [];
  const walk = (node: unknown, parentKey: string) => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item, parentKey);
      return;
    }
    if (!isPlain(node)) return;
    if ("titleEnc" in node || "descriptionEnc" in node) {
      found.push({ obj: node, story: "taskId" in node || /^story/i.test(parentKey) });
    }
    for (const [key, child] of Object.entries(node)) walk(child, key);
  };
  walk(value, "");
  if (found.length === 0) return value;
  if (found.some(({ obj }) => typeof obj.titleEnc === "string" || typeof obj.descriptionEnc === "string")) {
    cipher = await spaceCipher(space);
  }
  for (const { obj, story } of found) {
    if (!cipher) {
      delete obj.titleEnc;
      delete obj.descriptionEnc;
      continue;
    }
    openFields(cipher, story ? STORY : TASK, obj, ["title", "description"]);
  }
  return value;
}

/** Enc columns for a task or story write; undefined keys are left out. */
export function sealTaskText(
  c: FieldCipher,
  table: typeof TASK | typeof STORY,
  v: { title?: string; description?: string | null },
) {
  const out: { titleEnc?: string | null; descriptionEnc?: string | null } = {};
  if ("title" in v) out.titleEnc = c.text(table, "title", v.title);
  // StoryTask has no encrypted description column (spec: story titles only).
  if (table === TASK && "description" in v) out.descriptionEnc = c.text(table, "description", v.description);
  return out;
}
