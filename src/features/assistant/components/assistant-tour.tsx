"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";

/** Só mostra na primeira visita; nenhuma tabela nova no banco. */
const TOUR_SEEN_KEY = "assistant-tour-seen";

type Step = { selector: string; title: string; body: string };

const STEPS: Step[] = [
  {
    selector: '[data-tour="quick-command"]',
    title: "Comando rápido",
    body: "Escreva (ou fale, pelo microfone) o que mudou na casa e envie aqui.",
  },
  {
    selector: '[data-tour="categories"]',
    title: "Exemplos por categoria",
    body: "Sem ideia do que escrever? Abra os exemplos e toque em um para preencher o comando. Nada é enviado sozinho.",
  },
];

function hasSeenTour(): boolean {
  try {
    return window.localStorage.getItem(TOUR_SEEN_KEY) === "1";
  } catch {
    // localStorage indisponível (ex.: modo privado): não insiste a cada visita.
    return true;
  }
}

function markTourSeen() {
  try {
    window.localStorage.setItem(TOUR_SEEN_KEY, "1");
  } catch {
    // ignora
  }
}

/**
 * Tour guiado simples (spotlight) sobre a tela de categorias e o comando rápido, só na
 * primeira visita. Sem biblioteca externa: um overlay escurecido com um "buraco"
 * (box-shadow gigante) recortado no retângulo do elemento de cada passo.
 */
export function AssistantTour() {
  // Lido só uma vez por sessão de página: o localStorage não muda por fora durante a vida do
  // componente, então não precisamos de uma assinatura real — só evitar o acesso direto ao
  // browser durante a renderização do servidor (mesmo truque de `canListen` em QuickCommand).
  const seenBefore = useSyncExternalStore(
    () => () => {},
    hasSeenTour,
    () => true,
  );
  const [dismissed, setDismissed] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const active = !seenBefore && !dismissed;

  useEffect(() => {
    if (!active) return;
    const step = STEPS[stepIndex];
    const el = step ? document.querySelector(step.selector) : null;
    if (!step || !el) {
      finish();
      return;
    }
    // O alvo pode estar abaixo da dobra, e o scroll fica travado durante o tour.
    el.scrollIntoView?.({ block: "center" });
    const update = () => setRect(el.getBoundingClientRect());
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [active, stepIndex]);

  // Trava o scroll da página enquanto o tour está ativo: evita que o alvo se mova
  // sob o recorte sem precisarmos recalcular a posição a cada evento de scroll.
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [active]);

  function finish() {
    markTourSeen();
    setDismissed(true);
  }

  function next() {
    if (stepIndex + 1 >= STEPS.length) {
      finish();
      return;
    }
    setStepIndex((i) => i + 1);
  }

  if (!active || !rect) return null;
  const step = STEPS[stepIndex]!;
  const pad = 6;
  const spotTop = Math.max(rect.top - pad, 0);
  const spotLeft = Math.max(rect.left - pad, 0);
  const spotWidth = rect.width + pad * 2;
  const spotHeight = rect.height + pad * 2;
  const isLast = stepIndex === STEPS.length - 1;

  // Faixas do "apagador" de dispensa ao redor do recorte (não sobre ele): tocar fora do
  // elemento destacado fecha o tour; tocar DENTRO do recorte atravessa para o elemento real
  // da página (ex.: um exemplo clicável) em vez de fechar o tour por cima dele.
  const dismissBands = [
    { top: 0, left: 0, right: 0, height: spotTop },
    { top: spotTop + spotHeight, left: 0, right: 0, bottom: 0 },
    { top: spotTop, left: 0, width: spotLeft, height: spotHeight },
    { top: spotTop, left: spotLeft + spotWidth, right: 0, height: spotHeight },
  ];

  return (
    <div
      className="pointer-events-none fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="Apresentação do assistente"
    >
      {/* Recorte: fundo transparente + sombra gigante cobre o resto da tela. */}
      <div
        aria-hidden
        className="pointer-events-none fixed rounded-[16px] transition-all duration-200"
        style={{
          top: spotTop,
          left: spotLeft,
          width: spotWidth,
          height: spotHeight,
          boxShadow: "0 0 0 9999px rgba(20,16,12,0.6)",
        }}
      />
      {dismissBands.map((style, i) => (
        <button
          key={i}
          type="button"
          onClick={finish}
          aria-hidden
          tabIndex={-1}
          className="pointer-events-auto fixed cursor-default"
          style={style}
        />
      ))}

      <div
        className="bg-card pointer-events-auto fixed inset-x-4 bottom-6 rounded-[16px] p-4"
        style={{ boxShadow: "var(--shadow)" }}
      >
        <div className="flex items-start gap-2">
          <div className="flex-1">
            <p className="text-foreground text-[14.5px] font-semibold">{step.title}</p>
            <p className="text-muted-foreground mt-1 text-[13px] leading-snug">{step.body}</p>
          </div>
          <button
            type="button"
            onClick={finish}
            aria-label="Fechar apresentação"
            className="text-muted-foreground hover:bg-muted focus-visible:ring-ring -m-1.5 flex size-8 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-muted-foreground text-[12px]">
            {stepIndex + 1} de {STEPS.length}
          </span>
          <button
            type="button"
            onClick={next}
            className="bg-foreground text-card focus-visible:ring-ring inline-flex h-9 items-center rounded-[10px] px-3.5 text-[13px] font-medium outline-none focus-visible:ring-2"
          >
            {isLast ? "Entendi" : "Próximo"}
          </button>
        </div>
      </div>
    </div>
  );
}
