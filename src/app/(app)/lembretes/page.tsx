import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getHomeWithRooms } from "@/features/homes/queries";
import { createClient } from "@/lib/supabase/server";
import { dispatchMyDueReminders } from "@/features/reminders/cron";
import { getReminders, getTaskOptions } from "@/features/reminders/queries";
import { ReminderList } from "@/features/reminders/components/reminder-list";
import { PageHeader } from "@/components/feedback/page-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Lembretes" };

export default async function Page() {
  const user = await requireUser();
  const home = await getHomeWithRooms(user.id);
  if (!home) redirect("/onboarding");

  const supabase = await createClient();
  await dispatchMyDueReminders(supabase);
  const [reminders, tasks] = await Promise.all([
    getReminders(supabase, { homeId: home.id, userId: user.id }),
    getTaskOptions(supabase, home.id),
  ]);

  return (
    <>
      <PageHeader
        title="Lembretes"
        description="Só você vê os seus"
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/casa" className="inline-flex items-center gap-1">
              <ArrowLeft size={16} aria-hidden />
              Voltar
            </Link>
          </Button>
        }
      />
      <ReminderList reminders={reminders} tasks={tasks} timezone={home.timezone} />
    </>
  );
}
