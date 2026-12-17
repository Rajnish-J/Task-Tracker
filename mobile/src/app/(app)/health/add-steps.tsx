import { useState } from "react";

import { LogScreen } from "~/components/health/log-screen";
import { NumberField } from "~/components/ui/inputs";
import { stepsPayload } from "~/lib/health/log";

export default function AddSteps() {
  const [steps, setSteps] = useState("");
  return (
    <LogScreen title="Steps" path="/health/activity" saved="Steps saved" body={(w) => stepsPayload({ ...w, steps })}>
      {(e) => <NumberField integer label="Steps" value={steps} onChange={setSteps} error={e.steps ?? e.stepsOrDuration} />}
    </LogScreen>
  );
}
