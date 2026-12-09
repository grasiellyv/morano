import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarCheck, House, Inbox, ShoppingBasket, Sofa, UserRound } from "lucide-react";
import { AppMark } from "@/components/brand/app-mark";
import { Logo } from "@/components/brand/logo";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/feedback/page-header";
import { Av, type AvTone } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pill, type PillTone } from "@/components/ui/pill";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tile, type TileTone } from "@/components/ui/tile";
import { LoadingScreen, type LoadingArea } from "@/components/loading/loading-screen";
import { TabBar } from "@/components/layout/tab-bar";
import { TabLoader } from "@/components/ui/tab-loader";
import { DemoActions } from "./demo-actions";

export const metadata: Metadata = { title: "Estilo" };

const PALETTE = [
  { name: "offwhite", hex: "#F5F2EC", className: "bg-offwhite" },
  { name: "sand", hex: "#E7E0D5", className: "bg-sand" },
  { name: "graphite", hex: "#30332F", className: "bg-graphite" },
  { name: "sage", hex: "#879080", className: "bg-sage" },
  { name: "caramel", hex: "#B69B79", className: "bg-caramel" },
  { name: "sage-ink", hex: "#5A6155", className: "bg-sage-ink" },
  { name: "alert-ink", hex: "#8A5530", className: "bg-alert-ink" },
] as const;

const VARIANTS = [
  "default",
  "add",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
] as const;

const PILL_TONES: PillTone[] = ["lilac", "rose", "peach", "butter", "mint", "sky"];

const TILE_TONES: TileTone[] = ["lilac", "rose", "peach", "butter", "mint", "sky", "magenta"];

const AV_TONES: { tone: AvTone; initials: string }[] = [
  { tone: "blue", initials: "AB" },
  { tone: "butter", initials: "BC" },
  { tone: "violet", initials: "VD" },
  { tone: "sage", initials: "RM" },
  { tone: "orange", initials: "OE" },
  { tone: "rose", initials: "RS" },
];

const AV_SIZES = ["lg", "md", "sm", "xs"] as const;

// Array manual — este componente não é ligado a PRIMARY_NAV/BottomNav (ver Tarefa 9).
const TABBAR_ITEMS = [
  { id: "home", label: "Início", icon: <House aria-hidden size={18} strokeWidth={1.75} /> },
  { id: "rotina", label: "Rotina", icon: <CalendarCheck aria-hidden size={18} strokeWidth={1.75} /> },
  { id: "compras", label: "Compras", icon: <ShoppingBasket aria-hidden size={18} strokeWidth={1.75} /> },
  { id: "casa", label: "Casa", icon: <Sofa aria-hidden size={18} strokeWidth={1.75} /> },
  { id: "perfil", label: "Perfil", icon: <UserRound aria-hidden size={18} strokeWidth={1.75} /> },
] as const;

