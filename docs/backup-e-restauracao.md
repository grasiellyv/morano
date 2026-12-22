# Backup e restauração do banco de produção

O plano gratuito do Supabase não faz backup. Enquanto não houver plano Pro (backup diário) ou
outro destino, o backup é este script, que roda no computador do Rafa:

    powershell -File scripts/backup-producao.ps1

Grava em `%USERPROFILE%\morano-backups\diario\AAAA-MM-DD-HHMM\` e mantém os 14 mais recentes.
Só lê o banco. Precisa do Docker Desktop (o script liga se estiver desligado) e do `supabase login`.

| Arquivo | Conteúdo |
|---|---|
| `roles.sql` | papéis do banco |
| `schema.sql` | tabelas, funções, políticas |
| `data.sql` | dados do app (`public`) |
| `auth-storage.sql` | contas (e-mail e hash da senha) e lista de arquivos |

**Limites:** os arquivos dos anexos (bucket do Storage) não entram, só a lista deles. O backup mora
no mesmo computador: copie a pasta para outro lugar de vez em quando. Contém dados pessoais:
não envie para o repositório nem para pasta compartilhada.

## Restaurar

Em um projeto Supabase vazio (nunca por cima da produção sem conferir antes):
`roles.sql`, `schema.sql`, `data.sql`, `auth-storage.sql`, nessa ordem, com `psql`
(`--single-transaction` e `SET session_replication_role = replica` no `data.sql`, por causa das
chaves estrangeiras circulares entre `profiles` e `homes`). Teste a restauração em um projeto de
teste antes de precisar dela de verdade.

## Agendar (Windows)

    schtasks /create /tn "Morano backup" /sc daily /st 21:00 /tr "powershell -NoProfile -File \"<pasta do repo>\scripts\backup-producao.ps1\""

Só roda com o computador ligado e a sessão aberta. Se pular dias, o backup atrasa sem avisar.
