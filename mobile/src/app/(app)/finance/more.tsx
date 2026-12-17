import { MoreScreen, type Row } from "~/components/more-screen";
import { CalendarDays } from "~/theme/icons";

// Every finance page is one tap from More, as the web's rail lists them.
const rows: Row[] = [
  { label: "Months", href: "/finance/months", icon: CalendarDays },
];

export default function More() {
  return <MoreScreen extraRows={rows} />;
}
