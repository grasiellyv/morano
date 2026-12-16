-- Correções da auditoria de 16/12: SEC-OPS-05a, SEC-AUTH-07 e SEC-AUTH-05.

-- 1) Só o trigger handle_new_home (security definer) semeia categorias. Antes, a função era
--    executável por anônimo, com qualquer home_id.
revoke execute on function public.seed_shopping_categories_for_home(uuid) from public, anon, authenticated;

-- 2) Quem sai da casa leva junto os convites que fez e o link público que criou.
create function public.revoke_member_grants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.home_invites
  set status = 'revoked'
  where home_id = old.home_id and invited_by = old.user_id and status = 'pending';

  delete from public.shopping_share_links
  where home_id = old.home_id and created_by = old.user_id;

  return old;
end;
$$;

revoke all on function public.revoke_member_grants() from public, anon, authenticated;

create trigger on_home_member_removed_revoke_grants
  after delete on public.home_members
  for each row execute function public.revoke_member_grants();

-- 3) O convite só vale enquanto quem convidou é dono ou admin (cobre rebaixamento e conta excluída).
create or replace function public.accept_invite(p_token text)
returns table (out_home_id uuid, out_role public.home_role)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_email   text;
  v_invite  record;
begin
  select email into v_email
  from auth.users
  where id = v_uid;

  select * into v_invite
  from public.home_invites
  where token = p_token
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'invite_not_found';
  end if;

  if v_invite.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'invite_already_used';
  end if;

  if v_invite.expires_at < now() then
    update public.home_invites set status = 'expired' where id = v_invite.id;
    raise exception using errcode = 'P0001', message = 'invite_expired';
  end if;

  if lower(v_email) <> lower(v_invite.invited_email) then
    raise exception using errcode = '42501', message = 'email_mismatch';
  end if;

  if not exists (
    select 1 from public.home_members m
    where m.home_id = v_invite.home_id
      and m.user_id = v_invite.invited_by
      and m.role in ('owner', 'admin')
  ) then
    raise exception using errcode = 'P0001', message = 'invite_expired';
  end if;

  insert into public.home_members (home_id, user_id, role)
  values (v_invite.home_id, v_uid, v_invite.role)
  on conflict (home_id, user_id) do nothing;

  update public.profiles
  set current_home_id = v_invite.home_id
  where id = v_uid
    and current_home_id is null;

  update public.home_invites
  set status = 'accepted'
  where id = v_invite.id;

  return query select v_invite.home_id, v_invite.role;
end;
$$;

-- 4) O link público só abre enquanto quem o criou mora na casa.
create or replace function public.get_shared_shopping_list(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'home_name', h.name,
    'updated_at', greatest(
      (select max(i.updated_at) from public.shopping_items i where i.home_id = h.id),
      (select max(s.finished_at) from public.shopping_sessions s where s.home_id = h.id)
    ),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'name', i.name,
          'quantity', i.quantity,
          'unit', i.unit,
          'is_purchased', i.is_purchased,
          'priority', i.priority,
          'category', c.name,
          'category_icon', c.icon,
          'added_by', nullif(split_part(btrim(coalesce(pa.full_name, '')), ' ', 1), ''),
          'purchased_by', nullif(split_part(btrim(coalesce(pp.full_name, '')), ' ', 1), '')
        )
        order by i.is_purchased, c.sort_order nulls last, i.created_at desc
      )
      from public.shopping_items i
      left join public.shopping_categories c on c.id = i.category_id
      left join public.profiles pa on pa.id = i.created_by
      left join public.profiles pp on pp.id = i.purchased_by
      where i.home_id = h.id
    ), '[]'::jsonb)
  )
  from public.shopping_share_links l
  join public.homes h on h.id = l.home_id
  where l.token = p_token
    and length(p_token) = 64
    and exists (
      select 1 from public.home_members m
      where m.home_id = l.home_id and m.user_id = l.created_by
    );
$$;

-- 5) O que já estava solto antes desta migration.
update public.home_invites i
set status = 'revoked'
where i.status = 'pending'
  and not exists (
    select 1 from public.home_members m
    where m.home_id = i.home_id and m.user_id = i.invited_by and m.role in ('owner', 'admin')
  );

-- Já não abrem (item 4); apagados para a casa poder criar um link novo (um por casa).
delete from public.shopping_share_links l
where not exists (
  select 1 from public.home_members m
  where m.home_id = l.home_id and m.user_id = l.created_by
);
