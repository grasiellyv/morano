import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const actions = vi.hoisted(() => ({
  createRecipe: vi.fn(),
  updateRecipe: vi.fn(),
  deleteRecipe: vi.fn(),
  toggleFavoriteRecipe: vi.fn(),
  addRecipeIngredientsToShoppingList: vi.fn(),
}));
vi.mock("@/features/recipes/actions", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import { RecipeBook } from "./recipe-book";
import { RecipeForm } from "./recipe-form";
import { RecipeView } from "./recipe-view";

beforeEach(() => vi.clearAllMocks());

describe("RecipeBook", () => {
  const recipes = [
    { id: "1", title: "Pão de queijo", favorite: true, personal: false },
    { id: "2", title: "Chá", favorite: false, personal: true },
  ];

  it("busca ignorando acento e caixa", async () => {
    render(<RecipeBook recipes={recipes} />);
    await userEvent.type(screen.getByLabelText("Buscar receita"), "pao");
    expect(screen.getByText("Pão de queijo")).toBeTruthy();
    expect(screen.queryByText("Chá")).toBeNull();
  });

  it("filtra só favoritas", async () => {
    render(<RecipeBook recipes={recipes} />);
    await userEvent.click(screen.getByRole("button", { name: "Favoritas" }));
    expect(screen.queryByText("Chá")).toBeNull();
  });
});

describe("RecipeForm", () => {
  it("envia ingredientes preenchidos e um passo por linha, sem linhas vazias", async () => {
    actions.createRecipe.mockResolvedValue({ ok: true, id: "9" });
    render(<RecipeForm onDone={() => {}} onCancel={() => {}} />);
    await userEvent.type(screen.getByLabelText("Nome da receita"), "Bolo");
    await userEvent.type(screen.getByLabelText("Ingrediente 1"), "Ovo");
    await userEvent.type(screen.getByLabelText("Quantidade do ingrediente 1"), "1,5");
    await userEvent.click(screen.getByRole("button", { name: "Mais um ingrediente" }));
    await userEvent.type(screen.getByLabelText("Modo de preparo"), "Bata\n\nAsse");
    await userEvent.click(screen.getByRole("button", { name: "Salvar receita" }));
    expect(actions.createRecipe).toHaveBeenCalledWith({
      title: "Bolo",
      personal: false,
      ingredients: [{ name: "Ovo", quantity: 1.5, unit: null }],
      steps: ["Bata", "Asse"],
    });
  });

  it("mostra o erro e não fecha quando o servidor recusa", async () => {
    actions.createRecipe.mockResolvedValue({ ok: false, message: "Não foi possível salvar." });
    const onDone = vi.fn();
    render(<RecipeForm onDone={onDone} onCancel={() => {}} />);
    await userEvent.type(screen.getByLabelText("Nome da receita"), "Bolo");
    await userEvent.click(screen.getByRole("button", { name: "Salvar receita" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Não foi possível salvar.");
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("RecipeView", () => {
  const recipe = {
    id: "1", title: "Bolo", favorite: false, personal: false,
    steps: ["Bata", "Asse"],
    ingredients: [
      { id: "a", name: "Ovo", quantity: 3, unit: "un" as const },
      { id: "b", name: "Sal", quantity: null, unit: null },
    ],
  };

  it("manda para compras só os ingredientes marcados", async () => {
    actions.addRecipeIngredientsToShoppingList.mockResolvedValue({ ok: true, message: "ok" });
    render(<RecipeView recipe={recipe} />);
    await userEvent.click(screen.getByLabelText(/Sal/));
    await userEvent.click(screen.getByRole("button", { name: "Adicionar à lista de compras" }));
    expect(actions.addRecipeIngredientsToShoppingList).toHaveBeenCalledWith("1", ["a"]);
  });

  it("modo cozinhar mostra um passo por vez", async () => {
    render(<RecipeView recipe={recipe} />);
    await userEvent.click(screen.getByRole("button", { name: "Modo cozinhar" }));
    expect(screen.getByText("Passo 1 de 2")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Próximo" }));
    expect(screen.getByText("Passo 2 de 2")).toBeTruthy();
  });
});
