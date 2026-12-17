import { ModuleTabs } from "~/components/module-tabs";
import { Activity, Ellipsis, HeartPulse } from "~/theme/icons";

export default function HealthLayout() {
  return (
    <ModuleTabs
      module="health"
      tabs={[
        { name: "index", title: "Today", icon: HeartPulse },
        { name: "trends", title: "Trends", icon: Activity },
        { name: "more", title: "More", icon: Ellipsis },
      ]}
    />
  );
}
