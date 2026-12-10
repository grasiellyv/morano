import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RoomSelector } from "./room-selector";

const sala = [{ name: "Sala", room_type: "sala" as const }];

describe("RoomSelector", () => {
  it("marca a Sala como pressionada e a Cozinha como não pressionada", () => {
    render(<RoomSelector defaultRooms={sala} />);
    expect(screen.getByRole("button", { name: "Sala" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Cozinha" })).toHaveAttribute("aria-pressed", "false");
  });

  it("clicar em Cozinha adiciona e clicar em Sala remove", () => {
    const onRoomsChange = vi.fn();
    render(<RoomSelector defaultRooms={sala} onRoomsChange={onRoomsChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Cozinha" }));
    expect(onRoomsChange).toHaveBeenLastCalledWith([
      { name: "Sala", room_type: "sala" },
      { name: "Cozinha", room_type: "cozinha" },
    ]);
    expect(screen.getByRole("button", { name: "Cozinha" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Sala" }));
    expect(onRoomsChange).toHaveBeenLastCalledWith([{ name: "Cozinha", room_type: "cozinha" }]);
    expect(screen.getByRole("button", { name: "Sala" })).toHaveAttribute("aria-pressed", "false");
  });

  it("adiciona cômodo personalizado com nome e tipo", () => {
    const onRoomsChange = vi.fn();
    render(<RoomSelector defaultRooms={[]} onRoomsChange={onRoomsChange} />);
    fireEvent.change(screen.getByLabelText("Nome do cômodo personalizado"), {
      target: { value: "Quarto das crianças" },
    });
    fireEvent.change(screen.getByLabelText("Tipo do cômodo personalizado"), {
      target: { value: "quarto" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(onRoomsChange).toHaveBeenLastCalledWith([
      { name: "Quarto das crianças", room_type: "quarto" },
    ]);
    expect(screen.getByRole("button", { name: "Remover Quarto das crianças" })).toBeInTheDocument();
  });

  it("chips são type=button e usam as classes do design system", () => {
    render(<RoomSelector defaultRooms={sala} />);
    const chip = screen.getByRole("button", { name: "Sala" });
    expect(chip).toHaveAttribute("type", "button");
    expect(chip.className).toContain("ob-chip");
    expect(screen.getByLabelText("Nome do cômodo personalizado").className).toContain("field-input");
    expect(screen.getByLabelText("Tipo do cômodo personalizado").className).toContain("field-input");
    expect(screen.getByRole("button", { name: "Adicionar" }).className).toContain("btn");
  });

  it("Enter no nome adiciona o cômodo sem enviar o formulário", () => {
    const onRoomsChange = vi.fn();
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <RoomSelector defaultRooms={[]} onRoomsChange={onRoomsChange} />
        <button type="submit">Continuar</button>
      </form>,
    );
    const input = screen.getByLabelText("Nome do cômodo personalizado");
    fireEvent.change(input, { target: { value: "Ateliê" } });
    const notPrevented = fireEvent.keyDown(input, { key: "Enter" });
    expect(notPrevented).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onRoomsChange).toHaveBeenLastCalledWith([{ name: "Ateliê", room_type: "outro" }]);
    expect(input).toHaveValue("");
  });

  it("ignora nome só com espaços", () => {
    const onRoomsChange = vi.fn();
    render(<RoomSelector defaultRooms={[]} onRoomsChange={onRoomsChange} />);
    const input = screen.getByLabelText("Nome do cômodo personalizado");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onRoomsChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
