import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

// Classes per variant (Task 4 mapping table). Kept out of `variants.variant` itself
// (which only declares the valid keys, each mapping to "") and applied instead via
// `compoundVariants` scoped to the non-icon sizes below — `cva`/`clsx` only ever
// *adds* classes, it never removes ones already added, so the only way to make the
// `icon*` sizes drop the variant class entirely is to never let that class be added
// in the first place when `size` is one of the icon sizes.
const VARIANT_CLASSES = {
  default: "btn btn-dark",
  add: "btn btn-pink",
  outline: "btn btn-line",
  secondary: "btn",
  ghost: "btn btn-ghost",
  destructive: "btn btn-destructive",
  link: "text-[color:var(--magenta)] underline-offset-4 hover:underline",
} as const

const NON_ICON_SIZES = ["default", "lg", "xs", "sm"] as const

const buttonVariants = cva("", {
  variants: {
    variant: {
      default: "",
      add: "",
      outline: "",
      secondary: "",
      ghost: "",
      destructive: "",
      link: "",
    },
    size: {
      default: "",
      lg: "",
      xs: "btn-sm",
      sm: "btn-sm",
      icon: "ibtn",
      "icon-lg": "ibtn",
      "icon-xs": "ibtn-plain",
      "icon-sm": "ibtn-plain",
    },
  },
  compoundVariants: Object.entries(VARIANT_CLASSES).map(([variant, cls]) => ({
    variant: variant as keyof typeof VARIANT_CLASSES,
    size: [...NON_ICON_SIZES],
    class: cls,
  })),
  defaultVariants: {
    variant: "default",
    size: "default",
  },
})

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
