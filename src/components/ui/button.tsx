import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

// Generic, skin-independent behavior that every variant/size combination needs
// regardless of which `.btn-*`/`.ibtn` visual class ends up applied — including
// `link` (no `.btn` base at all) and the `icon*` sizes (`.ibtn`/`.ibtn-plain`, which
// carry no focus/disabled treatment of their own). This is deliberately NOT the old
// Tailwind base string: pieces like `border border-transparent`, `rounded-lg`,
// `bg-clip-padding`, `text-sm font-medium` and `transition-all` belonged to the old
// visual system and actively fight the new classes' own padding/radius/background/
// transition, so they're left out on purpose.
//   - icon sizing/behavior: unsized `lucide-react` icons default to 24px; without
//     this every icon inside a Button would render larger than before.
//   - focus-visible ring: via `ring` (box-shadow), not `border-ring`, since most
//     `.btn-*` classes don't render a border for a color change to show against.
//   - disabled affordance: Tailwind's `disabled:` variant works on the button
//     element itself, so it covers every variant/size — unlike `.btn[disabled]`
//     in design-system.css, which only applies to `.btn`-based variants and does
//     nothing for `link` or the `icon*` sizes.
const BUTTON_BASE =
  "shrink-0 whitespace-nowrap outline-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 focus-visible:ring-3 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"

// Classes per variant (Task 4 mapping table). Kept out of `variants.variant` itself
// (which only declares the valid keys, each mapping to "") and applied instead via
// `compoundVariants` scoped to the non-icon sizes below — `cva`/`clsx` only ever
// *adds* classes, it never removes ones already added, so the only way to make the
// `icon*` sizes drop the variant class entirely is to never let that class be added
// in the first place when `size` is one of the icon sizes.
// NB: adding an 8th variant means touching BOTH maps below — `variants.variant`
// (as `""`, just to declare the key) AND `VARIANT_CLASSES` (the actual class) —
// `cva` only validates against the former, so a variant missing from the latter
// would silently render with no variant class at all.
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

const buttonVariants = cva(BUTTON_BASE, {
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
