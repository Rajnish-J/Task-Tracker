"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, HeartPulse, LayoutDashboard, LogOut, Settings, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { ModeToggle } from "@/components/mode-toggle";
import { isHealthPath, ModuleMenuGroup } from "@/components/module-menu-group";
import { NotificationBell } from "@/components/notification-bell";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { markReleaseSeen, useUnseenRelease } from "@/components/version-badge-button";
import { WhatsNewDialog } from "@/components/whats-new-dialog";
import { signOut } from "@/lib/auth-client";
import { CURRENT_VERSION } from "@/lib/changelog";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/utils/initials";

export type AccountMenuUser = {
  name: string;
  email: string;
  image: string | null;
};

// The one account menu, in the page header of both modules at every size:
// the avatar opens name/email, the current module, the jump to the other
// module, account settings, the full notifications drawer (with Accept /
// Decline on invites), theme, release notes and sign out.
export function AccountMenu({
  user,
  unreadCount,
  side = "bottom",
  align = "end",
  className,
}: {
  user: AccountMenuUser;
  unreadCount: number;
  side?: "right" | "bottom" | "top";
  align?: "start" | "end";
  className?: string;
}) {
  const router = useRouter();
  const isHealth = isHealthPath(usePathname());
  const hasUnseenRelease = useUnseenRelease();
  const [whatsNewOpen, setWhatsNewOpen] = React.useState(false);
  // Controlled from here so the drawer survives the dropdown closing on click.
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);

  const handleWhatsNewOpenChange = (next: boolean) => {
    setWhatsNewOpen(next);
    if (next) markReleaseSeen();
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Couldn't sign out. Please try again.");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Account menu"
          className={cn(
            "relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none transition-shadow focus-visible:ring-3 focus-visible:ring-ring/50",
            isHealth ? "data-[popup-open]:ring-3 data-[popup-open]:ring-emerald-500/30" : "data-[popup-open]:ring-3 data-[popup-open]:ring-primary/30",
            className,
          )}
        >
          <Avatar className="size-8">
            {user.image ? <AvatarImage src={user.image} alt={user.name || user.email} /> : null}
            <AvatarFallback>{initials(user.name, user.email)}</AvatarFallback>
          </Avatar>
          {hasUnseenRelease ? (
            <span className="absolute right-0.5 top-0.5 size-2 rounded-full bg-primary ring-2 ring-background" />
          ) : null}
        </DropdownMenuTrigger>
        <DropdownMenuContent side={side} align={align} sideOffset={8} className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="font-normal">
              <div className="grid text-left text-sm leading-tight">
                <span className="truncate font-medium text-foreground">{user.name || "Account"}</span>
                <span className="truncate text-xs text-muted-foreground">{user.email}</span>
              </div>
              {isHealth ? (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                  <HeartPulse className="size-3" />
                  Health tracker
                </div>
              ) : (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">
                  <LayoutDashboard className="size-3" />
                  Task tracker
                </div>
              )}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <ModuleMenuGroup />
          <DropdownMenuSeparator />
          <DropdownMenuItem render={<Link href="/settings" />}>
            <Settings className="size-4" />
            Account settings
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setNotificationsOpen(true)}>
            <span className="relative flex size-4 items-center justify-center">
              <Bell className="size-4" />
              {unreadCount > 0 ? (
                <span className="absolute -right-1.5 -top-1.5 flex size-3.5 items-center justify-center rounded-full bg-primary text-[9px] font-semibold leading-none text-primary-foreground">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              ) : null}
            </span>
            Notifications
          </DropdownMenuItem>
          <ModeToggle />
          <DropdownMenuItem onClick={() => handleWhatsNewOpenChange(true)}>
            <Sparkles className="size-4" />
            <span className="flex-1">What&apos;s new</span>
            <span className="relative font-mono text-[10px] text-muted-foreground">
              v{CURRENT_VERSION}
              {hasUnseenRelease ? (
                <span className="absolute -right-1.5 -top-0.5 size-1.5 rounded-full bg-primary" />
              ) : null}
            </span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={handleSignOut}>
            <LogOut className="size-4" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <NotificationBell unreadCount={unreadCount} open={notificationsOpen} onOpenChange={setNotificationsOpen} />
      <WhatsNewDialog open={whatsNewOpen} onOpenChange={handleWhatsNewOpenChange} />
    </>
  );
}
