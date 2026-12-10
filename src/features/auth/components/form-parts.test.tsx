import { render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";
import { AuthHeading } from "./auth-heading";
import { Field, FormMessage, SubmitButton } from "./form-parts";

function Harness({ error, hint }: { error?: string; hint?: string }) {
  const form = useForm({ defaultValues: { email: "" } });
  return <Field label="E-mail" registration={form.register("email")} error={error} hint={hint} />;
}

describe("Field", () => {
  it("associa o rótulo ao input e usa o wrapper .field", () => {
    const { container } = render(<Harness />);
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("field");
  });

  it("rótulo não carrega os utilitários padrão do Label (text-sm/font-medium/leading-none)", () => {
    render(<Harness />);
    const cls = screen.getByText("E-mail").className;
    expect(cls).toContain("field-label");
    expect(cls).not.toMatch(/(^|\s)(text-sm|font-medium|leading-none)(\s|$)/);
  });

  it("liga erro e dica por aria-describedby e marca aria-invalid", () => {
    render(<Harness error="E-mail inválido" hint="Use seu e-mail" />);
    const input = screen.getByLabelText("E-mail");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const ids = (input.getAttribute("aria-describedby") ?? "").split(" ");
    expect(ids).toHaveLength(2);
    expect(document.getElementById(ids[1]!)).toHaveTextContent("E-mail inválido");
    expect(document.getElementById(ids[0]!)).toHaveClass("tiny");
  });
});

describe("SubmitButton", () => {
  it("pendente mostra o rótulo pendente e bloqueia", () => {
    render(
      <SubmitButton pending pendingLabel="Entrando…">
        Entrar
      </SubmitButton>,
    );
    const btn = screen.getByRole("button", { name: "Entrando…" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-disabled", "true");
  });
});

describe("FormMessage", () => {
  it("erro tem role alert; sucesso tem role status", () => {
    render(
      <>
        <FormMessage tone="error">falhou</FormMessage>
        <FormMessage tone="success">ok</FormMessage>
      </>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("falhou");
    expect(screen.getByRole("status")).toHaveTextContent("ok");
    expect(screen.getByRole("alert")).toHaveClass("auth-msg", "auth-msg-error");
  });
});

describe("AuthHeading", () => {
  it("usa h1.h1 e p.small", () => {
    render(<AuthHeading title="Entrar">Bem-vindo</AuthHeading>);
    expect(screen.getByRole("heading", { level: 1, name: "Entrar" })).toHaveClass("h1");
    expect(screen.getByText("Bem-vindo")).toHaveClass("small");
  });
});
