import { MoreScreen, type Row } from "~/components/more-screen";
import { Users } from "~/theme/icons";

const TEAMS: Row = { label: "Teams", href: "/tasks/teams", icon: Users };

export default function More() {
  return <MoreScreen extraRows={[TEAMS]} />;
}
