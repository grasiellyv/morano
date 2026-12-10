import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OnboardingStepper } from "./onboarding-stepper";

function states(container: HTMLElement) {
  return Array.from(container.querySelectorAll("i")).map((i) =>
    i.getAttribute("data-s"),
  );
}

describe("OnboardingStepper", () => {
  it("expõe progressbar acessível com o passo atual", () => {
    render(<OnboardingStepper step={2} />);
    const bar = screen.getByRole("progressbar", { name: "Passo 2 de 4" });
    expect(bar).toHaveAttribute("aria-valuenow", "2");
    expect(bar).toHaveAttribute("aria-valuetext", "Passo 2 de 4");
    expect(bar).toHaveAttribute("aria-valuemin", "1");
    expect(bar).toHaveAttribute("aria-valuemax", "4");
  });

  it("marca done/now/todo conforme o passo", () => {
    const a = render(<OnboardingStepper step={2} />);
    expect(states(a.container)).toEqual(["done", "now", "todo", "todo"]);
    a.unmount();
    const b = render(<OnboardingStepper step={1} />);
    expect(states(b.container)).toEqual(["now", "todo", "todo", "todo"]);
    b.unmount();
    const c = render(<OnboardingStepper step={4} />);
    expect(states(c.container)).toEqual(["done", "done", "done", "now"]);
  });
});
