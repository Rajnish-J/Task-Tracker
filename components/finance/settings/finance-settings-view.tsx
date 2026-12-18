"use client";

import Link from "next/link";
import { SecuritySettings } from "@/components/settings/security-settings";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import { ChevronRight, FileSpreadsheet, Landmark, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteAllFinanceData, updateFinanceSettings } from "@/app/finance-actions";
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DELETE_ALL_CONFIRMATION } from "@/lib/finance/schemas";
import {
  DEFAULT_FINANCE_SETTINGS_TAB,
  FINANCE_SETTINGS_TABS,
  type FinanceSettingsTab,
} from "@/lib/finance/settings-tabs";

export type SettingsAccount = { id: string; name: string };

const DATA_LINKS = [
  { href: "/finance/settings/categories", label: "Manage categories", hint: "Add, rename, merge, reorder or archive", icon: Tags },
  { href: "/finance/accounts", label: "Manage accounts", hint: "Balances, opening dates and archiving", icon: Landmark },
  { href: "/finance/import", label: "Import from Excel", hint: "Bring in your spreadsheet history", icon: FileSpreadsheet },
] as const;

// Tabs: General (account, shared with every tracker), Appearance, Notifications
// and Finance (the module's own preferences, links to the management pages and
// the danger zone, spec 11 FT-SET-02). `children` is the export card, rendered
// between Data and the danger zone.
export function FinanceSettingsView({
  accounts,
  defaultAccountId,
  initialTab,
  generalSlot,
  notificationsSlot,
  children,
}: {
  accounts: SettingsAccount[];
  defaultAccountId: string | null;
  initialTab: FinanceSettingsTab;
  generalSlot: React.ReactNode;
  notificationsSlot: React.ReactNode;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = React.useState<FinanceSettingsTab>(initialTab);

  function changeTab(next: FinanceSettingsTab) {
    setTab(next);
    // Replace, not push: switching tabs shouldn't fill the back history.
    router.replace(next === DEFAULT_FINANCE_SETTINGS_TAB ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }
  const [selected, setSelected] = React.useState(defaultAccountId ?? "");
  const [saving, startSave] = React.useTransition();
  const items = accounts.map((account) => ({ value: account.id, label: account.name }));

  function changeDefault(next: string | null) {
    if (!next || next === selected) return;
    const previous = selected;
    setSelected(next);
    startSave(async () => {
      const result = await updateFinanceSettings({ defaultAccountId: next });
      if (!result.ok) {
        setSelected(previous);
        toast.error(result.fieldErrors.defaultAccountId ?? result.message);
        return;
      }
      toast.success("Default account saved");
      router.refresh();
    });
  }

  return (
    <Tabs value={tab} onValueChange={(value) => changeTab(value as FinanceSettingsTab)} className="gap-6">
      <TabsList className="h-auto max-w-full flex-wrap justify-start">
        {FINANCE_SETTINGS_TABS.map((item) => (
          <TabsTrigger key={item.value} value={item.value}>
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="general">{generalSlot}</TabsContent>

      <TabsContent value="appearance">
        <AppearanceSettings />
      </TabsContent>

      <TabsContent value="notifications">{notificationsSlot}</TabsContent>

        <TabsContent value="security">
          <SecuritySettings />
        </TabsContent>

      <TabsContent value="finance" className="space-y-6">
        <Card className="bg-card/80 backdrop-blur">
          <CardHeader>
            <CardTitle>Default account</CardTitle>
            <CardDescription>The add dialog starts on your default account.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="max-w-xs space-y-1.5">
              <span id="default-account-label" className="text-sm font-medium">
                Default account
              </span>
              <Select items={items} value={selected} onValueChange={changeDefault} disabled={saving || items.length === 0}>
                <SelectTrigger aria-labelledby="default-account-label" className="h-9 w-full">
                  <SelectValue placeholder="Choose an account" />
                </SelectTrigger>
                <SelectContent>
                  {items.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/80 backdrop-blur">
          <CardHeader>
            <CardTitle>Data</CardTitle>
            <CardDescription>Manage what the module is built from.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            {DATA_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <link.icon className="size-5 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{link.label}</span>
                  <span className="block text-xs text-muted-foreground">{link.hint}</span>
                </span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            ))}
          </CardContent>
        </Card>

        {children}

        <Card className="border-destructive/40 bg-card/80 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-destructive">Danger zone</CardTitle>
            <CardDescription>
              Removes every account, category, transaction, budget and recurring rule, and starts setup again. Your tasks
              and health data are not touched.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DeleteAllDialog />
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}

function DeleteAllDialog() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [deleting, startDelete] = React.useTransition();
  const ready = text === DELETE_ALL_CONFIRMATION;

  function confirm(event: React.FormEvent) {
    event.preventDefault();
    if (!ready) return;
    startDelete(async () => {
      const result = await deleteAllFinanceData({ confirmation: text });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success("All finance data deleted");
      setOpen(false);
      router.replace("/finance/setup");
      router.refresh();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setText("");
          setError(null);
        }
      }}
    >
      <Button type="button" variant="destructive" onClick={() => setOpen(true)}>
        <Trash2 className="size-4" /> Delete all finance data
      </Button>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={confirm} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>Delete all finance data?</DialogTitle>
            <DialogDescription>
              This can&apos;t be undone. Type <span className="font-mono font-semibold">{DELETE_ALL_CONFIRMATION}</span> to
              confirm.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={text}
            autoComplete="off"
            autoFocus
            aria-label={`Type ${DELETE_ALL_CONFIRMATION} to confirm`}
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" variant="destructive" disabled={!ready || deleting}>
              {deleting ? "Deleting…" : "Delete everything"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
