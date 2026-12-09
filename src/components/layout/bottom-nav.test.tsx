import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
const prefetch = vi.fn();
let pathname = "/inicio";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push, prefetch }),
}));

import { BottomNav } from "./bottom-nav";

describe("BottomNav", () => {
  beforeEach(() => {
    push.mockClear();
    prefetch.mockClear();
  });

  it("renderiza as 5 abas: Início, Rotina, Compras, Casa, Perfil (sem Manutenção)", () => {
    pathname = "/inicio";
    render(<BottomNav />);
    for (const label of ["Início", "Rotina", "Compras", "Casa", "Perfil"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByText("Manutenção")).not.toBeInTheDocument();
  });

  it("marca Casa como ativa quando a rota é /manutencao", () => {
    pathname = "/manutencao";
    render(<BottomNav />);
    expect(screen.getByText("Casa").closest("button")).toHaveAttribute("data-on", "1");
  });

  it("navega para /perfil ao clicar na aba Perfil", async () => {
    pathname = "/inicio";
    render(<BottomNav />);
    await userEvent.setup().click(screen.getByText("Perfil"));
    expect(push).toHaveBeenCalledWith("/perfil");
  });

  it("não marca nenhuma aba como ativa em rota sem correspondência (/notificacoes)", () => {
    pathname = "/notificacoes";
    render(<BottomNav />);
    for (const label of ["Início", "Rotina", "Compras", "Casa", "Perfil"]) {
      expect(screen.getByText(label).closest("button")).toHaveAttribute("data-on", "0");
    }
  });
});
