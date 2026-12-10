import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = {
  title: "Morano — Dividir responsabilidades. Multiplicar o bem-estar.",
  description: "Organize tarefas, compras e responsabilidades em um só lugar. Compartilhe o cuidado com quem mora com você.",
};

/** Tela de boas-vindas (splash). */
export default function LandingPage() {
  return (
    <main className="ob-page splash">
      <div className="splash-copy">
        <Logo size="lg" className="splash-logo" />
        <h1 className="display splash-title">
          A casa não precisa depender da memória de uma pessoa só
          <span aria-hidden="true" className="splash-dot">.</span>
        </h1>
        <p className="body splash-lede">
          Organizar a rotina, as compras e os cuidados da casa em um só lugar — compartilhado, não cobrado.
        </p>
      </div>
      <div className="splash-art">
        <Image
          src="/ilustracoes/nevoa.webp"
          alt=""
          width={900}
          height={1117}
          priority
          sizes="100vw"
          className="splash-img"
        />
      </div>
      <div className="splash-cta">
        <Link href="/cadastro" className="btn btn-dark btn-block">
          Começar
        </Link>
        <p className="small splash-login">
          Já tem uma conta? <Link href="/entrar">Entrar</Link>
        </p>
      </div>
    </main>
  );
}
