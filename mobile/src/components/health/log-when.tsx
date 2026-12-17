import { DateField, TimeField } from "~/components/ui/date-field";

// The date and the optional time of a log, on Android's own pickers. No time means "now"
// (or noon on an earlier day); a time later than now on today is refused here and by the server.
export function LogWhen({ date, time, today, onDate, onTime, errors = {} }: {
  date: string; time: string; today: string; onDate: (v: string) => void; onTime: (v: string) => void; errors?: Record<string, string>;
}) {
  return (
    <>
      <DateField label="Date" value={date} onChange={onDate} max={today} error={errors.logDate} />
      <TimeField label="Time (optional)" value={time} onChange={onTime} date={date} error={errors.time} placeholder="Now" />
    </>
  );
}
