-- Uma manutenção pode ser de um equipamento ("a geladeira não gela"), e a ficha do equipamento
-- mostra o histórico. Apagar o equipamento mantém o histórico, só desfaz o vínculo.
alter table public.maintenance_items
  add column appliance_id uuid references public.appliances (id) on delete set null;

create index maintenance_items_appliance_id_idx
  on public.maintenance_items (appliance_id) where appliance_id is not null;

grant insert (appliance_id) on public.maintenance_items to authenticated;
grant update (appliance_id) on public.maintenance_items to authenticated;

create function public.maintenance_items_check_appliance_home()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.ensure_same_home(new.home_id, 'public.appliances', new.appliance_id);
  return new;
end;
$$;

revoke execute on function public.maintenance_items_check_appliance_home() from public, anon, authenticated;

create trigger check_appliance_home
  before insert or update of home_id, appliance_id on public.maintenance_items
  for each row execute function public.maintenance_items_check_appliance_home();
