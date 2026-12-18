import { ModuleTabs } from "~/components/module-tabs";
import { CalendarDays, FolderTree, Ellipsis, LayoutDashboard } from "~/theme/icons";

export default function TasksLayout() {
  return (
    <ModuleTabs
      module="tasks"
      tabs={[
        { name: "dashboard", title: "Dashboard", icon: LayoutDashboard },
        { name: "index", title: "Projects", icon: FolderTree },
        { name: "timeline", title: "Timeline", icon: CalendarDays },
        { name: "more", title: "More", icon: Ellipsis },
      ]}
      hidden={["project/[id]", "task", "section/[id]", "teams/index", "teams/[id]"]}
    />
  );
}
