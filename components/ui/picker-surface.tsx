"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { usePickerSheet } from "@/hooks/use-picker-sheet"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"

// Where a date or time picker opens. On desktop: an anchored popover, as
// before. On phones and touch screens: a bottom sheet.
//
// Why: an anchored popover is portalled outside the dialog that opened it,
// and the calendar's month/year select is portalled again. Under touch, Base
// UI skips the scroll lock for touch-opened popups and dismisses them on
// swipes it reads as outside presses, and the anchor can sit where the popup
// has no room. The result on phones was pickers that closed early, columns
// that wouldn't scroll, dropdowns that failed and popups opening off-screen.
// A bottom sheet is a nested modal dialog: the picker lives inside its own
// DOM, it owns focus, scrolling and dismissal, and it always fits the screen.

type PickerSurfaceProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  // The trigger element (a Button), and what it shows.
  trigger: React.ReactElement
  triggerContent: React.ReactNode
  // Names the sheet on phones, e.g. "Pick a date".
  title: string
  children: React.ReactNode
  align?: "start" | "center" | "end"
  popoverClassName?: string
}

function PickerSurface({
  open,
  onOpenChange,
  trigger,
  triggerContent,
  title,
  children,
  align = "center",
  popoverClassName,
}: PickerSurfaceProps) {
  const asSheet = usePickerSheet()

  if (asSheet) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger render={trigger}>{triggerContent}</SheetTrigger>
        <SheetContent
          side="bottom"
          className="max-h-[85svh] gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
        >
          <SheetHeader className="pr-12 pb-2">
            <SheetTitle>{title}</SheetTitle>
          </SheetHeader>
          <ScrollArea className="min-h-0 flex-1" viewportClassName="max-h-[70svh]">
            <div className="px-2 pb-4">{children}</div>
          </ScrollArea>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={trigger}>{triggerContent}</PopoverTrigger>
      <PopoverContent align={align} className={cn("w-auto p-0", popoverClassName)}>
        {children}
      </PopoverContent>
    </Popover>
  )
}

export { PickerSurface }
