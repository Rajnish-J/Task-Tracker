import { useState } from "react";

import { LogScreen } from "~/components/health/log-screen";
import { NumberField, TextField } from "~/components/ui/inputs";
import { weightPayload } from "~/lib/health/log";

export default function AddWeight() {
  const [weightKg, setWeight] = useState("");
  const [bodyFatPct, setFat] = useState("");
  const [waistCm, setWaist] = useState("");
  const [chestCm, setChest] = useState("");
  const [hipCm, setHip] = useState("");
  const [notes, setNotes] = useState("");
  return (
    <LogScreen title="Weigh-in" path="/health/weight" saved="Weigh-in saved" body={(w) => weightPayload({ ...w, weightKg, bodyFatPct, waistCm, chestCm, hipCm, notes })}>
      {(e) => (
        <>
          <NumberField label="Weight (kg)" value={weightKg} onChange={setWeight} error={e.weightKg} />
          <NumberField label="Body fat (%, optional)" value={bodyFatPct} onChange={setFat} error={e.bodyFatPct} />
          <NumberField label="Waist (cm, optional)" value={waistCm} onChange={setWaist} error={e.waistCm} />
          <NumberField label="Chest (cm, optional)" value={chestCm} onChange={setChest} error={e.chestCm} />
          <NumberField label="Hip (cm, optional)" value={hipCm} onChange={setHip} error={e.hipCm} />
          <TextField label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={500} error={e.notes} />
        </>
      )}
    </LogScreen>
  );
}
