import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "./alert-dialog";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "./sheet";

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

  it("expõe o SheetTitle como nome acessível do dialog", () => {
    render(
      <Sheet open>
        <SheetContent aria-describedby={undefined}>
          <SheetTitle>Minha folha</SheetTitle>
        </SheetContent>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "Minha folha" })).toBeInTheDocument();
  });
});

describe("AlertDialog z-index", () => {
  it("overlay e content ficam acima do sheet (z-[90])", () => {
    render(
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogTitle>Confirmar</AlertDialogTitle>
          <AlertDialogDescription>Tem certeza?</AlertDialogDescription>
        </AlertDialogContent>
      </AlertDialog>,
    );
    const content = screen.getByRole("alertdialog");
    const overlay = document.querySelector('[data-slot="alert-dialog-overlay"]')!;
    for (const el of [content, overlay]) {
      expect(el.className).toContain("z-[90]");
      expect(el.className).not.toContain("z-50");
    }
  });
});
