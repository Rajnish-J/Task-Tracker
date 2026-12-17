import { useState } from "react";

import { Button, ErrorText } from "~/components/ui/form";
import { signInWithGoogle } from "~/lib/auth/actions";
import { useAuth } from "~/lib/auth/auth-context";

export function GoogleButton() {
  const { refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function go() {
    setBusy(true);
    setMessage("");
    const r = await signInWithGoogle();
    if (r.ok) await refresh();
    else setMessage(r.message);
    setBusy(false);
  }

  return (
    <>
      <Button title="Continue with Google" variant="outline" onPress={go} busy={busy} />
      <ErrorText>{message}</ErrorText>
    </>
  );
}
