import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MissionFilter } from "./mission-filter";

describe("MissionFilter", () => {
  it("mostra os 5 chips (Tudo + 4 missões) com contador e marca o ativo", () => {
    render(<MissionFilter counts={{ abastecimento: 2, mes: 0, semana: 1, ocasiao: 0 }} totalCount={3} value="semana" onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: /tudo/i })).toHaveTextContent("3");
    expect(screen.getByRole("button", { name: /semanal/i })).toHaveAttribute("data-on", "1");
  });

  it("chama onChange(null) ao clicar no chip já ativo (alternar)", async () => {
    const onChange = vi.fn();
    render(<MissionFilter counts={{ abastecimento: 1, mes: 0, semana: 0, ocasiao: 0 }} totalCount={1} value="abastecimento" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /abastecimento/i }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("mostra as 4 missões sempre, mesmo com contagem 0, na ordem fixa", () => {
    render(<MissionFilter counts={{ abastecimento: 0, mes: 0, semana: 0, ocasiao: 0 }} totalCount={0} value={null} onChange={vi.fn()} />);
    const labels = screen.getAllByRole("button").map(b => b.textContent ?? "");
    expect(labels).toHaveLength(5);
    expect(labels[0]).toMatch(/tudo/i);
    expect(labels[1]).toMatch(/abastecimento/i);
    expect(labels[2]).toMatch(/do mês/i);
    expect(labels[3]).toMatch(/semanal/i);
    expect(labels[4]).toMatch(/ocasião/i);
  });

  it("chama onChange(missão) ao clicar num chip inativo", async () => {
    const onChange = vi.fn();
    render(<MissionFilter counts={{ abastecimento: 1, mes: 2, semana: 0, ocasiao: 0 }} totalCount={3} value={null} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /do mês/i }));
    expect(onChange).toHaveBeenCalledWith("mes");
  });

  it("chip Tudo chama onChange(null)", async () => {
    const onChange = vi.fn();
    render(<MissionFilter counts={{ abastecimento: 1, mes: 0, semana: 0, ocasiao: 0 }} totalCount={1} value="abastecimento" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /tudo/i }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("renderiza o contador como badge (.mcnt) em cada chip e a cor da missão via --dot", () => {
    const { container } = render(<MissionFilter counts={{ abastecimento: 4, mes: 0, semana: 0, ocasiao: 0 }} totalCount={4} value={null} onChange={vi.fn()} />);
    const badges = container.querySelectorAll(".mchip .mcnt");
    expect(badges).toHaveLength(5);
    expect(badges[1]).toHaveTextContent("4");
    const dot = container.querySelector(".mchip .dt");
    expect(dot?.parentElement?.style.getPropertyValue("--dot")).toBe("#D9A81C");
  });

  it("marca Tudo como ativo quando value é null", () => {
    render(<MissionFilter counts={{ abastecimento: 0, mes: 0, semana: 0, ocasiao: 0 }} totalCount={0} value={null} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: /tudo/i })).toHaveAttribute("data-on", "1");
    expect(within(screen.getByRole("group")).getAllByRole("button").filter(b => b.getAttribute("data-on") === "1")).toHaveLength(1);
  });
});
