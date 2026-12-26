-- Políticas de storage.objects dos anexos (home-files), na versão vigente em 2026-12-26.
-- O backup do banco não traz políticas fora do schema public; rode este arquivo depois de restaurar.
-- Extraído, na ordem, de 20261118054441_shopping_attachments, 20261118074011_billing_telemetry e
-- 20261218000001_home_files_hardening. Testado: definições idênticas às de produção.
-- Se uma migration nova mexer em storage.objects, atualize este arquivo.

create policy home_files_select on storage.objects
  for select to authenticated
  using (bucket_id = 'home-files' and public.is_home_member(public.storage_home_id(name)));
create policy home_files_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'home-files' and public.is_home_member(public.storage_home_id(name)));
create policy home_files_update on storage.objects
  for update to authenticated
  using (bucket_id = 'home-files' and public.is_home_member(public.storage_home_id(name)))
  with check (bucket_id = 'home-files' and public.is_home_member(public.storage_home_id(name)));
create policy home_files_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'home-files' and public.is_home_member(public.storage_home_id(name)));
drop policy if exists home_files_insert on storage.objects;
create policy home_files_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'home-files'
    and public.is_home_member(public.storage_home_id(name))
    and public.home_allows_attachments(public.storage_home_id(name))
  );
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
