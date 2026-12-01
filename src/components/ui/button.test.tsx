import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("variant default usa .btn-dark", () => {
    render(<Button>Salvar</Button>);
    expect(screen.getByRole("button", { name: "Salvar" })).toHaveClass("btn", "btn-dark");
  });

  it("variant add usa .btn-pink (decisão: ações de adicionar usam magenta)", () => {
    render(<Button variant="add">Adicionar</Button>);
    expect(screen.getByRole("button", { name: "Adicionar" })).toHaveClass("btn", "btn-pink");
  });

  it("variant outline usa .btn-line", () => {
    render(<Button variant="outline">Cancelar</Button>);
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveClass("btn", "btn-line");
  });

  it("variant ghost usa .btn-ghost", () => {
    render(<Button variant="ghost">Fechar</Button>);
    expect(screen.getByRole("button", { name: "Fechar" })).toHaveClass("btn", "btn-ghost");
  });

  it("variant destructive usa .btn-destructive", () => {
    render(<Button variant="destructive">Excluir</Button>);
    expect(screen.getByRole("button", { name: "Excluir" })).toHaveClass("btn", "btn-destructive");
  });

  it("size sm usa .btn-sm", () => {
    render(<Button size="sm">x</Button>);
    expect(screen.getByRole("button", { name: "x" })).toHaveClass("btn-sm");
  });

  it("size icon usa .ibtn, sem nenhuma classe do variant (default) junto", () => {
    render(<Button size="icon" aria-label="ícone">*</Button>);
    const btn = screen.getByRole("button", { name: "ícone" });
    expect(btn).toHaveClass("ibtn");
    expect(btn).not.toHaveClass("btn");
    expect(btn).not.toHaveClass("btn-dark");
  });

  it("variant ghost + size icon usa somente .ibtn (sem .btn nem .btn-ghost) — combinação real de shopping-item-row.tsx", () => {
    render(
      <Button variant="ghost" size="icon" aria-label="Mais opções">
        *
      </Button>
    );
    const btn = screen.getByRole("button", { name: "Mais opções" });
    expect(btn).toHaveClass("ibtn");
    expect(btn).not.toHaveClass("btn");
    expect(btn).not.toHaveClass("btn-ghost");
  });

  it("secondary continua renderizando sem lançar (sem classe .btn-* dedicada, usa .btn base)", () => {
    render(<Button variant="secondary">Ver mais</Button>);
    expect(screen.getByRole("button", { name: "Ver mais" })).toHaveClass("btn");
  });
});
