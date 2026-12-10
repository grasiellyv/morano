import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const loadProductSources = vi.fn();
vi.mock("@/features/shopping/actions-suggest", () => ({ loadProductSources: (...a: unknown[]) => loadProductSources(...a) }));
vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
}));

import { EventItemsField } from "./event-items-field";
import { resetProductSourcesCache } from "@/features/shopping/use-product-sources";
import type { SuggestionSources } from "@/features/shopping/suggest";

const sources: SuggestionSources = {
  home: [{ name: "Leite", category_id: "11111111-1111-4111-8111-111111111111", unit: "l" }],
  categories: [{ id: "11111111-1111-4111-8111-111111111111", default_slug: "alimentacao" }],
};

function hiddenItems(): unknown[] {
  const el = document.querySelector<HTMLInputElement>('input[name="items"]');
  return JSON.parse(el!.value);
}

async function addLeite(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Produto do evento"), "lei");
  await user.click(await screen.findByRole("option", { name: /^Leite\s?Já usado em casa$/ }));
  await user.click(screen.getByRole("button", { name: "Adicionar item" }));
}

describe("EventItemsField", () => {
  it("começa sem itens", () => {
    render(<EventItemsField sources={sources} />);
    expect(hiddenItems()).toEqual([]);
    expect(screen.getByText("Itens / Compras necessárias")).toBeInTheDocument();
  });

  it("escolher sugestão e adicionar cria o chip e o campo items", async () => {
    const user = userEvent.setup();
    render(<EventItemsField sources={sources} />);
    await addLeite(user);
    expect(screen.getByText("Leite · 1 l")).toBeInTheDocument();
    expect(hiddenItems()).toEqual([{ name: "Leite", quantity: 1, unit: "l", category_id: "11111111-1111-4111-8111-111111111111" }]);
  });

  it("remover chip volta o campo para vazio", async () => {
    const user = userEvent.setup();
    render(<EventItemsField sources={sources} />);
    await addLeite(user);
    await user.click(screen.getByRole("button", { name: "Remover Leite" }));
    expect(screen.queryByText("Leite · 1 l")).toBeNull();
    expect(hiddenItems()).toEqual([]);
  });

  it("o mesmo nome e unidade duas vezes soma num chip só", async () => {
    const user = userEvent.setup();
    render(<EventItemsField sources={sources} />);
    await addLeite(user);
    await addLeite(user);
    expect(screen.getAllByText(/^Leite · /)).toHaveLength(1);
    expect(screen.getByText("Leite · 2 l")).toBeInTheDocument();
  });

  it("Enter no campo adiciona o item e não envia o formulário do evento", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(<form onSubmit={onSubmit}><EventItemsField sources={sources} /></form>);
    await user.type(screen.getByLabelText("Produto do evento"), "detergente{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("detergente · 1 un")).toBeInTheDocument();
  });

  it("nome vazio não adiciona", async () => {
    const user = userEvent.setup();
    render(<EventItemsField sources={sources} />);
    await user.click(screen.getByRole("button", { name: "Adicionar item" }));
    expect(hiddenItems()).toEqual([]);
  });

  it("mostra os itens que já estão na lista, com link para Compras", () => {
    render(
      <EventItemsField
        sources={sources}
        linked={[
          { id: "1", name: "Vinho", quantity: 2, unit: "un", is_purchased: false },
          { id: "2", name: "Pão", quantity: 1, unit: "un", is_purchased: true },
        ]}
      />,
    );
    expect(screen.getByText("Já na lista")).toBeInTheDocument();
    expect(screen.getByText(/Vinho/)).toBeInTheDocument();
    expect(screen.getByText(/Pão/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ver na lista de compras/ })).toHaveAttribute("href", "/compras");
  });

  it("20 itens desabilita o campo com aviso", async () => {
    const user = userEvent.setup();
    render(<EventItemsField sources={sources} />);
    for (let i = 0; i < 20; i++) {
      await user.type(screen.getByLabelText("Produto do evento"), `Item ${i}{Enter}`);
    }
    expect(screen.getByText("No máximo 20 itens por evento.")).toBeInTheDocument();
    expect(screen.getByLabelText("Produto do evento")).toBeDisabled();
  });

  describe("remover item já vinculado", () => {
    const linked = [
      { id: "1", name: "Vinho", quantity: 2, unit: "un", is_purchased: false },
      { id: "2", name: "Pão", quantity: 1, unit: "un", is_purchased: true },
    ];

    it("pendente tem botão; confirmar chama a action com o id e tira o item da lista", async () => {
      const user = userEvent.setup();
      const removeAction = vi.fn().mockResolvedValue({ status: "success", message: "Item removido da lista de compras." });
      render(<EventItemsField sources={sources} linked={linked} removeAction={removeAction} canRemove />);
      await user.click(screen.getByRole("button", { name: "Remover Vinho da lista de compras" }));
      expect(await screen.findByText("Remover da lista de compras?")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Remover" }));
      await vi.waitFor(() => expect(removeAction).toHaveBeenCalledTimes(1));
      const fd = removeAction.mock.calls[0]![1] as FormData;
      expect(fd.get("id")).toBe("1");
      await vi.waitFor(() => expect(screen.queryByText(/Vinho · 2 un/)).toBeNull());
      expect(screen.getByText(/Pão/)).toBeInTheDocument();
    });

    it("comprado não tem botão e mostra Comprado", () => {
      render(<EventItemsField sources={sources} linked={linked} removeAction={vi.fn()} canRemove />);
      expect(screen.queryByRole("button", { name: "Remover Pão da lista de compras" })).toBeNull();
      expect(screen.getByText("Comprado")).toBeInTheDocument();
    });

    it("sem permissão de Compras o botão fica desabilitado com a dica", () => {
      render(<EventItemsField sources={sources} linked={linked} removeAction={vi.fn()} canRemove={false} />);
      expect(screen.getByRole("button", { name: "Remover Vinho da lista de compras" })).toBeDisabled();
      expect(screen.getByText("Sem permissão para Compras.")).toBeInTheDocument();
    });

    it("erro da action mantém o item e mostra o aviso", async () => {
      const user = userEvent.setup();
      const removeAction = vi.fn().mockResolvedValue({ status: "error", message: "Item não encontrado ou já comprado." });
      render(<EventItemsField sources={sources} linked={linked} removeAction={removeAction} canRemove />);
      await user.click(screen.getByRole("button", { name: "Remover Vinho da lista de compras" }));
      await user.click(await screen.findByRole("button", { name: "Remover" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Item não encontrado ou já comprado.");
      expect(screen.getByText(/Vinho · 2 un/)).toBeInTheDocument();
    });
  });

  it("texto digitado e não adicionado também vai no campo items", async () => {
    const user = userEvent.setup();
    render(<EventItemsField sources={sources} />);
    await user.type(screen.getByLabelText("Produto do evento"), "Leite");
    expect(hiddenItems()).toEqual([{ name: "Leite", quantity: 1, unit: "un", category_id: null }]);
  });

  it("rascunho + itens já adicionados: sem duplicar depois de clicar Adicionar", async () => {
    const user = userEvent.setup();
    render(<EventItemsField sources={sources} />);
    await user.type(screen.getByLabelText("Produto do evento"), "Leite");
    await user.click(screen.getByRole("button", { name: "Adicionar item" }));
    expect(hiddenItems()).toEqual([{ name: "Leite", quantity: 1, unit: "un", category_id: null }]);
    await user.type(screen.getByLabelText("Produto do evento"), "Café");
    expect(hiddenItems()).toHaveLength(2);
  });

  it("quantidade acima de 9999 não entra e avisa", async () => {
    const user = userEvent.setup();
    render(<EventItemsField sources={sources} />);
    await user.type(screen.getByLabelText("Produto do evento"), "Arroz");
    await user.clear(screen.getByLabelText("Quantidade do item"));
    await user.type(screen.getByLabelText("Quantidade do item"), "10000");
    await user.click(screen.getByRole("button", { name: "Adicionar item" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Quantidade máxima: 9999.");
    expect(screen.queryByText(/Arroz · /)).toBeNull();
    expect(hiddenItems()).toEqual([]);
  });

  it("mostra o erro de items devolvido pela action", () => {
    render(<EventItemsField sources={sources} error="Itens inválidos. Confira nome, quantidade e unidade." />);
    expect(screen.getByRole("alert")).toHaveTextContent("Itens inválidos. Confira nome, quantidade e unidade.");
  });

  describe("fontes sob demanda", () => {
    it("sem `sources` busca no servidor ao aparecer e passa a sugerir itens da casa", async () => {
      resetProductSourcesCache();
      loadProductSources.mockReset();
      loadProductSources.mockResolvedValue(sources);
      const user = userEvent.setup();
      render(<EventItemsField />);
      await user.type(screen.getByLabelText("Produto do evento"), "lei");
      expect(await screen.findByRole("option", { name: /^Leite\s?Já usado em casa$/ })).toBeInTheDocument();
      expect(loadProductSources).toHaveBeenCalledTimes(1);
    });

    it("com `sources` explícito não vai ao servidor", () => {
      resetProductSourcesCache();
      loadProductSources.mockReset();
      render(<EventItemsField sources={sources} />);
      expect(loadProductSources).not.toHaveBeenCalled();
    });
  });
});

describe("EventItemsField — design system (Etapa 2b)", () => {
  const linkedItems = [{ id: "1", name: "Vinho", quantity: 2, unit: "un", is_purchased: false }];

  it("a seção é um bloco .flat ligado ao título por aria-labelledby", () => {
    render(<EventItemsField sources={sources} />);
    const heading = screen.getByRole("heading", { name: "Itens / Compras necessárias" });
    const section = heading.closest("section")!;
    expect(section).toHaveClass("flat", "ev-items");
    expect(section).toHaveAttribute("aria-labelledby", heading.id);
  });

  it("Adicionar item usa .btn e .ev-add-btn (alvo de 44px)", () => {
    render(<EventItemsField sources={sources} />);
    expect(screen.getByRole("button", { name: "Adicionar item" })).toHaveClass("btn", "btn-line", "ev-add-btn");
  });

  it("produto, quantidade e unidade usam field-input sem text-sm", () => {
    render(<EventItemsField sources={sources} />);
    for (const label of ["Produto do evento", "Quantidade do item", "Unidade do item"]) {
      const el = screen.getByLabelText(label);
      expect(el).toHaveClass("field-input");
      expect(el.className).not.toMatch(/text-sm/);
      expect(el).not.toHaveAttribute("style");
    }
  });

  it("botões de remover têm .ev-rm (alvo de 44px) e mantêm o aria-label", async () => {
    const user = userEvent.setup();
    render(<EventItemsField sources={sources} linked={linkedItems} removeAction={vi.fn()} canRemove />);
    expect(screen.getByRole("button", { name: "Remover Vinho da lista de compras" })).toHaveClass("ev-rm");
    await user.type(screen.getByLabelText("Produto do evento"), "lei");
    await user.click(await screen.findByRole("option", { name: /^Leite\s?Já usado em casa$/ }));
    await user.click(screen.getByRole("button", { name: "Adicionar item" }));
    expect(screen.getByRole("button", { name: "Remover Leite" })).toHaveClass("ev-rm");
  });

  it("o link para Compras usa .link e a lista vinculada usa .ev-linked", () => {
    render(<EventItemsField sources={sources} linked={linkedItems} removeAction={vi.fn()} canRemove />);
    expect(screen.getByRole("link", { name: "Ver na lista de compras" })).toHaveClass("link");
    expect(screen.getByText(/Vinho · 2 un/).closest("ul")).toHaveClass("ev-linked");
  });

  it("erros de quantidade e de itens ficam em role=alert com field-error", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<EventItemsField sources={sources} error="Itens inválidos." />);
    expect(screen.getByRole("alert")).toHaveClass("field-error");
    unmount();
    render(<EventItemsField sources={sources} />);
    await user.type(screen.getByLabelText("Produto do evento"), "Arroz");
    const qty = screen.getByLabelText("Quantidade do item");
    await user.clear(qty);
    await user.type(qty, "10000");
    await user.click(screen.getByRole("button", { name: "Adicionar item" }));
    expect(screen.getByRole("alert")).toHaveClass("field-error");
  });
});
