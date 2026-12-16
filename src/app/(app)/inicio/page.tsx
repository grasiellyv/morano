import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Users, ShoppingBag, Wrench } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { AccountButton } from "@/components/layout/account-button";
import { AssistantEntry } from "@/features/assistant/components/assistant-entry";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { getHomeWithRooms, getUserHomes } from "@/features/homes/queries";
import { HomeSwitcher } from "@/features/homes/components/home-switcher";
import { createClient } from "@/lib/supabase/server";
import { getLocalDateString } from "@/lib/dates";
import { formatHourShort } from "@/lib/day-period";
import { extendWindow } from "@/features/tasks/extend-window";
import { runHomeMaintenance } from "@/features/tasks/maintenance";
import { TaskSheet } from "@/features/tasks/components/task-sheet";
import { buildRotationInfoMap, getAbsentMemberIds, getRotations } from "@/features/tasks/queries-rotations";
import {
  markMissedOccurrences,
  getTodayOccurrences,
  getOverdueOccurrences,
  type OccurrenceWithTask,
} from "@/features/tasks/queries";
import { PERIOD_LABEL, periodOf, timeSortKey } from "@/features/tasks/rotina-format";
import { getShoppingItems } from "@/features/shopping/queries";
import { getReorderSuggestions } from "@/features/shopping/queries-lists";
import { getMaintenanceItems } from "@/features/manutencao/queries";
import { getAppliances } from "@/features/appliances/queries";
import { backfillDueTodayNotifications, getNotifications, getUnreadCount } from "@/features/notifications/queries";
import { dispatchMyDueReminders } from "@/features/reminders/cron";
import { hrefForType } from "@/features/notifications/display";
import { buildAttention, homeNoticeNotifications } from "@/features/home/attention";
import { HomeHero } from "@/features/home/home-hero";
import { HomeNotices } from "@/features/home/home-notices";
import { NextTasks } from "@/features/home/next-tasks";
import { getHomeMembers } from "@/features/members/queries";
import { getMemberPermissions } from "@/features/members/permissions";

export const metadata: Metadata = { title: "Início" };

function checklistCount(o: OccurrenceWithTask): { done: number; total: number } | null {
  const items = o.task.checklist ?? [];
  if (items.length === 0) return null;
  const ids = new Set(items.map((i) => i.id));
  const done = (o.checklist_states ?? []).filter((s) => ids.has(s.item_id) && s.status === "done").length;
  return { done, total: items.length };
}

