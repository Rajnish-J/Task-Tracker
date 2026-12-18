import { compareVersions, needsUpdate } from "~/lib/version/gate";

describe("version gate", () => {
  it("compares dotted versions numerically", () => {
    expect(compareVersions("1.10.0", "1.9.0")).toBe(1);
    expect(compareVersions("1.0", "1.0.0")).toBe(0);
    expect(compareVersions("0.9.9", "1.0.0")).toBe(-1);
  });
  it("blocks only builds below the server's minimum", () => {
    expect(needsUpdate("0.1.0", "0.0.0")).toBe(false);
    expect(needsUpdate("0.1.0", "0.1.0")).toBe(false);
    expect(needsUpdate("0.1.0", "0.2.0")).toBe(true);
  });
});
