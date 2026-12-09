import Image from "next/image";

export type StateArtKey =
  | "compras"
  | "manutencao"
  | "animais"
  | "notificacoes"
  | "rotina"
  | "erro"
  | "nao-encontrado"
  | "mercado";

const ART_SRC: Record<StateArtKey, string> = {
  compras: "/ilustracoes/cesta.webp",
  manutencao: "/ilustracoes/ferramenta.webp",
  animais: "/ilustracoes/pata.webp",
  notificacoes: "/ilustracoes/nuvem.webp",
  rotina: "/ilustracoes/mascote-01.webp",
  erro: "/ilustracoes/mascote-01.webp",
  "nao-encontrado": "/ilustracoes/mascote-01.webp",
  mercado: "/ilustracoes/mascote-mercado.webp",
};

/** Arte decorativa dos estados (vazio/erro/404). Sempre `alt=""` + `aria-hidden`. */
export function StateArt({ name, size = 120 }: { name: StateArtKey; size?: number }) {
  return (
    <Image
      src={ART_SRC[name]}
      alt=""
      aria-hidden
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
    />
  );
}
