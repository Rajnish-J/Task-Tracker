import { MoreScreen, type Row } from "~/components/more-screen";
import { CalendarDays, Landmark, ChartColumn, PiggyBank, Repeat } from "~/theme/icons";

// Every finance page is one tap from More, as the web's rail lists them.
const rows: Row[] = [
  { label: "Months", href: "/finance/months", icon: CalendarDays },
  { label: "Reports", href: "/finance/reports", icon: ChartColumn },
  { label: "Budgets", href: "/finance/budgets", icon: PiggyBank },
  { label: "Recurring", href: "/finance/recurring", icon: Repeat },
  { label: "Accounts", href: "/finance/accounts", icon: Landmark },
];

export default function More() {
  return <MoreScreen extraRows={rows} />;
}
