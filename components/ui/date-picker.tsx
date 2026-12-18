"use client"

import * as React from "react"
import { format } from "date-fns"
import { CalendarIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { usePickerSheet } from "@/hooks/use-picker-sheet"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { PickerSurface } from "@/components/ui/picker-surface"

function parseDateValue(value?: string) {
  if (!value) return undefined
  const [year, month, day] = value.split("-").map(Number)
  if (!year || !month || !day) return undefined
  return new Date(year, month - 1, day)
}

function toFieldValue(date?: Date) {
  if (!date) return ""
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

type DatePickerProps = {
  id?: string
  name: string
  defaultValue?: string
  // Controlled mode: pass `value` (YYYY-MM-DD or "") with `onValueChange`.
  value?: string
  onValueChange?: (value: string) => void
  // Inclusive YYYY-MM-DD bounds; days outside them can't be picked.
  min?: string
  max?: string
  // "dropdown" adds month/year selects (e.g. for a date of birth).
  captionLayout?: "label" | "dropdown"
  placeholder?: string
  className?: string
  disabled?: boolean
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}

function DatePicker({
  id,
  name,
  defaultValue,
  value,
  onValueChange,
  min,
  max,
  captionLayout = "label",
  placeholder = "Pick a date",
  className,
  disabled,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: DatePickerProps) {
  const [uncontrolled, setUncontrolled] = React.useState<Date | undefined>(() =>
    parseDateValue(defaultValue)
  )
  const controlled = value !== undefined
  const date = controlled ? parseDateValue(value) : uncontrolled
  const setDate = (next: Date | undefined) => {
    if (!controlled) setUncontrolled(next)
    onValueChange?.(toFieldValue(next))
  }
  const [open, setOpen] = React.useState(false)
  const asSheet = usePickerSheet()
  const minDate = parseDateValue(min)
  const maxDate = parseDateValue(max)
  const disabledDays = [
    ...(minDate ? [{ before: minDate }] : []),
    ...(maxDate ? [{ after: maxDate }] : []),
  ]

  return (
    <>
      <input type="hidden" name={name} value={toFieldValue(date)} />
      <PickerSurface
        open={open}
        onOpenChange={setOpen}
        title={placeholder}
        trigger={
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-invalid={ariaInvalid || undefined}
            aria-describedby={ariaDescribedBy}
            className={cn(
              "w-full justify-start text-left font-normal",
              !date && "text-muted-foreground",
              className
            )}
          />
        }
        triggerContent={
          <>
            <CalendarIcon className="size-4" />
            {date ? format(date, "PPP") : placeholder}
          </>
        }
      >
        <Calendar
          mode="single"
          selected={date}
          defaultMonth={date ?? maxDate}
          captionLayout={captionLayout}
          startMonth={minDate}
          endMonth={maxDate}
          disabled={disabledDays.length > 0 ? disabledDays : undefined}
          onSelect={(selected) => {
            setDate(selected)
            setOpen(false)
          }}
          // Phones: bigger day cells, centred in the sheet.
          className={cn(asSheet && "mx-auto [--cell-size:--spacing(10)]")}
          autoFocus
        />
      </PickerSurface>
    </>
  )
}

export { DatePicker }
