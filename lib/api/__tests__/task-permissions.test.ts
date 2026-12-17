import { beforeEach, describe, expect, it, vi } from "vitest";

// AND-TAPI-08. The task API's authorization comes from three places: the space
// resolver (is the user in the team?), the mutation cores (does the row belong
// to the space? may a member do this?) and the chat tools (personal space
// only). The database is a stub that returns whatever each table is told to.
const getSession = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: (a: unknown) => getSession(a) } } }));

const rowsByTable = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("@/lib/db", () => {
  const table = (name: string) => ({
    findFirst: async () => rowsByTable.current[name],
    findMany: async () => (rowsByTable.current[`${name}[]`] as unknown[]) ?? [],
  });
  const query = new Proxy({}, { get: (_t, name: string) => table(name) });
  return { db: { query } };
});

import { GET as getTask } from "@/app/api/v1/tasks/[id]/route";
import { GET as getProject, PATCH as patchProject } from "@/app/api/v1/projects/[id]/route";
import { POST as createProject } from "@/app/api/v1/projects/route";
import { POST as createTask } from "@/app/api/v1/projects/[id]/tasks/route";
import { CHAT_TOOLS, executeTool } from "@/lib/ai/tools";

const USER = { user: { id: "u1", email: "a@b.c", name: "A", image: null } };
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) });
const call = (
  handler: (r: Request, c: { params: Promise<Record<string, string>> }) => Promise<Response>,
  url: string,
  params: Record<string, string> = {},
  body?: unknown,
) =>
  handler(
    new Request(`http://x/api/v1/${url}`, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }),
    ctx(params),
  );

beforeEach(() => {
  getSession.mockReset();
  getSession.mockResolvedValue(USER);
  rowsByTable.current = {};
});

describe("another user's ids answer not found", () => {
  it("task detail", async () => {
    const res = await call(getTask, "tasks/t1", { id: "t1" });
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe("not_found");
  });

  it("project board", async () => {
    expect((await call(getProject, "projects/p1", { id: "p1" })).status).toBe(404);
  });

  it("project update", async () => {
    const res = await call(patchProject, "projects/p1", { id: "p1" }, { name: "Renamed" });
    expect(res.status).toBe(404);
  });

  it("a team the user is not in", async () => {
    // teamMembers.findFirst finds nothing for this user.
    const res = await call(getProject, "projects/p1?teamId=other-team", { id: "p1" });
    expect(res.status).toBe(404);
  });
});

describe("team permissions", () => {
  it("a member without the grant gets forbidden", async () => {
    rowsByTable.current = { teamMembers: { role: "member" } }; // no teamMemberPermissions row
    const res = await call(createProject, "projects?teamId=t1", {}, { name: "New project" });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("forbidden");
  });

  it("is forbidden for task writes too", async () => {
    // The project and column are in the team, so only the grant is missing.
    rowsByTable.current = { teamMembers: { role: "member" }, projects: { id: "p1" }, columns: { id: "c1" } };
    const res = await call(
      createTask,
      "projects/p1/tasks?teamId=t1",
      { id: "p1" },
      { columnId: "c1", title: "A task", priority: "MEDIUM" },
    );
    expect(res.status).toBe(403);
  });

  it("a member WITH the grant gets past the permission check", async () => {
    rowsByTable.current = { teamMembers: { role: "member" }, teamMemberPermissions: { id: "g1" } };
    // Passes authorization, then fails on the missing section (not a 403).
    const res = await call(createProject, "projects?teamId=t1", {}, { name: "New project", sectionId: "nope" });
    expect(res.status).toBe(404);
  });

  it("a bad body is a 400, not a 500", async () => {
    rowsByTable.current = { teamMembers: { role: "owner" } };
    const res = await call(createProject, "projects?teamId=t1", {}, { name: "x" });
    expect(res.status).toBe(400);
    expect((await res.json()).fieldErrors).toHaveProperty("name");
  });
});

describe("personal-only chat tools", () => {
  it("cannot reach a team project", async () => {
    // A team project has no userId, so the personal-space lookup finds nothing.
    const result = await executeTool("get_project_board", { projectId: "team-project" }, "u1");
    expect(result.isError).toBe(true);
  });

  it("offer no way to name a team", () => {
    for (const tool of CHAT_TOOLS) {
      expect(JSON.stringify(tool), tool.name).not.toMatch(/teamId/i);
    }
  });
});

describe("user search", () => {
  it("needs a sign-in and a query", async () => {
    const { GET: search } = await import("@/app/api/v1/users/search/route");
    getSession.mockResolvedValue(null);
    expect((await search(new Request("http://x/api/v1/users/search?q=a"), ctx({}))).status).toBe(401);
    getSession.mockResolvedValue(USER);
    expect((await search(new Request("http://x/api/v1/users/search"), ctx({}))).status).toBe(400);
  });
});
