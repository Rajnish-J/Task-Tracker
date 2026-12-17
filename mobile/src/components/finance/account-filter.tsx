import { useQuery } from "@tanstack/react-query";

import { Chips } from "~/components/finance/pickers";
import { apiGet } from "~/lib/api/client";
import type { FormData } from "~/lib/finance/types";

// "All accounts" or one account, for the chain, statement and reports.
export function AccountFilter({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const q = useQuery({ queryKey: ["finance", "form-data"], queryFn: () => apiGet<FormData>("/finance/transactions/form-data") });
  const accounts = (q.data?.accounts ?? []).filter((a) => !a.archived).map((a) => ({ value: a.id, label: a.name }));
  if (accounts.length < 2) return null;
  return <Chips label="Account" allowNone value={value ?? ""} options={accounts} onChange={(v) => onChange(v || null)} />;
}
