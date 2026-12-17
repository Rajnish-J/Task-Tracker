import { resolveTheme } from "~/theme/theme";
import { dark, light } from "~/theme/tokens";

describe("theme", () => {
  it("follows the system when set to system", () => {
    expect(resolveTheme("system", "dark").colors).toBe(dark);
    expect(resolveTheme("system", "light").colors).toBe(light);
  });
  it("honours an explicit choice over the system", () => {
    expect(resolveTheme("light", "dark").colors).toBe(light);
    expect(resolveTheme("dark", "light").isDark).toBe(true);
  });
});
