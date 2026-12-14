import { HealthHeader } from "@/components/health/health-header";
import { HealthPagePlaceholder } from "@/components/health/health-page-placeholder";
import { HEALTH_METRICS, type HealthMetricKey } from "@/lib/health/metrics";

// Frame for one metric detail page: header (with the domain's tab bar for
// nutrition and activity metrics) and, until the metric's spec lands, an
// empty state.
export function HealthMetricPage({
  metric,
  comingIn,
  actions,
}: {
  metric: HealthMetricKey;
  // Which later spec fills this page, e.g. "spec 5".
  comingIn: string;
  // Header actions, e.g. an add button that works before the page does.
  actions?: React.ReactNode;
}) {
  const config = HEALTH_METRICS[metric];
  const tabs =
    config.domain === "nutrition" ? "nutrition" : config.domain === "activity" ? "activity" : undefined;

  return (
    <>
      <HealthHeader title={config.label} description={config.description} tabs={tabs} actions={actions} />
      <HealthPagePlaceholder
        icon={config.icon}
        accent={config.accent}
        message={`${config.label} tracking arrives in ${comingIn}. The page, its link and its date range already work.`}
      />
    </>
  );
}
