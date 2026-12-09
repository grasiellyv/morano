"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <span className="mtoast-ico"><CircleCheckIcon className="size-3.5" /></span>
        ),
        info: (
          <span className="mtoast-ico"><InfoIcon className="size-3.5" /></span>
        ),
        warning: (
          <span className="mtoast-ico"><TriangleAlertIcon className="size-3.5" /></span>
        ),
        error: (
          <span className="mtoast-ico"><OctagonXIcon className="size-3.5" /></span>
        ),
        loading: (
          <span className="mtoast-ico"><Loader2Icon className="size-3.5 animate-spin" /></span>
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "mtoast",
          icon: "mtoast-icon",
          actionButton: "mtoast-undo",
          title: "mtoast-title",
          error: "mtoast-error",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
