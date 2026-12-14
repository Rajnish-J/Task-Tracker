"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "all";

// The `?account=` filter for the Months chain and the month statement: all
// accounts (default, param removed) or one account's chain. Other params stay.
export function MonthsAccountFilter({
  accounts,
  value,
}: {
  accounts: { id: string; name: string }[];
  value: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = React.useTransition();

  // Hidden with a single account: there is nothing to choose.
  if (accounts.length < 2) return null;

  const items = [{ value: ALL, label: "All accounts" }, ...accounts.map((a) => ({ value: a.id, label: a.name }))];

  function change(next: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (!next || next === ALL) params.delete("account");
    else params.set("account", next);
    const query = params.toString();
    startTransition(() => router.push(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  return (
    <Select items={items} value={value ?? ALL} onValueChange={change}>
      <SelectTrigger aria-label="Account" className="h-9 min-w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
