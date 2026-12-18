import { at } from "~/lib/reminders/plan";
import { taskReminders } from "~/lib/reminders/tasks";
import type { TimelineProject } from "~/lib/tasks/types";

const task = (id: string, dueDate: string | null) => ({ id, title: id, dueDate }) as TimelineProject["columns"][number]["tasks"][number];

describe("task reminders", () => {
  const projects: TimelineProject[] = [{
    id: "p", name: "Home",
    columns: [
      { id: "1", name: "To Do", tasks: [task("open", "2026-11-12T00:00:00.000Z"), task("undated", null)] },
      { id: "2", name: " Done ", tasks: [task("finished", "2026-11-12T00:00:00.000Z")] },
    ],
  }];

  it("reminds on the due date of unfinished, dated tasks only", () => {
    const out = taskReminders(projects, "team", "09:30");
    expect(out.map((r) => r.id)).toEqual(["tasks:open"]);
    expect(out[0].at).toEqual(at("2026-11-12", "09:30"));
    expect(out[0].data).toEqual({ url: "/tasks/task?projectId=p&taskId=open", teamId: "team" });
  });
});
