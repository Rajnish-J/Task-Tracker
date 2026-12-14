"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, UserRoundCog } from "lucide-react";
import { toast } from "sonner";

import { HealthSection } from "@/components/health/health-section";
import { useHealthShell } from "@/components/health/health-shell-context";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { initials } from "@/lib/utils/initials";

const NAME_MAX_LENGTH = 80;

// The account the health data belongs to: the same name, email and avatar the
// task tracker's Account settings shows, with the display name editable here
// too. Sessions, sign-in methods and account deletion stay on the task
// tracker's settings page, linked below.
export function HealthAccountSection({ className }: { className?: string }) {
  const { user } = useHealthShell();
  const router = useRouter();
  const [name, setName] = React.useState(user.name ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const trimmed = name.trim();
  const dirty = trimmed !== (user.name ?? "").trim();

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !dirty) return;
    if (trimmed.length === 0) {
      setError("Enter your name.");
      return;
    }
    if (trimmed.length > NAME_MAX_LENGTH) {
      setError(`Keep your name under ${NAME_MAX_LENGTH} characters.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { error: updateError } = await authClient.updateUser({ name: trimmed });
      if (updateError) {
        toast.error("Couldn't save your name. Please try again.");
        return;
      }
      toast.success("Name saved");
      // The layout reads the session again, so the account menu updates too.
      router.refresh();
    } catch {
      toast.error("Couldn't save your name. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <HealthSection
      className={className}
      icon={UserRoundCog}
      title="Account"
      description="Your name and sign-in email, shared with the task tracker."
    >
      <form onSubmit={save} noValidate className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar className="size-14">
            {user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
            <AvatarFallback className="text-base">{initials(user.name, user.email)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate font-medium">{user.name || "Account"}</p>
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="health-account-name" className="text-sm font-medium">
              Display name
            </label>
            <Input
              id="health-account-name"
              name="name"
              value={name}
              maxLength={NAME_MAX_LENGTH + 20}
              autoComplete="name"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "health-account-name-error" : undefined}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              placeholder="Your name"
            />
            {error ? (
              <p id="health-account-name-error" role="alert" className="text-xs text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="health-account-email" className="text-sm font-medium">
              Email
            </label>
            <Input id="health-account-email" value={user.email} disabled aria-describedby="health-account-email-hint" />
            <p id="health-account-email-hint" className="text-xs text-muted-foreground">
              Managed by Google; it can&apos;t be changed here.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <Button variant="link" size="sm" className="px-0" nativeButton={false} render={<Link href="/settings" />}>
            Sessions and sign-in
            <ExternalLink />
          </Button>
          <Button type="submit" size="sm" disabled={!dirty || saving} aria-busy={saving || undefined}>
            {saving ? <Loader2 className="animate-spin" /> : null}
            {saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </form>
    </HealthSection>
  );
}
