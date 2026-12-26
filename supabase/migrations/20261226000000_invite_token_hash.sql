-- SEC-OPS-02 (convites): o banco passa a guardar só o sha256 do token. Quem lê a tabela (dump,
-- backup, consulta indevida) não monta mais um link de convite. O token em texto puro existe só
-- na resposta de invite_member e no link que a pessoa compartilha. (O link público da lista de
-- compras fica como está: o app o mostra de novo toda vez que a tela abre.)

-- 1) Hash dos convites que já existem (os links já enviados continuam valendo) e fim do texto puro.
alter table public.home_invites add column if not exists token_hash text;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'home_invites' and column_name = 'token') then
    update public.home_invites
    set token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex')
    where token_hash is null;
  end if;
end $$;

-- Sem token informado (inserção direta), a linha nasce com um hash que ninguém conhece.
alter table public.home_invites alter column token_hash
  set default encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex');
alter table public.home_invites alter column token_hash set not null;
alter table public.home_invites drop constraint if exists home_invites_token_hash_len;
alter table public.home_invites
  add constraint home_invites_token_hash_len check (char_length(token_hash) = 64);
create unique index if not exists home_invites_token_hash_key on public.home_invites (token_hash);

-- Derruba também o índice e a unicidade antigos, que dependem da coluna.
alter table public.home_invites drop column if exists token;

-- 2) As três funções que usam o token passam a comparar pelo hash.
create or replace function public.invite_member(
  p_email text,
  p_role  public.home_role default 'member'
)
returns table (invite_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_home_id uuid;
  v_id      uuid;
  v_token   text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_exp     timestamptz;
begin
  -- Deriva home_id do chamador
  select current_home_id into v_home_id
  from public.profiles
  where id = v_uid;

  if v_home_id is null then
    raise exception using errcode = 'P0001', message = 'no_active_home';
  end if;

  -- Exige admin ou owner
  if not public.has_home_role(v_home_id, '{owner,admin}') then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  -- Convites nunca cedem papel owner
  if p_role = 'owner' then
    raise exception using errcode = 'P0001', message = 'cannot_invite_as_owner';
  end if;

  -- Revoga convites anteriores pendentes para o mesmo email/home
  update public.home_invites
  set status = 'revoked'
  where home_id = v_home_id
    and invited_email = lower(btrim(p_email))
    and status = 'pending';

  -- Insere novo convite
  insert into public.home_invites (home_id, token_hash, invited_email, role, invited_by)
  values (v_home_id, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'),
          lower(btrim(p_email)), p_role, v_uid)
  returning home_invites.id, home_invites.expires_at
  into v_id, v_exp;

  return query select v_id, v_token, v_exp;
end;
$$;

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
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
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

create or replace function public.get_invite_by_token(p_token text)
returns table (
  role       public.home_role,
  expires_at timestamptz,
  status     public.invite_status,
  home_name  text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    hi.role,
    hi.expires_at,
    hi.status,
    h.name as home_name
  from public.home_invites hi
  join public.homes h on h.id = hi.home_id
  where hi.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  limit 1;
$$;
