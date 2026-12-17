import { MoreScreen, type Row } from "~/components/more-screen";
import { DETAIL_METRICS } from "~/lib/health/detail";
import { Activity, FolderTree } from "~/theme/icons";

// Every detail screen is one tap from More, as the web's rail lists them.
const rows: Row[] = [{ label: "Foods", href: "/health/foods", icon: FolderTree }, ...DETAIL_METRICS.map((m) => ({ label: m.label, href: { pathname: "/health/detail", params: { metric: m.key } }, icon: Activity }))];

export default function More() {
  return <MoreScreen extraRows={rows} />;
}
