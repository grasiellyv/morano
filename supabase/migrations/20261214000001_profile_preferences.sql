-- Preferências de conta (Onda 1 — Fechamento de lacunas, Task 2): tema, texto
-- ampliado e alto contraste. Por usuário (coluna em profiles), não por casa.
--
-- Colunas novas não herdam os grants por coluna já existentes em profiles
-- (full_name, avatar_url, ... — ver 20261118052345_foundation.sql): é preciso
-- um GRANT UPDATE explícito para o cliente autenticado poder escrevê-las. A
-- leitura já está coberta pelo `grant select on public.profiles` (grant de
-- tabela inteira, sem lista de colunas), que se aplica a colunas futuras.

alter table public.profiles
  add column theme text not null default 'claro' check (theme in ('claro', 'escuro')),
  add column large_text boolean not null default false,
  add column high_contrast boolean not null default false;

grant update (theme, large_text, high_contrast) on public.profiles to authenticated;
