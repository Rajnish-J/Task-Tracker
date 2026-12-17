import { Redirect, usePathname } from "expo-router";

import { ModuleTabs } from "~/components/module-tabs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useHealthProfile } from "~/lib/health/use-profile";
import { Activity, Ellipsis, HeartPulse } from "~/theme/icons";

// Until onboarding is saved there is no profile, so every health screen sends the person to it.
export default function HealthLayout() {
  const q = useHealthProfile();
  const path = usePathname();
  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  if (!q.data.profile && !path.endsWith("/onboarding")) return <Redirect href="/health/onboarding" />;
  return (
    <ModuleTabs
      module="health"
      hidden={["onboarding", "add", "add-water", "add-meal", "add-steps", "add-workout", "add-weight", "detail", "foods", "food-form", "food-import", "settings"]}
      tabs={[
        { name: "index", title: "Today", icon: HeartPulse },
        { name: "trends", title: "Trends", icon: Activity },
        { name: "more", title: "More", icon: Ellipsis },
      ]}
    />
  );
}
