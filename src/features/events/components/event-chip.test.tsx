import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EventChip } from "./event-chip";
import type { Event } from "@/features/events/queries";

const base: Event = {
  id: "e1", home_id: "h1", title: "Teste", event_type: "visita", start_date: "2026-11-23",
  end_date: null, start_time: "22:00:00", end_time: null, description: null, created_at: "",
};

describe("EventChip", () => {
  it("mostra o horário sem segundos", () => {
    render(<EventChip event={base} />);
    expect(screen.getByText("22:00")).toBeInTheDocument();
    expect(screen.queryByText("22:00:00")).toBeNull();
  });

  it("sem horário não mostra nada de hora", () => {
    const { container } = render(<EventChip event={{ ...base, start_time: null }} />);
    expect(container.textContent).not.toMatch(/\d{2}:\d{2}|null/);
  });

  it("selo Evento só aparece quando pedido", () => {
    const { rerender } = render(<EventChip event={base} />);
    expect(screen.queryByText("Evento")).toBeNull();
    rerender(<EventChip event={base} showKindTag />);
    expect(screen.getByText("Evento")).toBeInTheDocument();
  });
  it.each([
    ["aniversario", "ev-tone-rose"],
    ["visita", "ev-tone-butter"],
    ["consulta_medica", "ev-tone-sky"],
    ["outros", "ev-tone-wash"],
  ] as const)("tipo %s usa o tom %s", (event_type, tone) => {
    const { container } = render(<EventChip event={{ ...base, event_type }} />);
    expect(container.firstElementChild).toHaveClass("ev-chip", tone);
  });

  it("compacto usa ev-chip-compact com title do tipo", () => {
    const { container } = render(<EventChip event={{ ...base, event_type: "aniversario", title: "Bolo" }} compact />);
    const el = container.querySelector(".ev-chip-compact");
    expect(el).not.toBeNull();
    expect(el).toHaveAttribute("title", "Aniversário: Bolo");
  });

  it("nenhum elemento tem style inline com cor", () => {
    const { container, unmount } = render(<EventChip event={base} showKindTag />);
    expect(container.querySelector("[style]")).toBeNull();
    unmount();
    const c = render(<EventChip event={base} compact />);
    expect(c.container.querySelector("[style]")).toBeNull();
  });
});
