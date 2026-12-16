import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { HomeHero } from "./home-hero";
import { HomeNotices } from "./home-notices";
import { homeNoticeNotifications, type AttentionItem } from "./attention";

const members = [{ name: "Ana" }, { name: "Bia" }, { name: "Caio" }, { name: "Duda" }, { name: "Eli" }];

describe("HomeHero", () => {
  it("com pendências convida a começar e conta as suas", () => {
    render(<HomeHero total={4} completed={1} mine={2} members={members} />);
    expect(screen.getByRole("heading", { name: "Comece leve hoje." })).toBeTruthy();
    expect(screen.getByText("2 tarefas suas até a noite")).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("1");
    expect(screen.getByRole("link", { name: "Moradores: Ana, Bia, Caio, Duda, Eli" })).toBeTruthy();
    expect(screen.getByText("+2")).toBeTruthy();
  });

  it("com tudo concluído comemora", () => {
    render(<HomeHero total={2} completed={2} mine={0} members={members} />);
    expect(screen.getByRole("heading", { name: "Tudo feito por hoje." })).toBeTruthy();
  });

  it("sem tarefas no dia não mostra barra", () => {
    render(<HomeHero total={0} completed={0} mine={0} members={members} />);
    expect(screen.getByRole("heading", { name: "Dia livre." })).toBeTruthy();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });
});

const item = (n: number): AttentionItem => ({
  key: `k${n}`, kind: "task", href: `/x/${n}`, title: `Atenção ${n}`, meta: "meta", badge: "Atrasada", tone: "warn",
});
const note = (n: number) => ({ id: `n${n}`, href: "/compras", title: `Aviso ${n}`, meta: "Rafa" });

describe("HomeNotices", () => {
  it("conta tudo que pede atenção, mesmo o que está recolhido", () => {
    render(<HomeNotices attention={[1, 2, 3, 4, 5].map(item)} notifications={[note(1)]} />);
    const region = within(screen.getByRole("region", { name: "Avisos" }));
    expect(region.getByText("5 pedem atenção")).toBeTruthy();
    expect(region.getByRole("button", { name: /Ver tudo \(2 a mais\)/ })).toBeTruthy();
    expect(region.queryByText("Aviso 1")).toBeNull();
  });

  it("com pouca pendência completa até dois com notificações", () => {
    render(<HomeNotices attention={[item(1)]} notifications={[note(1), note(2)]} />);
    expect(screen.getByText("1 pede atenção")).toBeTruthy();
    expect(screen.getByText("Aviso 1")).toBeTruthy();
    expect(screen.queryByText("Aviso 2")).toBeNull();
    expect(screen.getByRole("link", { name: "ver todos" }).getAttribute("href")).toBe("/notificacoes");
  });

  it("sem nada, diz que está tudo em dia", () => {
    render(<HomeNotices attention={[]} notifications={[]} />);
    expect(screen.getByText("Nada pedindo atenção agora.")).toBeTruthy();
  });
});

describe("homeNoticeNotifications", () => {
  it("tira a notificação automática de tarefa (a tarefa já aparece no Início) e mantém as outras", () => {
    const rows = [
      { id: "a", type: "task_due_today" },
      { id: "b", type: "shopping_item_added" },
    ];
    expect(homeNoticeNotifications(rows).map((n) => n.id)).toEqual(["b"]);
  });
});
