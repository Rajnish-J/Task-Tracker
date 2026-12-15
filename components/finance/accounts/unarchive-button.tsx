"use client";

import * as React from "react";
import { ArchiveRestore } from "lucide-react";
import { toast } from "sonner";

import { unarchiveAccount } from "@/app/finance-actions";
import { Button } from "@/components/ui/button";

export function UnarchiveButton({ account }: { account: { id: string; name: string } }) {
  const [pending, startTransition] = React.useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await unarchiveAccount({ id: account.id });
          if (result.ok) toast.success(`${account.name} restored`);
          else toast.error(result.message);
        })
      }
    >
      <ArchiveRestore />
      {pending ? "Restoring…" : "Unarchive"}
    </Button>
  );
}
