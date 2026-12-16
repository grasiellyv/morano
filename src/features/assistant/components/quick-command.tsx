"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Check, Mic, MicOff, SendHorizontal, X } from "lucide-react";
import { cn } from "cn";
import { confirmPhrase } from "@/features/assistant/messages";
import {
  MAX_TEXT,
  MIN_TEXT,
  type AssistantResponse,
  type ResolvedAction,
} from "@/features/assistant/schemas";

/** Intervalo mínimo entre envios: segura duplo clique e Enter repetido. */
const SEND_COOLDOWN_MS = 1500;

// A Web Speech API não está no lib.dom do TypeScript.
type SpeechResultEvent = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionCtor = new () => Recognition;

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

type Feedback = { tone: "ok" | "error"; message: string } | null;

/**
 * `variant="card"` é o cartão do Início, com a pergunta.
 * `value`/`onValueChange` tornam o campo controlável de fora (ex.: a tela de exemplos por
 * categoria preenche o texto sem enviar). Sem eles, o componente guarda o próprio estado.
 */
export function QuickCommand({
  variant = "bar",
  value,
  onValueChange,
}: { variant?: "bar" | "card"; value?: string; onValueChange?: (next: string) => void } = {}) {
  const router = useRouter();
  const [internalText, setInternalText] = useState("");
  const text = value ?? internalText;
  const setText = onValueChange ?? setInternalText;
  // Evita closures presas ao texto de quando a escuta de voz começou (ver toggleListen).
  const textRef = useRef(text);
  useEffect(() => {
    textRef.current = text;
  });
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [pending, setPending] = useState<ResolvedAction[]>([]);
  const [listening, setListening] = useState(false);
  // Suporte a voz só existe no navegador: false no servidor, real após hidratar.
  const canListen = useSyncExternalStore(
    () => () => {},
    () => getRecognitionCtor() !== null,
    () => false,
  );
  const lastSend = useRef(0);
  const recognition = useRef<Recognition | null>(null);

  useEffect(() => () => recognition.current?.stop(), []);

  const trimmed = text.trim();
  const canSend = trimmed.length >= MIN_TEXT && !loading;

  const post = useCallback(
    async (payload: { text: string } | { confirm: ResolvedAction[] }) => {
      setLoading(true);
      setFeedback(null);
      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as AssistantResponse;
        if (!data.ok) {
          setFeedback({ tone: "error", message: data.message });
          return;
        }
        setFeedback({ tone: data.done.some((d) => !d.ok) && !data.done.some((d) => d.ok) ? "error" : "ok", message: data.message });
        setPending(data.pending);
        if (data.done.some((d) => d.ok)) {
          setText("");
          router.refresh();
        }
      } catch {
        setFeedback({ tone: "error", message: "Sem conexão. Tente de novo." });
      } finally {
        setLoading(false);
      }
    },
    [router, setText],
  );

  function submit() {
    const now = Date.now();
    if (!canSend || now - lastSend.current < SEND_COOLDOWN_MS) return;
    lastSend.current = now;
    setPending([]);
    void post({ text: trimmed });
  }

  function confirmPending() {
    const actions = pending;
    setPending([]);
    void post({ confirm: actions });
  }

  function toggleListen() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const heard = Array.from(e.results)
        .map((r) => r[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (heard) setText(`${textRef.current} ${heard}`.trim().slice(0, MAX_TEXT));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      setFeedback({ tone: "error", message: "Não consegui ouvir. Verifique o microfone." });
    };
    recognition.current = rec;
    setListening(true);
    rec.start();
  }

  return (
    <section
      aria-label="Comando rápido"
      data-tour="quick-command"
      className={variant === "card" ? "ai-ask" : "mb-3"}
    >
      {variant === "card" ? <p className="ai-ask-q">O que está faltando em casa hoje?</p> : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="bg-card border-border flex items-center gap-1 rounded-[14px] border pr-1 pl-3.5"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MAX_TEXT))}
          placeholder="Ex.: comprei a beterraba e troquei o filtro do ar"
          aria-label="Comando rápido para atualizar a casa"
          maxLength={MAX_TEXT}
          enterKeyHint="send"
          className="placeholder:text-muted-foreground h-11 min-w-0 flex-1 bg-transparent text-[14px] outline-none"
        />
        {canListen && (
          <button
            type="button"
            onClick={toggleListen}
            aria-label={listening ? "Parar de ouvir" : "Falar o comando"}
            aria-pressed={listening}
            className={cn(
              "focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2",
              listening ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {listening ? <MicOff size={18} strokeWidth={1.75} /> : <Mic size={18} strokeWidth={1.75} />}
          </button>
        )}
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Enviar comando"
          className="bg-add text-add-foreground hover:bg-add-hover focus-visible:ring-ring flex size-9 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 disabled:opacity-40"
        >
          <SendHorizontal size={16} strokeWidth={1.75} />
        </button>
      </form>

      {variant === "card" ? (
        <div className="ai-ask-chips">
          <button type="button" className="ai-ask-chip" onClick={() => setText("café acabou")}>
            café acabou
          </button>
        </div>
      ) : null}

      <div aria-live="polite" className="empty:hidden">
        {loading && <p className="text-muted-foreground px-1 pt-2 text-[13px]">Entendendo…</p>}
        {feedback && !loading && (
          <p
            className={cn(
              "px-1 pt-2 text-[13px]",
              feedback.tone === "error" ? "text-destructive" : "text-foreground",
            )}
          >
            {feedback.message}
          </p>
        )}
      </div>

      {pending.length > 0 && !loading && (
        <div className="bg-card border-border mt-2 rounded-[14px] border p-3">
          <ul className="text-foreground mb-2 space-y-1 text-[13.5px]">
            {pending.map((a) => (
              <li key={`${a.type}-${a.targetId ?? a.label}`}>{confirmPhrase(a)}</li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={confirmPending}
              className="bg-add text-add-foreground hover:bg-add-hover focus-visible:ring-ring inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-[13.5px] font-medium outline-none focus-visible:ring-2"
            >
              <Check size={16} strokeWidth={1.75} /> Confirmar
            </button>
            <button
              type="button"
              onClick={() => setPending([])}
              className="text-muted-foreground hover:bg-muted focus-visible:ring-ring inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-[13.5px] outline-none focus-visible:ring-2"
            >
              <X size={16} strokeWidth={1.75} /> Descartar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
