"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const switchVariants = cva(
  "peer inline-flex shrink-0 cursor-pointer items-center rounded-4xl border border-transparent bg-input shadow-xs outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-checked:bg-primary dark:bg-input/60",
  {
    variants: {
      size: {
        default: "h-5 w-9 p-0.5",
        sm: "h-4 w-7 p-0.5",
      },
    },
    defaultVariants: { size: "default" },
  }
)

const thumbVariants = cva(
  "pointer-events-none block rounded-full bg-background shadow-sm ring-0 transition-transform data-checked:translate-x-[calc(100%-1px)] dark:bg-foreground",
  {
    variants: {
      size: {
        default: "size-4",
        sm: "size-3",
      },
    },
    defaultVariants: { size: "default" },
  }
)

function Switch({
  className,
  size,
  ...props
}: SwitchPrimitive.Root.Props & VariantProps<typeof switchVariants>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(switchVariants({ size }), className)}
      {...props}
    >
      <SwitchPrimitive.Thumb data-slot="switch-thumb" className={cn(thumbVariants({ size }))} />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
