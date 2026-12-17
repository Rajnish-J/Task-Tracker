"use client";

import * as React from "react";
import { format, formatDistanceToNow } from "date-fns";
import { Laptop, Loader2, LogOut, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { listSessionsAction, revokeOtherSessionsAction, revokeSessionAction } from "@/app/session-actions";
import { Badge } from "@/components/ui/badge";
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
import type { SessionInfo } from "@/lib/api/contracts/sessions";

type Confirm = { kind: "one"; session: SessionInfo } | { kind: "others" } | null;

// The devices signed in to this account, shared by the Task, Health and
// Finance settings. Revoking signs that device out on its next request.
export function SecuritySettings() {
  const [sessions, setSessions] = React.useState<SessionInfo[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState<Confirm>(null);
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    const result = await listSessionsAction();
    if (result.ok) {
      setSessions(result.sessions);
      setError(null);
    } else {
      setError(result.message);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    listSessionsAction().then((result) => {
      if (cancelled) return;
      if (result.ok) setSessions(result.sessions);
      else setError(result.message);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function runConfirmed() {
    if (!confirm) return;
    setBusy(true);
    const result =
      confirm.kind === "one" ? await revokeSessionAction(confirm.session.id) : await revokeOtherSessionsAction();
    setBusy(false);
    setConfirm(null);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(confirm.kind === "one" ? "Device signed out" : "Signed out of your other devices");
    await load();
  }

  const others = sessions?.filter((s) => !s.current) ?? [];

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1.5">
              <CardTitle>Active sessions</CardTitle>
              <CardDescription>
                Where you&apos;re signed in. Sign out any device you don&apos;t recognise.
              </CardDescription>
            </div>
            {others.length > 0 ? (
              <Button variant="outline" size="sm" onClick={() => setConfirm({ kind: "others" })}>
                Sign out other devices
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : sessions === null ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading sessions…
            </p>
          ) : sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active sessions found.</p>
          ) : (
            sessions.map((s) => {
              const DeviceIcon = /android|ios|iphone/i.test(s.device) ? Smartphone : Laptop;
              return (
                <div key={s.id} className="flex items-center gap-3 rounded-lg border border-border/60 p-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
                    <DeviceIcon className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium">{s.device}</p>
                      {s.current ? (
                        <Badge variant="secondary" className="shrink-0">
                          This device
                        </Badge>
                      ) : null}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {s.ipAddress ? `${s.ipAddress} · ` : ""}
                      Active {formatDistanceToNow(new Date(s.lastActiveAt), { addSuffix: true })} · Signed in{" "}
                      {format(new Date(s.createdAt), "MMM d, yyyy")}
                    </p>
                  </div>
                  {!s.current ? (
                    <Button variant="ghost" size="sm" onClick={() => setConfirm({ kind: "one", session: s })}>
                      <LogOut className="size-4" />
                      Revoke
                    </Button>
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Dialog open={confirm !== null} onOpenChange={(open) => !open && !busy && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirm?.kind === "others" ? "Sign out other devices?" : "Sign out this device?"}</DialogTitle>
            <DialogDescription>
              {confirm?.kind === "others"
                ? `${others.length} other ${others.length === 1 ? "device" : "devices"} will be signed out the next time they make a request. This device stays signed in.`
                : confirm?.kind === "one"
                  ? `${confirm.session.device} will be signed out the next time it makes a request.`
                  : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={busy} />}>Cancel</DialogClose>
            <Button variant="destructive" onClick={runConfirmed} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              Sign out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
