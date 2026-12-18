import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";

import { LogWhen } from "~/components/health/log-when";
import { Button } from "~/components/ui/form";
import { Section } from "~/components/ui/choice";
import { FormScroll } from "~/components/ui/inputs";
import { useOverlays } from "~/components/ui/overlays";
import { ApiError, apiPost } from "~/lib/api/client";
import { hapticSave } from "~/lib/ui/haptics";
import { toDateString } from "~/lib/ui/datetime";

// The shell the steps, workout and weigh-in forms share: a date and time, the fields, and Save.
// `body` builds the request from the date and time; server field errors come back to the fields.
export function LogScreen({ title, path, saved, body, children }: {
  title: string; path: string; saved: string;
  body: (when: { logDate: string; time: string }) => unknown;
  children: (errors: Record<string, string>) => ReactNode;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useOverlays();
  const today = useMemo(() => toDateString(new Date()), []);
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: () => apiPost<{ warnings?: string[] }>(path, body({ logDate: date, time })),
    onSuccess: (r) => {
      hapticSave();
      void qc.invalidateQueries({ queryKey: ["health"] });
      toast({ message: r?.warnings?.length ? `${saved}. ${r.warnings.join(" ")}` : saved });
      router.back();
    },
    onError: (e) => {
      setErrors(e instanceof ApiError ? e.fieldErrors : {});
      toast({ message: e.message, tone: "error" });
    },
  });

  return (
    <FormScroll>
      <Section title={title}>
        <LogWhen date={date} time={time} today={today} onDate={setDate} onTime={setTime} errors={errors} />
        {children(errors)}
      </Section>
      <Button title="Save" busy={save.isPending} onPress={() => save.mutate()} />
    </FormScroll>
  );
}
