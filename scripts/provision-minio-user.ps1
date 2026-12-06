# Idempotent: create a bucket-scoped MinIO user for Boardora on the shared dev-minio and
# write MINIO_ACCESS_KEY / MINIO_SECRET_KEY into apps/web/.env.local (only if absent).
# Root credentials are read in-process only, passed to docker via --env-file, never printed.
# Never deletes or rotates anything. Local development only.
param([string]$Bucket = "boardora", [string]$User = "boardora_app")
$ErrorActionPreference = "Stop"
$DbRoot = "D:\dev\db"
$EnvPath = Join-Path $PSScriptRoot "..\apps\web\.env.local"
function Read-Env([string]$p) { $m=@{}; foreach($l in Get-Content -LiteralPath $p){ if($l -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$'){ $m[$Matches[1]]=$Matches[2].Trim('"') } }; $m }
$proj = Read-Env $EnvPath
if ($proj.ContainsKey("MINIO_ACCESS_KEY") -and $proj.ContainsKey("MINIO_SECRET_KEY")) { Write-Host "MINIO_ACCESS_KEY already set; nothing to do."; exit 0 }
$root = Read-Env (Join-Path $DbRoot "minio\.env")
$bytes = New-Object byte[] 96; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$alpha = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
$secret = -join ($bytes | ForEach-Object { $alpha[$_ % $alpha.Length] } | Select-Object -First 40)
$policy = @{ Version="2012-10-17"; Statement=@(@{ Effect="Allow"; Action=@("s3:GetObject","s3:PutObject","s3:DeleteObject","s3:ListBucket","s3:GetBucketLocation"); Resource=@("arn:aws:s3:::$Bucket","arn:aws:s3:::$Bucket/*") }) } | ConvertTo-Json -Depth 6
$tmp = "D:\dev\grokbot\tempfile\minio-run"; New-Item -ItemType Directory -Force $tmp | Out-Null
$envFile = Join-Path $tmp "mc.env"; $polFile = Join-Path $tmp "boardora-policy.json"
try {
  Set-Content -LiteralPath $envFile -Encoding ASCII -Value ("MC_HOST_local=http://{0}:{1}@minio:9000" -f $root["MINIO_ROOT_USER"], $root["MINIO_ROOT_PASSWORD"])
  Set-Content -LiteralPath $polFile -Encoding ASCII -Value $policy
  $img = "pgsty/mc:RELEASE.2026-11-12T00-00-00Z"
  $null = docker run --rm --network dev-db --env-file $envFile -v "${tmp}:/pol:ro" $img admin policy create local boardora-rw /pol/boardora-policy.json
  # user add needs the secret as an argument; pass via env var inside a shell in the container
  Set-Content -LiteralPath $envFile -Encoding ASCII -Value ("MC_HOST_local=http://{0}:{1}@minio:9000`nBA_USER=$User`nBA_SECRET=$secret" -f $root["MINIO_ROOT_USER"], $root["MINIO_ROOT_PASSWORD"])
  $null = docker run --rm --network dev-db --env-file $envFile --entrypoint /bin/sh $img -c 'mc admin user add local "$BA_USER" "$BA_SECRET" && mc admin policy attach local boardora-rw --user "$BA_USER"'
  if ($LASTEXITCODE -ne 0) { throw "mc user/policy setup failed" }
  Add-Content -LiteralPath $EnvPath -Value "MINIO_ACCESS_KEY=$User`nMINIO_SECRET_KEY=$secret"
  Write-Host "Created scoped MinIO user $User for bucket $Bucket; keys written to apps/web/.env.local (not printed)."
} finally { Remove-Item -LiteralPath $envFile,$polFile -Force -ErrorAction SilentlyContinue }
