import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Sheet, SheetContent, SheetTrigger } from "./sheet";

describe("Sheet", () => {
  it("abre o conteúdo ao clicar no trigger", async () => {
    render(
      <Sheet>
        <SheetTrigger>Abrir</SheetTrigger>
        <SheetContent>Conteúdo da folha</SheetContent>
      </Sheet>,
    );
    expect(screen.queryByText("Conteúdo da folha")).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByText("Abrir"));
    expect(screen.getByText("Conteúdo da folha")).toBeInTheDocument();
  });

  it("o conteúdo aberto usa a classe sheet", async () => {
    render(
      <Sheet>
        <SheetTrigger>Abrir</SheetTrigger>
        <SheetContent data-testid="painel">Conteúdo</SheetContent>
      </Sheet>,
    );
    await userEvent.setup().click(screen.getByText("Abrir"));
    expect(screen.getByTestId("painel")).toHaveClass("sheet");
  });
});
