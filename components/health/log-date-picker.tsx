import * as React from "react";

import { DatePicker } from "@/components/ui/date-picker";
import { HEALTH_LIMITS } from "@/lib/health/constants";
import { addYearsIso } from "@/lib/health/dates";

// The date field of every health log: month and year dropdowns, limited to the
// dates a log may use (today and the allowed years back).

export function LogDatePicker({
  today,
  ...props
}: Omit<React.ComponentProps<typeof DatePicker>, "min" | "max" | "captionLayout" | "name"> & { today: string }) {
  return (
    <DatePicker
      {...props}
      name="logDate"
      captionLayout="dropdown"
      min={addYearsIso(today, -HEALTH_LIMITS.logDateMaxYearsBack)}
      max={today}
    />
  );
}
