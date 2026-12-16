"use client";

import * as React from "react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  birthYears,
  clampDobParts,
  dobDayCount,
  joinDobParts,
  splitIsoDate,
  type DobParts,
} from "@/lib/health/date-of-birth";
import { cn } from "@/lib/utils";

// Date of birth as three plain selects, Day / Month / Year (spec 11 HT-FIX-03).
// A popover calendar makes you page back years to reach a birthday; three
// selects reach any date in three picks, by tap or keyboard. The value is the
// same "YYYY-MM-DD" a date input sends, or "" until all three are chosen, and
// is posted through a hidden input named `name`.

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function DateOfBirthField({
  id,
  name,
  today,
  value: valueProp,
  defaultValue,
  onValueChange,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  className,
}: {
  // The Day select gets this id, so a <label htmlFor> focuses it.
  id: string;
  name: string;
  today: string;
  // Controlled: "YYYY-MM-DD" or "". Otherwise pass defaultValue.
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  className?: string;
}) {
  const [parts, setParts] = React.useState<DobParts>(() => splitIsoDate(valueProp ?? defaultValue));
  // Follow a controlled value set from outside (e.g. the form resetting),
  // without wiping a half-picked date that still emits "".
  const [seen, setSeen] = React.useState(valueProp);
  if (valueProp !== seen) {
    setSeen(valueProp);
    if (valueProp !== joinDobParts(parts)) setParts(splitIsoDate(valueProp));
  }

  function update(patch: Partial<DobParts>) {
    const next = clampDobParts({ ...parts, ...patch });
    setParts(next);
    const joined = joinDobParts(next);
    setSeen(valueProp === undefined ? undefined : joined);
    onValueChange?.(joined);
  }

  const dayCount = dobDayCount(parts);
  const days = Array.from({ length: dayCount }, (_, index) => String(index + 1));
  const years = birthYears(today).map(String);
  const triggerProps = {
    "aria-invalid": ariaInvalid || undefined,
    "aria-describedby": ariaDescribedBy,
    className: "w-full",
  };

  return (
    <div role="group" aria-label="Date of birth" className={cn("grid grid-cols-[5rem_1fr_6rem] gap-2", className)}>
      <input type="hidden" name={name} value={joinDobParts(parts)} />
      <Select value={parts.day || null} onValueChange={(next) => next && update({ day: String(next) })}>
        <SelectTrigger id={id} aria-label="Day" {...triggerProps}>
          <SelectValue placeholder="Day" />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {days.map((day) => (
            <SelectItem key={day} value={day}>
              {day}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={parts.month || null}
        items={MONTHS.map((label, index) => ({ label, value: String(index + 1) }))}
        onValueChange={(next) => next && update({ month: String(next) })}
      >
        <SelectTrigger aria-label="Month" {...triggerProps}>
          <SelectValue placeholder="Month" />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {MONTHS.map((label, index) => (
            <SelectItem key={label} value={String(index + 1)}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={parts.year || null} onValueChange={(next) => next && update({ year: String(next) })}>
        <SelectTrigger aria-label="Year" {...triggerProps}>
          <SelectValue placeholder="Year" />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {years.map((year) => (
            <SelectItem key={year} value={year}>
              {year}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
