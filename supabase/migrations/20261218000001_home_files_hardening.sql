-- Anexos e equipamentos: fecha o que a auditoria de 2026-12-16 encontrou.
--
-- 1. Ninguém sobrescreve nem move arquivo em home-files. O app só envia e apaga; a policy de UPDATE
--    deixava um morador trocar o conteúdo de uma nota fiscal e levar arquivo de uma casa PRO para
--    uma casa grátis (o limite de plano só é conferido no INSERT).
-- 2. Apagar é de quem enviou/cadastrou, ou do dono/admin da casa. Antes bastava ser morador.

drop policy if exists home_files_update on storage.objects;

drop policy if exists home_files_delete on storage.objects;
create policy home_files_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'home-files'
    and public.is_home_member(public.storage_home_id(name))
    and (
      owner_id = (select auth.uid())::text
      or public.has_home_role(public.storage_home_id(name), array['owner', 'admin']::public.home_role[])
    )
  );

drop policy attachments_delete_member on public.attachments;
create policy attachments_delete_uploader_or_admin on public.attachments
  for delete to authenticated
  using (
    public.is_home_member(home_id)
    and (
      uploaded_by = (select auth.uid())
      or public.has_home_role(home_id, array['owner', 'admin']::public.home_role[])
    )
  );

-- Sem isto, um morador moveria o anexo alheio para um equipamento seu.
drop policy attachments_update_member on public.attachments;
create policy attachments_update_uploader_or_admin on public.attachments
  for update to authenticated
  using (
    public.is_home_member(home_id)
    and (
      uploaded_by = (select auth.uid())
      or public.has_home_role(home_id, array['owner', 'admin']::public.home_role[])
    )
  )
  with check (public.is_home_member(home_id));

-- Fora dos grants de insert/update: só o default escreve. Linhas antigas ficam null (só dono/admin apaga).
alter table public.appliances
  add column created_by uuid references public.profiles (id) on delete set null;
alter table public.appliances alter column created_by set default auth.uid();
create index appliances_created_by_idx on public.appliances (created_by);

-- Quem cadastrou só apaga se não houver anexo de outra pessoa: os anexos caem em cascata.
drop policy appliances_delete_member on public.appliances;
create policy appliances_delete_creator_or_admin on public.appliances
  for delete to authenticated
  using (
    public.is_home_member(home_id)
    and (
      public.has_home_role(home_id, array['owner', 'admin']::public.home_role[])
      or (
        created_by = (select auth.uid())
        and not exists (
          select 1 from public.attachments a
          where a.appliance_id = appliances.id
            and a.uploaded_by is distinct from (select auth.uid())
        )
      )
    )
  );
