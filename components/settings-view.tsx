"use client";

import * as React from "react";
import { SecuritySettings } from "@/components/settings/security-settings";
import { Calendar, Trash2 } from "lucide-react";

import { deleteTag } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { HeaderBreadcrumb } from "@/components/header-slots";
import { AccountSettings } from "@/components/settings/account-settings";
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import { SubmitButton } from "@/components/submit-button";
import { TagBadge } from "@/components/tag-badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PRIORITY_OPTIONS } from "@/lib/constants";
import type { Tag } from "@/lib/data";
import type { AccountRow, GeneralSettingsUser } from "@/lib/general-settings-data";
import { cn } from "@/lib/utils";
import { useTaskDefaults } from "@/hooks/use-task-defaults";
import { useWeekStartsOn } from "@/hooks/use-week-starts-on";

type SettingsViewProps = {
  user: GeneralSettingsUser;
  accounts: AccountRow[];
  tags: Tag[];
  // Server-rendered notifications card (team invites etc.), slotted in so this
  // component stays focused on account concerns.
  notificationsSlot?: React.ReactNode;
};

export function SettingsView({
  user,
  accounts,
  tags,
  notificationsSlot,
}: SettingsViewProps) {
  const { defaultPriority, defaultTagId, setDefaultPriority, setDefaultTagId } = useTaskDefaults();
  const { weekStartsOn, setWeekStartsOn } = useWeekStartsOn();

  const weekStartOptions = [
    { value: 0 as const, label: "Sunday", icon: Calendar },
    { value: 1 as const, label: "Monday", icon: Calendar },
  ];

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden">
      <HeaderBreadcrumb>
        <span>Workspace</span>
        <span>/</span>
        <span className="text-foreground">Settings</span>
      </HeaderBreadcrumb>
      <header className="shrink-0 border-b border-border/60 bg-background/80 px-4 py-4 backdrop-blur md:px-6">
        <div className="space-y-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Account settings</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Manage your profile, connected account, security, and appearance.
            </p>
          </div>
        </div>
      </header>

      <ScrollArea className="min-h-0 flex-1" viewportClassName="max-md:pb-(--dock-clearance)">
      <Tabs defaultValue="general" className="w-full p-4 md:p-6">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="tags">Tags</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
        </TabsList>
        <TabsContent value="general">
          <AccountSettings
            user={user}
            accounts={accounts}
          >
              {/* Task defaults */}
              <Card>
                <CardHeader>
                  <CardTitle>Task defaults</CardTitle>
                  <CardDescription>
                    Applied automatically when you create a new task or checklist item — saved to your
                    account.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Default priority</label>
                    <Select
                      value={defaultPriority}
                      onValueChange={(value) => value && setDefaultPriority(value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select priority" />
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORITY_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Default tag</label>
                    <Select
                      value={defaultTagId ?? ""}
                      onValueChange={(value) => setDefaultTagId(value || null)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="No tag" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">No tag</SelectItem>
                        {tags.map((tag) => (
                          <SelectItem key={tag.id} value={tag.id}>
                            {tag.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>

              {/* Week starts on */}
              <Card>
                <CardHeader>
                  <CardTitle>Week starts on</CardTitle>
                  <CardDescription>
                    Controls the first day of the week shown in the Timeline&apos;s week view — saved to
                    your account.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="inline-flex rounded-lg border border-border/60 p-1">
                    {weekStartOptions.map((option) => {
                      const active = weekStartsOn === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setWeekStartsOn(option.value)}
                          className={cn(
                            "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                            active
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                          aria-pressed={active}
                        >
                          <option.icon className="size-4" />
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
          </AccountSettings>
        </TabsContent>

        <TabsContent value="tags">
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Tags</CardTitle>
            <CardDescription>
              Tags you&apos;ve created across projects and tasks. Deleting one removes it from
              anything it&apos;s applied to, without deleting those items.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {tags.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tags yet.</p>
            ) : (
              <ul className="divide-y divide-border/60 rounded-md border border-border/60">
                {tags.map((tag) => (
                  <li key={tag.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <TagBadge tag={tag} />
                    <ActionForm
                      action={deleteTag}
                      successMessage={`Deleted "${tag.name}"`}
                      errorMessage="Couldn't delete tag. Please try again."
                    >
                      <input type="hidden" name="tagId" value={tag.id} />
                      <SubmitButton
                        variant="ghost"
                        size="sm"
                        pendingLabel="Deleting…"
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                        Delete
                      </SubmitButton>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
        </TabsContent>


        <TabsContent value="appearance">
          <AppearanceSettings />
        </TabsContent>

        <TabsContent value="notifications">
      <div className="flex flex-col gap-6">
        {notificationsSlot}
      </div>
        </TabsContent>

        <TabsContent value="security">
          <SecuritySettings />
        </TabsContent>
      </Tabs>
      </ScrollArea>
    </div>
  );
}