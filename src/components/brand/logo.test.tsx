import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Logo } from "./logo";

afterEach(cleanup);

describe("Logo", () => {
  it("expõe MORANO como imagem com o texto morano e a marca de névoa", () => {
    render(<Logo />);
    const logo = screen.getByRole("img", { name: "MORANO" });
    expect(logo).toBeInTheDocument();
    expect(logo.textContent).toContain("morano");
    expect(logo.querySelectorAll("i").length).toBe(3); // os 3 círculos da FogMark
  });
});
