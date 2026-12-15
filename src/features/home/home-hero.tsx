import Link from "next/link";
import { Gouache } from "@/components/illustrations/gouache";
import { AVATAR_PALETTE, getInitial } from "@/features/members/avatar-palette";

/** Cartão verde do topo: como está o dia, quantas são suas e quem mora aqui. */
export function HomeHero({
  total,
  completed,
  mine,
  members,
}: {
  total: number;
  completed: number;
  /** Pendentes de hoje atribuídas a quem está vendo. */
  mine: number;
  members: Array<{ name: string | null }>;
}) {
  const title = total === 0 ? "Dia livre." : completed >= total ? "Tudo feito por hoje." : "Comece leve hoje.";
  const extra = members.length - 3;

  return (
    <section aria-labelledby="hero-titulo" className="hero-a">
      <div className="hero-a-text">
        <h2 id="hero-titulo" className="display">{title}</h2>
        <p className="small">
          {mine === 0 ? "Nenhuma tarefa só sua pendente" : `${mine} ${mine === 1 ? "tarefa sua" : "tarefas suas"} até a noite`}
        </p>
        {members.length > 0 ? (
          <Link href="/casa" className="hero-a-people" aria-label={`Moradores: ${members.map((m) => m.name ?? "Membro").join(", ")}`}>
            {members.slice(0, 3).map((m, i) => (
              <span key={i} aria-hidden style={{ background: AVATAR_PALETTE[i]!.bg, color: AVATAR_PALETTE[i]!.color }}>
                {getInitial(m.name)}
              </span>
            ))}
            {extra > 0 ? <span aria-hidden>+{extra}</span> : null}
          </Link>
        ) : null}
      </div>
      <span className="hero-a-art">
        <Gouache name="planta" size={160} />
      </span>
      {total > 0 ? (
        <div className="hero-a-progress">
          <div
            role="progressbar"
            aria-label="Tarefas de hoje concluídas"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={completed}
            className="bar"
          >
            <i style={{ width: `${Math.round((completed / total) * 100)}%` }} />
          </div>
          <p className="tiny">
            {completed} de {total} {total === 1 ? "tarefa feita" : "tarefas feitas"} hoje
          </p>
        </div>
      ) : null}
    </section>
  );
}
