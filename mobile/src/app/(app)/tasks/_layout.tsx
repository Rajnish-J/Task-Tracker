import { ModuleTabs } from "~/components/module-tabs";
import { CalendarDays, Ellipsis, LayoutDashboard } from "~/theme/icons";

export default function TasksLayout() {
  return (
    <ModuleTabs
      module="tasks"
      tabs={[
        { name: "index", title: "Board", icon: LayoutDashboard },
        { name: "timeline", title: "Timeline", icon: CalendarDays },
        { name: "more", title: "More", icon: Ellipsis },
      ]}
    />
  );
}
