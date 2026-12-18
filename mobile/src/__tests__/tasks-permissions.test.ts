import { PAIRS, pairKey, permissionLabel, teamWideGrants } from "~/lib/tasks/permissions";

test("twelve resource/action pairs", () => {
  expect(PAIRS).toHaveLength(12);
  expect(pairKey(PAIRS[0])).toBe("project:create");
  expect(permissionLabel({ resource: "task", action: "delete" })).toBe("Delete tasks");
});

test("team-wide grants read the * scope only", () => {
  const grid = { u1: { "*": ["task:create"], p1: ["task:delete"] } };
  expect([...teamWideGrants(grid, "u1")]).toEqual(["task:create"]);
  expect(teamWideGrants(grid, "nobody").size).toBe(0);
});
