import Link from "next/link";
import { Bell, CalendarClock, ShieldAlert, ShoppingBag, Wrench, type LucideIcon } from "lucide-react";
import { ExpandableList } from "@/components/ui/expandable-list";
import type { AttentionItem } from "./attention";

const ICON: Record<AttentionItem["kind"], LucideIcon> = {
  task: CalendarClock,
  shopping: ShoppingBag,
  reorder: ShoppingBag,
  maintenance: Wrench,
  warranty: ShieldAlert,
};
const VISIBLE = 3;
const MIN_ROWS = 2;

function Row({ href, Icon, title, meta, badge, tone }: {
  href: string; Icon: LucideIcon; title: string; meta: string; badge?: string; tone?: AttentionItem["tone"];
}) {
  return (
    <Link href={href} className="avs">
      <span className="avs-ico" data-tone={tone ?? "neutral"} aria-hidden>
        <Icon size={15} />
      </span>
      <span className="avs-txt">
        <b>{title}</b>
        <em>{meta}</em>
      </span>
      {badge ? <span className="avs-badge" data-tone={tone}>{badge}</span> : null}
    </Link>
  );
}

/** Primeiro o que pede atenção; sobrando espaço, as notificações mais recentes. */
export function HomeNotices({
  attention,
  notifications,
}: {
  attention: AttentionItem[];
  notifications: Array<{ id: string; href: string; title: string; meta: string }>;
}) {
  const rows = attention.map(({ key, kind, ...a }) => <Row key={key} {...a} Icon={ICON[kind]} />);
  const news = notifications.slice(0, Math.max(MIN_ROWS - attention.length, 0));
  const count = attention.length;

  return (
    <section aria-label="Avisos" className="avs-wrap">
      <div className="avs-h">
        <span className="eyebrow">avisos</span>
        {count > 0 ? <span className="avs-count">{count} {count === 1 ? "pede" : "pedem"} atenção</span> : null}
        <Link href="/notificacoes" className="avs-all">ver todos</Link>
      </div>
      <div className="avs-list">
        <ExpandableList moreCount={Math.max(count - VISIBLE, 0)} more={rows.slice(VISIBLE)}>
          {rows.slice(0, VISIBLE)}
        </ExpandableList>
        {news.map((n) => (
          <Row key={n.id} href={n.href} Icon={Bell} title={n.title} meta={n.meta} />
        ))}
        {count === 0 && news.length === 0 ? <p className="tiny avs-empty">Nada pedindo atenção agora.</p> : null}
      </div>
    </section>
  );
}