const LOADING_SCREENS:{ area: LoadingArea; message: string }[] = [
  { area: "inicio", message: "Preparando o seu dia…" },
  { area: "rotina", message: "Regando a rotina de hoje…" },
  { area: "compras", message: "Organizando a lista de compras…" },
  { area: "manutencao", message: "Afiando as ferramentas…" },
  { area: "casa", message: "Arrumando a casa…" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 py-6">
      <h2 className="font-heading text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function EstiloPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 md:px-10">
      <PageHeader
        title="Guia de estilo"
        description="Tokens e componentes do MORANO."
        actions={
          <span className="bg-sand text-foreground rounded-full px-3 py-1 text-xs font-semibold tracking-wide">
            DEMONSTRAÇÃO
          </span>
        }
      />

      <Section title="Paleta">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {PALETTE.map((c) => (
            <li key={c.name} className="space-y-2">
              <div className={`${c.className} border-border h-14 rounded-lg border`} />
              <p className="text-sm font-medium">{c.name}</p>
              <p className="text-muted-foreground text-xs">{c.hex}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Tipografia">
        <div className="space-y-3">
          <p className="font-heading text-4xl font-bold">Título 1 (Manrope)</p>
          <p className="font-heading text-2xl font-semibold">Título 2 (Manrope)</p>
          <p className="font-heading text-xl font-semibold">Título 3 (Manrope)</p>
          <p className="text-base">Texto de corpo em Inter, para leitura confortável.</p>
          <p className="text-muted-foreground text-sm">Texto pequeno em Inter, para apoio.</p>
        </div>
        {/* Checagem manual e descartável das 4 fontes locais (Tarefa 1). */}
        <div className="space-y-2 border-t pt-4">
          <p style={{ fontFamily: "var(--font-ui)" }} className="text-xl">
            --font-ui (Figtree) ABCabc123
          </p>
          <p style={{ fontFamily: "var(--font-display)" }} className="text-xl">
            --font-display (Bricolage Grotesque) ABCabc123
          </p>
          <p style={{ fontFamily: "var(--font-serif)" }} className="text-xl">
            --font-serif (Instrument Serif) ABCabc123
          </p>
          <p style={{ fontFamily: "var(--font-mono)" }} className="text-xl">
            --font-mono (DM Mono) ABCabc123
          </p>
        </div>
      </Section>

      <Section title="Marca">
        <div className="flex flex-wrap items-center gap-6">
          <Logo size="sm" />
          <Logo size="md" />
          <Logo size="lg" />
          <AppMark size={64} />
        </div>
      </Section>

      <Section title="TabBar">
        <p className="text-muted-foreground text-sm">
          Ainda não ligado à navegação (ver nota da Tarefa 9) — demonstração isolada aqui.
        </p>
        <div className="border-border bg-card mx-auto max-w-sm overflow-hidden rounded-2xl border">
          <TabBar active="rotina" items={TABBAR_ITEMS} />
        </div>
      </Section>

      <Section title="Botões">
        <div className="flex flex-wrap gap-3">
          {VARIANTS.map((v) => (
            <Button key={v} variant={v}>
              {v}
            </Button>
          ))}
        </div>
      </Section>

      <Section title="Campo">
        <div className="max-w-sm space-y-2">
          <Label htmlFor="demo-input">Nome da casa</Label>
          <Input id="demo-input" placeholder="Ex.: Apartamento 82" />
        </div>
      </Section>

      <Section title="Cartão">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Card>
            <p className="text-sm font-medium">default</p>
            <p className="text-muted-foreground text-xs">Superfície branca com borda.</p>
          </Card>
          <Card variant="flat">
            <p className="text-sm font-medium">flat</p>
            <p className="text-muted-foreground text-xs">Fundo de apoio, sem borda.</p>
          </Card>
          <Card variant="inset">
            <p className="text-sm font-medium">inset</p>
            <p className="text-muted-foreground text-xs">Papel com borda suave, para áreas internas.</p>
          </Card>
        </div>
      </Section>

      <Section title="Pill">
        <div className="flex flex-wrap items-center gap-2">
          {PILL_TONES.map((t) => (
            <Pill key={t} tone={t}>
              {t}
            </Pill>
          ))}
          <Pill line>line</Pill>
          {PILL_TONES.map((t) => (
            <Pill key={`dot-${t}`} tone={t} dot>
              {t}
            </Pill>
          ))}
        </div>
      </Section>

      <Section title="Tile">
        <div className="space-y-4">
          {(["sm", "md", "lg"] as const).map((s) => (
            <div key={s} className="flex flex-wrap items-center gap-3">
              <span className="text-muted-foreground w-8 text-xs">{s}</span>
              {TILE_TONES.map((t) => (
                <Tile key={t} tone={t} size={s}>
                  <span aria-hidden="true">*</span>
                </Tile>
              ))}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Avatar">
        <div className="space-y-4">
          {AV_SIZES.map((s) => (
            <div key={s} className="flex flex-wrap items-center gap-3">
              <span className="text-muted-foreground w-8 text-xs">{s}</span>
              {AV_TONES.map(({ tone, initials }) => (
                <Av key={tone} tone={tone} initials={initials} size={s} />
              ))}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-muted-foreground w-8 text-xs">vazio</span>
            <Av size="lg" />
          </div>
        </div>
      </Section>

      <Section title="Carregamento">
        <div className="space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </Section>

      <Section title="Telas de carregamento">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LOADING_SCREENS.map(({ area, message }) => (
            <div key={area} className="border-border bg-card overflow-hidden rounded-2xl border">
              <LoadingScreen area={area} message={message} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="TabLoader">
        <p className="text-muted-foreground text-sm">
          Esqueleto de carregamento de aba. Não ligado a rotas nem a loading.tsx — demonstração isolada aqui.
        </p>
        {/* .tabload é position:absolute; inset:0 — o wrapper precisa ser relative com altura fixa para contê-lo. */}
        <div className="border-border bg-card relative h-72 overflow-hidden rounded-2xl border">
          <TabLoader label="compras" />
        </div>
      </Section>

      <Section title="Estado vazio">
        <EmptyState
          icon={Inbox}
          title="Nada por aqui ainda"
          description="Quando houver itens, eles aparecem nesta área."
        />
      </Section>

      <Section title="Confirmação e avisos">
        <DemoActions />
      </Section>

      <Section title="Sheet">
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline">Abrir folha</Button>
          </SheetTrigger>
          <SheetContent>
            <SheetTitle className="font-heading text-base font-semibold">Conteúdo da folha</SheetTitle>
            <p className="text-muted-foreground text-sm">
              Texto de exemplo para demonstrar o Sheet deslizando a partir da base da tela.
            </p>
            <SheetClose asChild>
              <Button variant="secondary" className="mt-4">
                Fechar
              </Button>
            </SheetClose>
          </SheetContent>
        </Sheet>
      </Section>
    </main>
  );
}
