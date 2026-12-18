import { resolveTeamId, spaceKey, spaceName, spaceQuery, type Team } from "~/lib/space/space";

const teams: Team[] = [{ id: "t1", name: "Core", color: null, icon: null, role: "owner" }];

describe("space", () => {
  it("keys data by space so a switch never mixes them", () => {
    expect(spaceKey(null, "board")).not.toEqual(spaceKey("t1", "board"));
    expect(spaceKey("t1", "board").slice(0, 2)).toEqual(["space", "t1"]);
  });

  it("sends teamId only for a team", () => {
    expect(spaceQuery(null)).toBeUndefined();
    expect(spaceQuery("t1")).toEqual({ teamId: "t1" });
  });

  it("falls back to personal when the saved team is gone", () => {
    expect(resolveTeamId("t1", teams)).toBe("t1");
    expect(resolveTeamId("gone", teams)).toBeNull();
    expect(spaceName("t1", teams)).toBe("Core");
    expect(spaceName(null, teams)).toBe("Personal");
  });
});
