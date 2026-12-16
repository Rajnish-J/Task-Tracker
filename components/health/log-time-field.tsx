"use client";

import * as React from "react";

import { TimePicker } from "@/components/ui/time-picker";
import { timeOfDayIn } from "@/lib/health/dates";
import { FUTURE_TIME_MESSAGE } from "@/lib/health/log-time";

// When a drink or meal happened (spec 11 HT-FIX-01). The field starts at the
// current time. Left alone on today it sends nothing, so the server stamps the
// moment of saving; once changed, or on a past day, it sends the time shown.

export function currentTimeOfDay(): string {
  return timeOfDayIn(new Date());
}

export type LogTimeState = {
  time: string;
  touched: boolean;
  setTime: (value: string) => void;
  // Call when the dialog opens: back to the current time, untouched.
  reset: (initial?: string) => void;
};

export function useLogTime(): LogTimeState {
  const [time, setTimeState] = React.useState(currentTimeOfDay);
  const [touched, setTouched] = React.useState(false);
  return {
    time,
    touched,
    setTime: (value) => {
      setTimeState(value);
      setTouched(true);
    },
    reset: (initial) => {
      setTimeState(initial ?? currentTimeOfDay());
      setTouched(Boolean(initial));
    },
  };
}

// The "HH:mm" to send for `logDate`, or undefined for "now".
export function logTimeToSend(state: Pick<LogTimeState, "time" | "touched">, logDate: string, today: string): string | undefined {
  if (!state.time) return undefined;
  return state.touched || logDate !== today ? state.time : undefined;
}

// A client-side copy of the server's "not in the future" rule, for an instant
// error message. The server check (lib/health/log-time.ts) is the real one.
export function logTimeIssue(time: string | undefined, logDate: string, today: string): string | undefined {
  if (!time || logDate !== today) return undefined;
  return time > currentTimeOfDay() ? FUTURE_TIME_MESSAGE : undefined;
}

export function LogTimeField({
  id,
  value,
  onChange,
  error,
  isToday,
  className,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  // On today, times that haven't happened yet can't be picked.
  isToday: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-medium">
        Time
      </label>
      <TimePicker
        id={id}
        value={value}
        onValueChange={onChange}
        max={isToday ? currentTimeOfDay() : undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className="mt-1.5"
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
