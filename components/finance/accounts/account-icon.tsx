import { Banknote, CircleDollarSign, CreditCard, Landmark, Wallet } from "lucide-react";

import type { AccountType } from "@/lib/finance/constants";
import { cn } from "@/lib/utils";

const TYPE_ICON: Record<AccountType, React.ComponentType<{ className?: string }>> = {
  bank: Landmark,
  cash: Banknote,
  wallet: Wallet,
  card: CreditCard,
  other: CircleDollarSign,
};

// An account's emoji (or its type's icon) on a tile in its colour.
export function AccountIcon({
  type,
  icon,
  color,
  className,
}: {
  type: AccountType;
  icon: string | null;
  color: string | null;
  className?: string;
}) {
  const Icon = TYPE_ICON[type] ?? CircleDollarSign;
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-xl text-lg",
        !color && "bg-sky-500/15 text-sky-600 dark:bg-sky-400/15 dark:text-sky-400",
        className,
      )}
      style={color ? { backgroundColor: `${color}26`, color } : undefined}
    >
      {icon ? icon : <Icon className="size-5" />}
    </span>
  );
}
