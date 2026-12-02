import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MissionSummary } from "./mission-summary";

describe("MissionSummary", () => {
  it("estado Tudo mostra allLabel sem ponto", () => {
    render(<MissionSummary value={null} allLabel="4 missões · 10 itens pendentes" countForValue={10} />);
    expect(screen.getByText("4 missões · 10 itens pendentes")).toBeInTheDocument();
  });
  it("estado filtrado mostra o hint da missão e o contador à direita", () => {
    render(<MissionSummary value="abastecimento" allLabel="—" countForValue={3} />);
    expect(screen.getByText(/repõe o que está acabando dentro de casa/)).toBeInTheDocument();
    expect(screen.getByText("3 pend.")).toBeInTheDocument();
  });
  it("não inventa a cláusula {when}: o texto filtrado é só o hint", () => {
    const { container } = render(<MissionSummary value="semana" allLabel="—" countForValue={1} />);
    expect(container).toHaveTextContent("o que não dura a semana: pão, fruta, leite");
    expect(container).not.toHaveTextContent("·");
  });
});
