# Backup e restauração do banco de produção

O plano gratuito do Supabase não faz backup. Enquanto não houver plano Pro (backup diário) ou
outro destino, o backup é este script, que roda no computador do Rafa:

    powershell -File scripts/backup-producao.ps1

Grava em `%USERPROFILE%\morano-backups\diario\AAAA-MM-DD-HHMM\` e mantém os 14 mais recentes.
Só lê o banco. Precisa do Docker Desktop (o script liga se estiver desligado) e do `supabase login`.

| Arquivo | Conteúdo |
|---|---|
| `roles.sql` | papéis do banco |
| `schema.sql` | tabelas, funções, políticas do `public` |
| `data.sql` | todos os dados: `public`, `auth` (contas, e-mail e hash da senha) e `storage` (lista dos arquivos) |

Backups feitos antes de 2026-12-26 têm também `auth-storage.sql`. Ele repete o que já está em `data.sql`: não restaure os dois.

**Limites:** os arquivos dos anexos (bucket do Storage) não entram, só a lista deles. O backup mora
no mesmo computador: copie a pasta para outro lugar de vez em quando. Contém dados pessoais:
não envie para o repositório nem para pasta compartilhada.

## Restaurar

Testado em 2026-12-26 com o backup `2026-12-26-0253`, num banco Supabase local vazio: todas as 47 tabelas do
`public` voltaram com o mesmo número de linhas da produção, e as 3 contas voltaram com o hash da senha.
Nunca restaure por cima da produção sem conferir antes: use um projeto Supabase novo e vazio.

1. Crie o projeto novo e pegue a string de conexão **do usuário `supabase_admin`** (o `postgres` não é dono das tabelas do `auth`).
2. Rode, nesta ordem, com `psql -v ON_ERROR_STOP=1 --single-transaction -f <arquivo>`: `schema.sql`, depois `data.sql`.
   O `data.sql` já liga `session_replication_role = replica` (há chaves estrangeiras circulares entre `profiles` e `homes`).
3. `roles.sql` é opcional: só ajusta tempos limite de papéis; a linha do `supabase_admin` dá "reserved role" e pode ser ignorada.
4. **Recrie as políticas do Storage.** O backup não traz as 3 políticas de `storage.objects`
   (`home_files_select`, `home_files_insert`, `home_files_delete`), porque elas moram fora do `public`.
   Sem elas ninguém lê nem envia anexo. Rode `docs/restauracao-storage-policies.sql` com o mesmo
   `psql -v ON_ERROR_STOP=1 --single-transaction -f`. Se uma migration nova mexer em `storage.objects`,
   atualize esse arquivo.
5. Confira: contagem de linhas por tabela contra a produção (ou contra a RESUMO do dia), e entre no app com uma conta de teste.
6. Os arquivos dos anexos não voltam com o backup: as notas fiscais precisam de outra cópia.

Se o projeto novo tiver o `auth` mais novo ou mais velho que o da produção, o `data.sql` pode reclamar de coluna
que não existe em `auth.*`. No teste local foi preciso criar 2 colunas de `auth.custom_oauth_providers`
(`client_auth_method`, `client_assertion_audience`); num projeto Supabase de nuvem recém-criado isso não deve ocorrer.

## Agendar (Windows)

    schtasks /create /tn "Morano backup" /sc daily /st 21:00 /tr "powershell -NoProfile -File \"<pasta do repo>\scripts\backup-producao.ps1\""

Só roda com o computador ligado e a sessão aberta. Se pular dias, o backup atrasa sem avisar.
