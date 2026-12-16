-- Remove a primeira versão de Manutenção (problemas, histórico e registros), substituída por
-- maintenance_items e nunca usada pelo app. `appliances` e `attachments` FICAM: são a base de
-- Equipamentos. attachments perde só os dois vínculos com as tabelas removidas.

-- Trava: esta migration não apaga dado de ninguém. Se houver qualquer linha, para aqui.
do $$
begin
  if exists (select 1 from public.issue_events)
     or exists (select 1 from public.maintenance_records)
     or exists (select 1 from public.home_issues)
     or exists (select 1 from public.attachments where appliance_id is null) then
    raise exception 'drop_dead_maintenance_schema: ha dados nas tabelas a remover; nada foi alterado';
  end if;
end $$;

drop trigger check_same_home on public.attachments;

do $$
declare
  v_name text;
begin
  for v_name in
    select conname from pg_catalog.pg_constraint
    where conrelid = 'public.attachments'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%num_nonnulls%'
  loop
    execute format('alter table public.attachments drop constraint %I', v_name);
  end loop;
end $$;

alter table public.attachments drop column maintenance_id, drop column issue_id;
alter table public.attachments alter column appliance_id set not null;

create or replace function public.attachments_check_same_home()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.ensure_same_home(new.home_id, 'public.appliances', new.appliance_id);

  -- Formato exato {home_id}/{attachment_id}/{nome}.
  if public.storage_home_id(new.file_path) is distinct from new.home_id
     or new.file_path !~ '^[^/]+/[^/]+/[^/]+$'
     or split_part(new.file_path, '/', 2) <> new.id::text then
    raise exception using
      errcode = 'P0001',
      message = 'invalid_file_path',
      detail = format('file_path must be %s/%s/<name>', new.home_id, new.id);
  end if;
  return new;
end;
$$;

create trigger check_same_home
  before insert or update of id, home_id, appliance_id, file_path on public.attachments
  for each row execute function public.attachments_check_same_home();

-- Sem cascade de propósito: se algo mais depender delas, a migration falha e avisa.
drop table public.issue_events;
drop table public.maintenance_records;
drop table public.home_issues;

drop function public.issue_events_check_same_home();
drop function public.maintenance_records_check_same_home();
drop function public.home_issues_check_same_home();
drop function public.home_issues_set_resolved_at();
drop function public.home_issues_write_event();

drop type public.issue_event_type;
drop type public.issue_status;
drop type public.maintenance_status;
