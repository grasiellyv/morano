# Backup do banco de produção (SEC-OPS-06) para a pasta do usuário, fora do repositório.
# Só leitura: usa `supabase db dump` no projeto ligado (supabase link), sem senha do banco.
# Uso: powershell -File scripts/backup-producao.ps1 [-Destino C:\caminho] [-Manter 14]
param(
  [string]$Destino = (Join-Path $env:USERPROFILE "morano-backups\diario"),
  [int]$Manter = 14
)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

# `supabase db dump` roda o pg_dump dentro do Docker: liga o Docker Desktop se estiver desligado.
function DockerOk { $ErrorActionPreference = "Continue"; & docker info *> $null; return ($LASTEXITCODE -eq 0) }
if (-not (DockerOk)) {
  $exe = Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\Docker Desktop.exe"
  if (-not (Test-Path $exe)) { throw "Docker Desktop não encontrado em $exe" }
  Start-Process $exe
  for ($i = 0; $i -lt 36; $i++) {
    Start-Sleep -Seconds 5
    if (DockerOk) { break }
  }
  if (-not (DockerOk)) { throw "Docker não subiu em 3 minutos" }
}

# Liga o projeto de produção se esta cópia do repositório ainda não estiver ligada (idempotente).
if (-not (Test-Path "supabase/.temp/project-ref")) {
  & npx supabase link --project-ref bgyvodaamkpkswcsmjlv
  if ($LASTEXITCODE -ne 0) { throw "supabase link falhou" }
}

$pasta = Join-Path $Destino (Get-Date -Format "yyyy-MM-dd-HHmm")
New-Item -ItemType Directory -Force $pasta | Out-Null

function Dump($arquivo, [string[]]$args2) {
  & npx supabase db dump --linked -f (Join-Path $pasta $arquivo) @args2
  if ($LASTEXITCODE -ne 0) { throw "falhou: $arquivo" }
}

Dump "roles.sql"   @("--role-only")
Dump "schema.sql"  @()
Dump "data.sql"    @("--data-only", "--use-copy")
# Contas (e-mail, hash da senha) e metadados dos arquivos; sem isso a restauração perde os logins.
Dump "auth-storage.sql" @("--data-only", "--use-copy", "--schema", "auth,storage")

# Confere que nenhum arquivo ficou vazio e guarda o tamanho para comparar com o dia anterior.
$vazios = Get-ChildItem $pasta -Filter *.sql | Where-Object { $_.Length -lt $(if ($_.Name -eq "roles.sql") { 100 } else { 1000 }) }
if ($vazios) { throw "backup incompleto: $($vazios.Name -join ', ')" }
Get-ChildItem $pasta | Select-Object Name, Length | Format-Table | Out-String | Set-Content (Join-Path $pasta "RESUMO.txt")

# Mantém só os últimos N.
Get-ChildItem $Destino -Directory | Sort-Object Name -Descending | Select-Object -Skip $Manter |
  Remove-Item -Recurse -Force
Write-Host "Backup salvo em $pasta"
