import { ModuleTabs } from "~/components/module-tabs";
import { CalendarDays, Columns3, Ellipsis, LayoutDashboard } from "~/theme/icons";

export default function TasksLayout() {
  return (
    <ModuleTabs
      module="tasks"
      tabs={[
        { name: "dashboard", title: "Dashboard", icon: LayoutDashboard },
        { name: "index", title: "Board", icon: Columns3 },
        { name: "timeline", title: "Timeline", icon: CalendarDays },
        { name: "more", title: "More", icon: Ellipsis },
      ]}
    />
  );
}
