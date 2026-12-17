"use client"

import * as React from "react"
import { ClockIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import {
  clampTime,
  DAY_PERIODS,
  formatTimeValue,
  HOURS_12,
  isChoiceAllowed,
  MINUTES,
  parseTime,
  toTimeValue,
  type TimeParts,
} from "@/lib/time-of-day"
import { usePickerSheet } from "@/hooks/use-picker-sheet"
import { Button } from "@/components/ui/button"
import { PickerSurface } from "@/components/ui/picker-surface"

// The time counterpart of DatePicker: the same trigger and surface (a popover
// on desktop, a bottom sheet on phones), with hour, minute and AM/PM columns.

type TimePickerProps = {
  id?: string
  // Omit to post nothing (the caller sends the value itself).
  name?: string
  defaultValue?: string
  // Controlled mode: pass `value` ("HH:mm" or "") with `onValueChange`.
  value?: string
  onValueChange?: (value: string) => void
  // Inclusive "HH:mm"; later times can't be picked.
  max?: string
  placeholder?: string
  className?: string
  disabled?: boolean
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}

function nowValue() {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
}

function Column<T extends string | number>({
  label,
  options,
  selected,
  format,
  isAllowed,
  onSelect,
  touch,
}: {
  label: string
  options: readonly T[]
  selected: T | undefined
  format: (option: T) => string
  isAllowed: (option: T) => boolean
  onSelect: (option: T) => void
  // Phones: 44px targets and a column that snaps to each value as it's swiped.
  touch: boolean
}) {
  const ref = React.useRef<HTMLDivElement>(null)

  // Centre the selection when the popover opens. Only this column scrolls,
  // so the dialog behind it stays put.
  React.useLayoutEffect(() => {
    const list = ref.current
    const item = list?.querySelector<HTMLElement>("[aria-selected=true]")
    if (!list || !item) return
    list.scrollTop = item.offsetTop - (list.clientHeight - item.offsetHeight) / 2
  }, [])

  function move(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
    if (!step) return
    event.preventDefault()
    const allowed = options.filter(isAllowed)
    if (allowed.length === 0) return
    const index = selected === undefined ? -1 : allowed.indexOf(selected)
    const next = allowed[(index + step + allowed.length) % allowed.length]
    onSelect(next)
    const item = ref.current?.querySelector<HTMLElement>(`[data-value="${next}"]`)
    item?.focus()
  }

  const focusable = selected !== undefined && isAllowed(selected) ? selected : options.find(isAllowed)

  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      onKeyDown={move}
      className={cn(
        "relative flex h-56 flex-col gap-1 overflow-y-auto overscroll-contain px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        touch && "h-64 touch-pan-y snap-y snap-mandatory"
      )}
    >
      {options.map((option) => (
        <Button
          key={option}
          type="button"
          variant="ghost"
          size="icon"
          role="option"
          data-value={option}
          aria-selected={option === selected}
          tabIndex={option === focusable ? 0 : -1}
          disabled={!isAllowed(option)}
          onClick={() => onSelect(option)}
          className={cn(
            "size-9 shrink-0 rounded-full font-normal tabular-nums",
            touch && "size-11 snap-center text-base",
            option === selected &&
              "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
          )}
        >
          {format(option)}
        </Button>
      ))}
    </div>
  )
}

function TimePicker({
  id,
  name,
  defaultValue,
  value,
  onValueChange,
  max,
  placeholder = "Pick a time",
  className,
  disabled,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: TimePickerProps) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultValue ?? "")
  const current = value ?? uncontrolled
  const parts = parseTime(current)
  const [open, setOpen] = React.useState(false)
  const touch = usePickerSheet()

  const setTime = (next: string) => {
    if (value === undefined) setUncontrolled(next)
    onValueChange?.(next)
  }

  // What a column changes when nothing is picked yet: the latest allowed
  // time, else now.
  const base = parts ?? parseTime(max ?? nowValue())!
  const choose = (change: Partial<TimeParts>) =>
    setTime(clampTime({ ...base, ...change }, max))

  return (
    <>
      {name ? <input type="hidden" name={name} value={current} /> : null}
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
              "w-full justify-start text-left font-normal tabular-nums",
              !parts && "text-muted-foreground",
              className
            )}
          />
        }
        triggerContent={
          <>
            <ClockIcon className="size-4" />
            {parts ? formatTimeValue(current) : placeholder}
          </>
        }
      >
        <div className={cn("flex justify-center gap-1 p-2", touch && "gap-4")}>
          <Column
            label="Hour"
            options={HOURS_12}
            selected={parts?.hour}
            format={(hour) => String(hour).padStart(2, "0")}
            isAllowed={(hour) => isChoiceAllowed({ ...base, hour }, "hour", max)}
            onSelect={(hour) => choose({ hour })}
            touch={touch}
          />
          <Column
            label="Minute"
            options={MINUTES}
            selected={parts?.minute}
            format={(minute) => String(minute).padStart(2, "0")}
            isAllowed={(minute) => isChoiceAllowed({ ...base, minute }, "minute", max)}
            onSelect={(minute) => choose({ minute })}
            touch={touch}
          />
          <Column
            label="AM or PM"
            options={DAY_PERIODS}
            selected={parts?.period}
            format={(period) => period}
            isAllowed={(period) => isChoiceAllowed({ ...base, period }, "period", max)}
            onSelect={(period) => choose({ period })}
            touch={touch}
          />
        </div>
        <div className="flex items-center justify-between border-t p-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              const now = parseTime(nowValue())!
              setTime(clampTime(now, max && max < toTimeValue(now) ? max : undefined))
              setOpen(false)
            }}
          >
            Now
          </Button>
          <Button type="button" size="sm" onClick={() => setOpen(false)}>
            Done
          </Button>
        </div>
      </PickerSurface>
    </>
  )
}

export { TimePicker }
