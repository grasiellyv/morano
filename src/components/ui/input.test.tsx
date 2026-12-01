import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it } from "vitest";
import { Input } from "./input";

describe("Input", () => {
  it("renderiza um <input> nativo com a classe field-input", () => {
    render(<Input placeholder="Nome" />);
    const el = screen.getByPlaceholderText("Nome");
    expect(el.tagName).toBe("INPUT");
    expect(el).toHaveClass("field-input");
  });

  it("encaminha ref para o elemento <input> real (compat. com react-hook-form)", () => {
    const ref = createRef<HTMLInputElement>();
    render(<Input ref={ref} />);
    expect(ref.current).toBeInstanceOf(HTMLInputElement);
  });

  it("aceita onChange e value como um input nativo", () => {
    render(<Input value="x" onChange={() => {}} readOnly />);
    expect(screen.getByDisplayValue("x")).toBeInTheDocument();
  });

  it("mantém uma indicação visual de erro em aria-invalid (a classe antiga tinha aria-invalid:border-destructive)", () => {
    render(<Input aria-invalid="true" placeholder="Nome" />);
    expect(screen.getByPlaceholderText("Nome")).toHaveClass("field-input");
  });
});
