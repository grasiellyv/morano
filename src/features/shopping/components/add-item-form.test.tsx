import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/shopping/actions", () => ({ addItem: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

import { AddItemForm } from "./add-item-form";

const categories = [
  { id: "cat-ali", home_id: "h", name: "Alimentação", icon: "apple", sort_order: 0, default_slug: "alimentacao" },
  { id: "cat-lim", home_id: "h", name: "Limpeza", icon: "spray-can", sort_order: 1, default_slug: "limpeza" },
];
const sources = { categories, home: [{ name: "Leite", category_id: "cat-ali", unit: "l" }] };

describe("AddItemForm — autocomplete", () => {
  it("escolher uma sugestão preenche nome, categoria e unidade", async () => {
    const user = userEvent.setup();
    render(<AddItemForm categories={categories} rooms={[]} sources={sources} />);
    await user.type(screen.getByLabelText("Nome do produto"), "lei");
    await user.click(await screen.findByRole("option", { name: /^Leite\s?Já usado em casa$/ }));
    expect(screen.getByLabelText("Nome do produto")).toHaveValue("Leite");
    expect(screen.getByLabelText("Unidade")).toHaveValue("l");
    expect(screen.getByRole("radio", { name: /Alimentação/ })).toHaveAttribute("aria-checked", "true");
  });

  it("acha o produto sem acento (regressão: acucar → Açúcar)", async () => {
    const user = userEvent.setup();
    render(<AddItemForm categories={categories} rooms={[]} sources={{ categories, home: [] }} />);
    await user.type(screen.getByLabelText("Nome do produto"), "acucar");
    expect(await screen.findByRole("option", { name: "Açúcar" })).toBeInTheDocument();
  });
});

describe("AddItemForm — missão", () => {
  it("Abastecimento vem pré-selecionada e o form envia mission=abastecimento por padrão", () => {
    const { container } = render(<AddItemForm categories={[]} rooms={[]} sources={{ categories: [], home: [] }} />);
    expect(screen.getByRole("radio", { name: /abastecimento/i })).toHaveAttribute("aria-checked", "true");
    expect(container.querySelector('input[name="mission"]')).toHaveValue("abastecimento");
  });

  it("trocar para Do mês atualiza a frase de apoio", async () => {
    render(<AddItemForm categories={[]} rooms={[]} sources={{ categories: [], home: [] }} />);
    await userEvent.click(screen.getByRole("radio", { name: /do mês/i }));
    expect(screen.getByText(/a compra grande, uma vez por mês/)).toBeInTheDocument();
  });

  it("não existe mais a opção Nenhuma no grupo de missão", () => {
    render(<AddItemForm categories={[]} rooms={[]} sources={{ categories: [], home: [] }} />);
    const missionGroup = screen.getByRole("radiogroup", { name: /missão/i });
    expect(within(missionGroup).queryAllByRole("radio", { name: /^nenhuma$/i })).toHaveLength(0);
    expect(within(missionGroup).getAllByRole("radio")).toHaveLength(4);
  });

  it("clicar em outra pill troca a seleção (só a pill clicada fica aria-checked=true) e o campo mission enviado reflete a seleção", async () => {
    const { container } = render(<AddItemForm categories={[]} rooms={[]} sources={{ categories: [], home: [] }} />);
    await userEvent.click(screen.getByRole("radio", { name: /semanal/i }));
    expect(screen.getByRole("radio", { name: /semanal/i })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: /abastecimento/i })).toHaveAttribute("aria-checked", "false");
    expect(container.querySelector('input[name="mission"]')).toHaveValue("semana");
  });
});
