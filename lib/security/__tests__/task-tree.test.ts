import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";

import { fieldCipher } from "../cipher";
import { configureCrypto, ownerCipher, type StoredKey } from "../crypto";
import { openTaskTree, sealTaskText, spaceOwner, STORY, TASK } from "../task-tree";

const keys = new Map<string, StoredKey>();
beforeEach(() => {
  keys.clear();
  const master = randomBytes(32);
  configureCrypto({
    masterKeys: { activeVersion: () => 1, get: () => master },
    store: {
      get: async (o) => keys.get(`${o.type}:${o.id}`) ?? null,
      insertIfAbsent: async (o, k) => void (keys.has(`${o.type}:${o.id}`) || keys.set(`${o.type}:${o.id}`, k)),
    },
  });
});

const personal = { uid: "u1", teamId: null };
const team = { uid: "u1", teamId: "t1" };
const cipherFor = async (space: typeof personal | typeof team) => fieldCipher(await ownerCipher(spaceOwner(space)));

describe("openTaskTree", () => {
  it("decrypts tasks and story tasks nested anywhere, and drops the Enc keys", async () => {
    const c = await cipherFor(team);
    const tree = {
      columns: [
        {
          tasks: [
            {
              id: "k1",
              projectId: "p1",
              title: "",
              description: "",
              ...sealTaskText(c, TASK, { title: "Ship it", description: "details" }),
              storyTasks: [{ id: "s1", taskId: "k1", title: "", ...sealTaskText(c, STORY, { title: "Write tests" }) }],
            },
          ],
        },
      ],
    };
    await openTaskTree(tree, team);
    const task = tree.columns[0].tasks[0] as Record<string, unknown>;
    expect(task).toMatchObject({ title: "Ship it", description: "details" });
    expect("titleEnc" in task).toBe(false);
    expect((task.storyTasks as { title: string }[])[0].title).toBe("Write tests");
  });

  it("keeps plaintext for rows that were never encrypted", async () => {
    const rows = [{ id: "k", projectId: "p", title: "Old", description: "d", titleEnc: null, descriptionEnc: null }];
    await openTaskTree(rows, personal);
    expect(rows[0]).toMatchObject({ title: "Old", description: "d" });
    expect("titleEnc" in rows[0]).toBe(false);
  });

  it("a team row can't be opened with the personal key", async () => {
    const c = await cipherFor(team);
    await cipherFor(personal);
    const rows = [{ id: "k", projectId: "p", title: "", ...sealTaskText(c, TASK, { title: "secret" }) }];
    await expect(openTaskTree(rows, personal)).rejects.toThrow();
  });

  it("leaves non-task values alone", async () => {
    const value = { a: 1, d: new Date(0), list: [{ name: "x" }] };
    expect(await openTaskTree(value, personal)).toEqual(value);
  });

  it("story tasks never get an encrypted description", async () => {
    const c = await cipherFor(personal);
    expect(Object.keys(sealTaskText(c, STORY, { title: "t", description: "d" }))).toEqual(["titleEnc"]);
  });
});
