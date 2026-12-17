import web from "@/content/changelog.json";
import { CHANGELOG } from "~/lib/changelog";

describe("what's new", () => {
  it("shows the web's current release notes, newest first", () => {
    expect(CHANGELOG[0].version).toBe(web[0].version);
    expect(CHANGELOG.length).toBe(web.length);
  });
});
