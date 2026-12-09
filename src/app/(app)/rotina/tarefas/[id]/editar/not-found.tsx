import { NotFoundState } from "@/components/feedback/not-found-state";

export default function NotFound() {
  return (
    <NotFoundState
      title="Tarefa não encontrada"
      description="Esta tarefa não existe ou foi removida."
      href="/rotina"
      cta="Voltar para rotina"
    />
  );
}