export default async function Page() {
  const { id: userId } = await requireUser();
  const home = await getHomeWithRooms(userId);
  if (!home) redirect("/onboarding");

  const supabase = await createClient();
  const today = getLocalDateString(home.timezone);

  // Manutenção (gerar ocorrências, marcar atrasadas) fora do caminho de toda visita: 1 consulta
  // decide quem roda; só a primeira visita do dia espera, o resto roda depois da resposta.
  await runHomeMaintenance({
    supabase,
    homeId: home.id,
    timezone: home.timezone,
    run: async () => {
      await Promise.all([
        extendWindow(supabase, home.id, home.timezone),
        markMissedOccurrences(supabase, home.id, today),
      ]);
    },
  });

  // Garante que ocorrências vencendo/atrasadas já tenham sua notificação
  // `task_due_today` ANTES de contar não-lidas: sem isso, o badge do sininho
  // só refletiria tarefas recém-atrasadas depois que alguém visitasse
  // /notificacoes (único outro call site do backfill) — regressão de UX vs.
  // o sininho antigo, calculado no cliente, que sempre refletia atrasos.
  await Promise.all([
    backfillDueTodayNotifications(supabase, home.id, today),
    dispatchMyDueReminders(supabase),
  ]);

  const [todayOcc, overdueOcc, shopping, maintenance, reorderSuggestions, homeMembers, profileResult, unreadCount, perms, rotations, absentIds, notifications, userHomes, appliances] =
    await Promise.all([
      getTodayOccurrences(supabase, home.id, today),
      getOverdueOccurrences(supabase, home.id, today),
      getShoppingItems(supabase, home.id, { purchasedLimit: 0 }),
      getMaintenanceItems(supabase, home.id),
      getReorderSuggestions(supabase, home.id, today),
      getHomeMembers(supabase),
      supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
      getUnreadCount(supabase, home.id, userId),
      getMemberPermissions(supabase, userId, home.id),
      getRotations(supabase, home.id),
      getAbsentMemberIds(supabase, home.id, today),
      getNotifications(supabase, home.id, userId),
      getUserHomes(userId),
      // O aviso de garantia é acessório: se falhar, o Início continua abrindo.
      getAppliances(supabase, home.id).catch(() => []),
    ]);

  const fullName = profileResult.data?.full_name ?? null;

  const completedToday = todayOcc.filter((o) => o.status === "completed").length;
  const totalToday = todayOcc.length;

  const openMaintenance = maintenance.filter((m) => m.status === "pendente" || m.status === "em_andamento").length;
  const shoppingPending = shopping.pending.length;

  // Props da TaskSheet (client component): só dados serializáveis.
  const canManageTasks = perms.bypass || perms.can_manage_tasks;
  const rotationInfoMap = buildRotationInfoMap(
    rotations,
    absentIds,
    new Map(homeMembers.map((m) => [m.user_id, m.full_name])),
  );
  const sheetMembers = homeMembers.map((m) => ({ id: m.user_id, name: m.full_name }));
  const sheetRooms = home.rooms.map((r) => ({ id: r.id, name: r.name }));
  const memberMap = new Map(homeMembers.map((m, i) => [m.user_id, { name: m.full_name, index: i }]));
  const assigneeName = (id: string | null) => {
    const name = id ? memberMap.get(id)?.name : null;
    return name ? name.trim().split(/\s+/)[0] ?? name : null;
  };

  // Próximas de hoje, por horário (sem horário vai para o fim).
  const pendingTasks = todayOcc
    .filter((o) => o.status === "pending")
    .sort((a, b) => timeSortKey(a.task.due_time).localeCompare(timeSortKey(b.task.due_time)));
  const mine = pendingTasks.filter((o) => o.assigned_to === userId).length;

  const attention = buildAttention({
    overdue: overdueOcc,
    shoppingPending: shopping.pending,
    reorder: reorderSuggestions,
    maintenance,
    appliances,
    today,
    assigneeName,
  });

  function describeTask(o: (typeof pendingTasks)[number]) {
    const check = checklistCount(o);
    return [
      o.task.priority === "alta" ? "Prioridade alta" : null,
      [assigneeName(o.assigned_to), formatHourShort(o.task.due_time)].filter(Boolean).join(", ") || null,
      check ? `Checklist: ${check.done} de ${check.total} feitos` : null,
    ]
      .filter(Boolean)
      .join(". ");
  }

  const nextTasks = pendingTasks.slice(0, 2).map((o) => ({
    id: o.id,
    title: o.task.title,
    when: formatHourShort(o.task.due_time) ?? PERIOD_LABEL[periodOf(o.task.due_time)],
    who: assigneeName(o.assigned_to),
    checklist: checklistCount(o),
    description: describeTask(o),
    open: (trigger: React.ReactElement) => (
      <TaskSheet
        occurrence={o}
        today={today}
        userId={userId}
        canManage={canManageTasks}
        homeMembers={sheetMembers}
        rooms={sheetRooms}
        rotationInfo={rotationInfoMap[o.task.rotation_id ?? ""]}
        trigger={trigger}
      />
    ),
  }));

  const firstName = fullName?.trim().split(/\s+/)[0] ?? null;
  const shortcuts = [
    { label: "Manutenção", href: "/manutencao", tone: "rose", Icon: Wrench, count: openMaintenance },
    { label: "Moradores", href: "/casa", tone: "lilac", Icon: Users, count: 0 },
    { label: "Compras", href: "/compras", tone: "sky", Icon: ShoppingBag, count: shoppingPending },
  ];

  return (
    <div className="flex flex-col gap-4">
      <header className="home-top flex items-center justify-between gap-2">
        <AccountButton name={fullName} />
        <div className="min-w-0 text-center">
          <h1 className="truncate text-[14px] font-bold">{firstName ? `Olá, ${firstName}` : "Olá"}</h1>
          <HomeSwitcher homes={userHomes} homeName={home.name} />
        </div>
        <NotificationBell unreadCount={unreadCount} />
      </header>

      <HomeHero
        total={totalToday}
        completed={completedToday}
        mine={mine}
        members={homeMembers.map((m) => ({ name: m.full_name }))}
      />

      <HomeNotices
        attention={attention}
        notifications={homeNoticeNotifications(notifications).map((n) => ({
          id: n.id,
          href: hrefForType(n.type),
          title: n.title,
          meta: [n.actor_name, n.meta].filter(Boolean).join(" · "),
        }))}
      />

      <nav aria-label="Atalhos" className="atl">
        {shortcuts.map((a) => (
          <Link key={a.href} href={a.href} className="atl-pill" data-tone={a.tone}>
            {a.label}
            <span className="atl-chip">
              <a.Icon aria-hidden size={17} />
              {a.count > 0 ? <span className="ml-1 text-[11px]">{a.count}</span> : null}
            </span>
          </Link>
        ))}
      </nav>

      <NextTasks tasks={nextTasks} />

      <AssistantEntry variant="card" />
    </div>
  );
}
