import { describe, it, expect, vi, beforeEach } from "vitest";
import { toast } from "sonner";
import { CheckIcon, PauseIcon } from "lucide-react";
import { toastUndo } from "./toast-undo";

vi.mock("sonner", () => ({ toast: vi.fn(() => "id-1") }));

type Opts = {
  duration: number;
  icon: React.ReactElement<{ className?: string; children?: React.ReactNode }>;
  action: { label: string; onClick: () => void };
};
const lastCall = () => {
  const c = vi.mocked(toast).mock.calls.at(-1)!;
  return { message: c[0], opts: c[1] as unknown as Opts };
};

describe("toastUndo", () => {
  beforeEach(() => vi.mocked(toast).mockClear());

  it("chama toast com 4600ms e ação 'desfazer'", () => {
    const id = toastUndo("x", { onUndo: vi.fn() });
    const { message, opts } = lastCall();
    expect(message).toBe("x");
    expect(opts.duration).toBe(4600);
    expect(opts.action.label).toBe("desfazer");
    expect(opts.icon.props.className).toBe("mtoast-ico");
    expect(id).toBe("id-1");
  });

  it("dispara onUndo no máximo uma vez por toast", () => {
    const onUndo = vi.fn();
    toastUndo("x", { onUndo });
    const { opts } = lastCall();
    opts.action.onClick();
    opts.action.onClick();
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("usa check por padrão e aceita ícone explícito", () => {
    toastUndo("a", { onUndo: vi.fn() });
    const def = lastCall().opts.icon.props.children as React.ReactElement;
    toastUndo("b", { icon: "pause", onUndo: vi.fn() });
    const paused = lastCall().opts.icon.props.children as React.ReactElement;
    expect(def.type).toBe(CheckIcon);
    expect(paused.type).toBe(PauseIcon);
  });
});
