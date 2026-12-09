import { toast } from "sonner";
import { ArchiveIcon, CheckIcon, PauseIcon, RefreshCwIcon } from "lucide-react";

const ICONS = {
  pause: PauseIcon,
  archive: ArchiveIcon,
  refresh: RefreshCwIcon,
  check: CheckIcon,
} as const;

export type ToastUndoIcon = keyof typeof ICONS;

/** Toast com ação "desfazer" (4,6s). `onUndo` dispara no máximo uma vez por toast. */
export function toastUndo(
  message: string,
  opts: { icon?: ToastUndoIcon; onUndo: () => void | Promise<void> },
): string | number {
  const Icon = ICONS[opts.icon ?? "check"];
  let fired = false;
  return toast(message, {
    duration: 4600,
    icon: (
      <span className="mtoast-ico">
        <Icon size={13} strokeWidth={2.4} aria-hidden />
      </span>
    ),
    action: {
      label: "desfazer",
      onClick: () => {
        if (fired) return;
        fired = true;
        void opts.onUndo();
      },
    },
  });
}
