"use client";

import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// The header's global "+ Add" slot. FT-TXN-03 (spec 5) wires it to the
// add-transaction dialog and `?add=` deep links; until then it is disabled.
export function FinanceAddButton() {
  return (
    <Tooltip>
      <TooltipTrigger render={<span tabIndex={0} className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50" />}>
        <Button type="button" size="lg" className="rounded-full px-4" disabled>
          <Plus />
          Add
        </Button>
      </TooltipTrigger>
      <TooltipContent>Adding transactions arrives with the Transactions page</TooltipContent>
    </Tooltip>
  );
}
