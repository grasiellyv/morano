import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MissionHead } from "./mission-head";

describe("MissionHead", () => {
  it("mostra o rótulo da missão em maiúsculas e o contador", () => {
    render(<MissionHead mission="mes" count={5} />);
    expect(screen.getByText("Do mês")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
  });
});
