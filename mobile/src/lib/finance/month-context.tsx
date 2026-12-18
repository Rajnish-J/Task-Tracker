import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { currentMonth, type MonthKey } from "@/lib/finance/month";

import { toDateString } from "~/lib/ui/datetime";

type Ctx = { month: MonthKey; setMonth: (m: MonthKey) => void; today: string; thisMonth: MonthKey };
const MonthContext = createContext<Ctx | null>(null);

// The selected month, shared by the month-scoped finance screens (the web keeps it in `?month=`).
export function FinanceMonthProvider({ children }: { children: ReactNode }) {
  const today = useMemo(() => toDateString(new Date()), []);
  const thisMonth = currentMonth(today);
  const [month, setMonth] = useState<MonthKey>(thisMonth);
  const value = useMemo(() => ({ month, setMonth, today, thisMonth }), [month, today, thisMonth]);
  return <MonthContext.Provider value={value}>{children}</MonthContext.Provider>;
}

export function useFinanceMonth(): Ctx {
  const ctx = useContext(MonthContext);
  if (!ctx) throw new Error("useFinanceMonth must be used inside <FinanceMonthProvider>");
  return ctx;
}
