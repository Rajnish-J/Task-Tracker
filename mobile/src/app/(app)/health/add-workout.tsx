import { useState } from "react";

import { LogScreen } from "~/components/health/log-screen";
import { Choice } from "~/components/ui/choice";
import { NumberField, TextField } from "~/components/ui/inputs";
import { workoutPayload } from "~/lib/health/log";
import { ACTIVITY_TYPE_LABELS, ACTIVITY_TYPE_VALUES, INTENSITY_LABELS, INTENSITY_VALUES } from "@/lib/health/constants";

export default function AddWorkout() {
  const [type, setType] = useState<string>("gym");
  const [durationMin, setDuration] = useState("");
  const [distanceKm, setDistance] = useState("");
  const [intensity, setIntensity] = useState<string>("moderate");
  const [caloriesBurned, setCalories] = useState("");
  const [notes, setNotes] = useState("");
  return (
    <LogScreen title="Workout" path="/health/activity" saved="Workout saved" body={(w) => workoutPayload({ ...w, type, durationMin, distanceKm, intensity, caloriesBurned, notes })}>
      {(e) => (
        <>
          <Choice label="Type" value={type} options={ACTIVITY_TYPE_VALUES.map((v) => ({ value: v, label: ACTIVITY_TYPE_LABELS[v] }))} onChange={setType} />
          <NumberField integer label="Duration (minutes)" value={durationMin} onChange={setDuration} error={e.durationMin} />
          <NumberField label="Distance (km, optional)" value={distanceKm} onChange={setDistance} error={e.distanceKm} />
          <Choice label="Intensity" value={intensity} options={INTENSITY_VALUES.map((v) => ({ value: v, label: INTENSITY_LABELS[v] }))} onChange={setIntensity} />
          <NumberField integer label="Calories burned (optional, estimated if blank)" value={caloriesBurned} onChange={setCalories} error={e.caloriesBurned} />
          <TextField label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={500} error={e.notes} />
        </>
      )}
    </LogScreen>
  );
}
