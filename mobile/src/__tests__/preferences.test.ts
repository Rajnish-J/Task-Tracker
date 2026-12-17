import { preferencesPatchSchema } from "@/lib/preferences";

describe("preferences sync", () => {
  it("accepts the patches the settings screen sends", () => {
    for (const patch of [{ theme: "dark" }, { font: "poppins" }, { weekStartsOn: 0 }, { taskDefaults: { priority: "HIGH" } }]) {
      expect(preferencesPatchSchema.safeParse(patch).success).toBe(true);
    }
  });

  it("rejects values the web would reject", () => {
    expect(preferencesPatchSchema.safeParse({ theme: "blue" }).success).toBe(false);
    expect(preferencesPatchSchema.safeParse({ weekStartsOn: 3 }).success).toBe(false);
  });
});
