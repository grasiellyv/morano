import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const importItems = vi.fn();
vi.mock("@/features/shopping/import/actions", () => ({ importItems: (...a: unknown[]) => importItems(...a) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

import { ImportListSheet } from "./import-list-sheet";

const categories = [
  { id: "c1", home_id: "h", name: "Alimentação", icon: "apple", sort_order: 0, default_slug: "alimentacao" },
  { id: "c2", home_id: "h", name: "Limpeza", icon: "spray", sort_order: 1, default_slug: "limpeza" },
];
const items = [
  { name: "Arroz", quantity: 2, unit: "kg", categoryId: "c1", unsure: false },
  { name: "Detergente", quantity: 1, unit: "un", categoryId: "c2", unsure: false },
  { name: "Qjo", quantity: 1, unit: "un", categoryId: null, unsure: true },
];
const fetchMock = vi.fn();
const onImported = vi.fn();

async function readText(body: unknown) {
  fetchMock.mockResolvedValue(Response.json(body));
  const user = userEvent.setup();
  render(<ImportListSheet categories={categories} onImported={onImported} />);
  await user.click(screen.getByRole("button", { name: "Importar lista" }));
  await user.type(screen.getByLabelText("Cole a sua lista"), "2kg arroz");
  await user.click(screen.getByRole("button", { name: "Organizar lista" }));
  return user;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  onImported.mockReset();
  importItems.mockReset().mockResolvedValue({ ok: true, added: 2, merged: 0, conflicts: [], failed: [] });
});

describe("ImportListSheet", () => {
  it("mostra a conferência agrupada por categoria", async () => {
    await readText({ ok: true, source: "ia", items });
    expect(await screen.findByText("3 itens encontrados")).toBeInTheDocument();
    for (const name of ["Alimentação", "Limpeza", "Sem categoria"]) {
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    }
    expect(importItems).not.toHaveBeenCalled();
  });

  it("item duvidoso vem desmarcado com aviso, e só os marcados são gravados", async () => {
    const user = await readText({ ok: true, source: "ia", items });
    expect(await screen.findByRole("checkbox", { name: "Incluir Qjo" })).not.toBeChecked();
    expect(screen.getByText("confere esse")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Adicionar 2 itens" }));
    expect(importItems).toHaveBeenCalledWith([
      { name: "Arroz", quantity: 2, unit: "kg", categoryId: "c1" },
      { name: "Detergente", quantity: 1, unit: "un", categoryId: "c2" },
    ]);
    expect(onImported).toHaveBeenCalled();
  });

  it("a pessoa corrige quantidade e unidade antes de gravar", async () => {
    const user = await readText({ ok: true, source: "ia", items: [items[0]] });
    const qty = await screen.findByLabelText("Quantidade de Arroz");
    await user.clear(qty);
    await user.type(qty, "1,5");
    await user.selectOptions(screen.getByLabelText("Unidade de Arroz"), "pacote");
    await user.click(screen.getByRole("button", { name: "Adicionar 1 item" }));
    expect(importItems).toHaveBeenCalledWith([{ name: "Arroz", quantity: 1.5, unit: "pacote", categoryId: "c1" }]);
  });

  it("mostra o aviso do modo simples", async () => {
    await readText({ ok: true, source: "simples", items, notice: "Organizei do jeito simples." });
    expect(await screen.findByText("Organizei do jeito simples.")).toBeInTheDocument();
  });

  it("erro da leitura aparece e o texto colado continua lá", async () => {
    await readText({ ok: false, message: "Não recebi uma lista válida." });
    expect(await screen.findByRole("alert")).toHaveTextContent("Não recebi uma lista válida.");
    expect(screen.getByLabelText("Cole a sua lista")).toHaveValue("2kg arroz");
  });

  it("lista sem nenhum produto pede outra tentativa", async () => {
    await readText({ ok: true, source: "ia", items: [] });
    expect(await screen.findByRole("alert")).toHaveTextContent("Não encontrei nenhum produto");
  });

  it("falha ao gravar mantém a conferência aberta", async () => {
    importItems.mockResolvedValue({ ok: false, message: "Sem permissão para gerenciar compras." });
    const user = await readText({ ok: true, source: "ia", items });
    await user.click(await screen.findByRole("button", { name: "Adicionar 2 itens" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sem permissão");
    expect(onImported).not.toHaveBeenCalled();
  });
});
