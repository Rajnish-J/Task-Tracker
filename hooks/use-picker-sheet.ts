import * as React from "react"

// Phones and touch-only screens: below the md breakpoint, or a device whose
// main pointer is a finger. Date and time pickers open in a bottom sheet there
// instead of an anchored popover (see components/ui/picker-surface.tsx).
const PICKER_SHEET_QUERY = "(max-width: 767px), (hover: none) and (pointer: coarse)"

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(PICKER_SHEET_QUERY)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

// The server (and hydration) always sees false, like useIsMobile, so the first
// client render matches the server's.
export function usePickerSheet() {
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PICKER_SHEET_QUERY).matches,
    () => false
  )
}
