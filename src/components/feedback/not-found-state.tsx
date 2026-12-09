import Link from "next/link";

import { Button } from "@/components/ui/button";

import { StateArt } from "./state-art";

type NotFoundStateProps = {
  title?: string;
  description?: string;
  href?: string;
  cta?: string;
};

export function NotFoundState({
  title = "Página não encontrada",
  description = "O endereço que você abriu não existe ou foi movido.",
  href = "/inicio",
  cta = "Ir para o início",
}: NotFoundStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <StateArt name="nao-encontrado" size={120} />
      <h1 className="h2">{title}</h1>
      <p className="small max-w-sm">{description}</p>
      <div className="pt-2">
        <Button asChild variant="outline">
          <Link href={href}>{cta}</Link>
        </Button>
      </div>
    </div>
  );
}
