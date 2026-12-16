"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { CustomFoodDialog } from "@/components/health/custom-food-dialog";
import { Button } from "@/components/ui/button";

// "Add food" on the Settings and food catalog pages (spec 11 HT-FIX-04): the
// same custom-food form the meal composer uses, reachable without logging a
// meal. A saved food is refreshed into the page and can be opened from the toast.
export function AddCustomFoodButton({
  variant = "outline",
  size = "sm",
  className,
}: {
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button type="button" variant={variant} size={size} className={className} onClick={() => setOpen(true)}>
        <Plus />
        Add food
      </Button>
      <CustomFoodDialog
        open={open}
        onOpenChange={setOpen}
        onCreated={(food) => {
          toast.success(`${food.name} added to your foods.`, {
            description: "You can log it from any meal now.",
            action: {
              label: "View",
              onClick: () => router.push(`/health/settings/foods/all?food=${encodeURIComponent(food.id)}`),
            },
          });
          router.refresh();
        }}
      />
    </>
  );
}
