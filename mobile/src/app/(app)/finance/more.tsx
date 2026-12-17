import { MoreScreen, type Row } from "~/components/more-screen";
import { CalendarDays, Landmark, ChartColumn, FileSpreadsheet, PiggyBank, Repeat, Settings, Tags } from "~/theme/icons";

// Every finance page is one tap from More, as the web's rail lists them.
const rows: Row[] = [
  { label: "Months", href: "/finance/months", icon: CalendarDays },
  { label: "Reports", href: "/finance/reports", icon: ChartColumn },
  { label: "Budgets", href: "/finance/budgets", icon: PiggyBank },
  { label: "Recurring", href: "/finance/recurring", icon: Repeat },
  { label: "Categories", href: "/finance/categories", icon: Tags },
  { label: "Finance settings", href: "/finance/settings", icon: Settings },
  { label: "Import from Excel", href: "/finance/import", icon: FileSpreadsheet },
  { label: "Accounts", href: "/finance/accounts", icon: Landmark },
];

export default function More() {
  return <MoreScreen extraRows={rows} />;
}
