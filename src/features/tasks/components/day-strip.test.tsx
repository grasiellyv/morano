import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { DayStrip } from "./day-strip";

const weekDates = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];
const props = {
  weekDates,
  selectedDate: "2026-12-09",
  currentDate: "2026-12-10",
  hrefForDay: (d: string) => `/rotina?date=${d}`,
  prevHref: "/rotina?date=2026-12-02",
  nextHref: "/rotina?date=2026-12-16",
};

describe("DayStrip", () => {
  it("mostra os sete dias como links, com o dia aberto marcado", () => {
    render(<DayStrip {...props} />);
    const selected = screen.getByRole("link", { name: "Qua, 9" });
    expect(selected.getAttribute("aria-current")).toBe("date");
    expect(selected.getAttribute("href")).toBe("/rotina?date=2026-12-09");
    expect(screen.getByRole("link", { name: "Seg, 7" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "Qui, 10 (hoje)" })).toBeTruthy();
    expect(screen.getAllByRole("link")).toHaveLength(9);
  });

  it("vai para a semana anterior e para a próxima", () => {
    render(<DayStrip {...props} />);
    expect(screen.getByRole("link", { name: "Semana anterior" }).getAttribute("href")).toBe(props.prevHref);
    expect(screen.getByRole("link", { name: "Próxima semana" }).getAttribute("href")).toBe(props.nextHref);
  });
});
