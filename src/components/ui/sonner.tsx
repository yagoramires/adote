"use client"

import { CheckCircle, Info, Warning, XCircle, CircleNotch } from "@phosphor-icons/react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = (props: ToasterProps) => (
  <Sonner
    theme="light"
    className="toaster group"
    icons={{
      success: <CheckCircle weight="duotone" className="size-5 text-folha" />,
      info: <Info weight="duotone" className="size-5" />,
      warning: <Warning weight="duotone" className="size-5 text-caramelo-escuro" />,
      error: <XCircle weight="duotone" className="size-5 text-destructive" />,
      loading: <CircleNotch className="size-5 animate-spin" />,
    }}
    style={
      {
        "--normal-bg": "var(--popover)",
        "--normal-text": "var(--popover-foreground)",
        "--normal-border": "var(--border)",
        "--border-radius": "1.25rem",
      } as React.CSSProperties
    }
    {...props}
  />
)

export { Toaster }
