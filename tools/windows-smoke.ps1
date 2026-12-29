# C_A Launcher - prova automatica em Windows real (GitHub windows-latest).
# Instala em silencio num perfil isolado, guarda conta/versao/pasta,
# "reinicia" (processos novos), corre --self-test com o Python+Tkinter
# embutido, desinstala e confirma que os dados ficam.
# NOTA honesta: runner CI Windows nao e o PC real do amigo (sem
# SmartScreen interativo, sem antivirus dele, sem OneDrive dele).
# Uso: pwsh -File tools/windows-smoke.ps1 -Exe dist/C_A-Launcher-windows-x64.exe -ExpectedVersion 3.1.1
param(
  [Parameter(Mandatory = $true)][string]$Exe,
  [Parameter(Mandatory = $true)][string]$ExpectedVersion,
  [string]$WorkRoot = ""
)
$ErrorActionPreference = "Stop"
if (-not $WorkRoot) {
  $base = if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { $env:TEMP }
  $WorkRoot = Join-Path $base "ca-launcher-proof"
}
function Assert($cond, $msg) {
  if (-not $cond) { throw "FALHOU: $msg" }
  Write-Host "OK: $msg"
}
function Run-Json($path, [string[]]$cliArgs) {
  $out = & $path @cliArgs
  if ($LASTEXITCODE -ne 0) { throw "comando falhou ($LASTEXITCODE): $path $cliArgs`n$out" }
  return ($out | Out-String | ConvertFrom-Json)
}

$Exe = (Resolve-Path $Exe).Path
if (Test-Path $WorkRoot) { Remove-Item $WorkRoot -Recurse -Force }
$profile = Join-Path $WorkRoot "profile"
$roaming = Join-Path $profile "AppData\Roaming"
$local = Join-Path $profile "AppData\Local"
$gameDir = Join-Path $WorkRoot "minha-minecraft"
New-Item -ItemType Directory -Force $roaming, $local, $gameDir | Out-Null
# Perfil isolado: nada toca no utilizador real do runner.
$env:APPDATA = $roaming
$env:LOCALAPPDATA = $local
$env:USERPROFILE = $profile
$env:OneDrive = ""; $env:OneDriveConsumer = ""; $env:OneDriveCommercial = ""
$env:CA_LAUNCHER_NO_AUTO_UPDATE = "1"

# 1) O .exe descarregado arranca e diz a versao certa, sem Python
#    instalado a parte (a janela usa o embutido - passo 4 prova-o).
$v = (& $Exe --version | Out-String).Trim()
Assert ($LASTEXITCODE -eq 0 -and $v -eq $ExpectedVersion) "--version = $v"

# Metadados do .exe (Propriedades > Detalhes no Windows).
$vi = (Get-Item $Exe).VersionInfo
Write-Host "VersionInfo: Product=$($vi.ProductName) Company=$($vi.CompanyName) FileVersion=$($vi.FileVersion)"
Assert ($vi.ProductName -match "C_A Launcher") "metadados ProductName"
Assert ($vi.FileVersion -match [regex]::Escape($ExpectedVersion)) "metadados FileVersion"

$sha = (Get-FileHash $Exe -Algorithm SHA256).Hash.ToLower()
Write-Host "SHA256 do exe provado: $sha"

# 2) Instalacao silenciosa (sem admin) + atalhos + registo.
$install = Run-Json $Exe @("--install-app")
$installedExe = Join-Path $local "Programs\C_A-Launcher\C_A-Launcher.exe"
Assert (Test-Path $installedExe) "instalado em $installedExe"
Assert ($install.verified -eq $true) "copia instalada verificada (hash)"
$desktopLnk = Join-Path $profile "Desktop\C_A Launcher.lnk"
$startLnk = Join-Path $roaming "Microsoft\Windows\Start Menu\Programs\C_A Launcher.lnk"
Assert (Test-Path $desktopLnk) "atalho Ambiente de Trabalho"
Assert (Test-Path $startLnk) "atalho Menu Iniciar"
$reg = Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\C_A-Launcher"
Assert ($reg.DisplayName -eq "C_A Launcher") "registo DisplayName"
Assert ($reg.DisplayVersion -eq $ExpectedVersion) "registo DisplayVersion"
Assert ($reg.UninstallString -match "uninstall-app") "registo UninstallString"

# 3) Guardar conta + versao + pasta .minecraft + idioma (processos
#    separados, como fechar e abrir a janela).
Run-Json $installedExe @("--add-account", "TesteWin") | Out-Null
Run-Json $installedExe @("--select-version", "1.21.4") | Out-Null
Run-Json $installedExe @("--set-game-dir", $gameDir) | Out-Null
Run-Json $installedExe @("--set-language", "en") | Out-Null

# "Reinicio": processo novo le do disco.
$state = Run-Json $installedExe @("--check")
Assert ($state.config.activeAccount -eq "TesteWin") "conta persiste apos reinicio"
Assert ($state.config.selectedVersion -eq "1.21.4") "versao persiste apos reinicio"
Assert ($state.config.gameDir -eq $gameDir) "pasta .minecraft persiste apos reinicio"
Assert ($state.config.language -eq "en") "idioma persiste apos reinicio"
Assert ($state.version -eq $ExpectedVersion) "--check versao"

# 4) Self-test completo: Python+Tkinter embutido extrai e arranca,
#    janela Tk cria/fecha, auto-update mock, relatorio gravado.
$reportTxt = Join-Path $WorkRoot "relatorio-self-test.txt"
$report = Run-Json $installedExe @("--self-test", "--gui-probe", "--out", $reportTxt)
Assert ($report.ok -eq $true) "--self-test ok"
Assert (Test-Path $reportTxt) "relatorio .txt gravado"
$pyCheck = $report.checks | Where-Object { $_.name -eq "python-embutido-arranca-tkinter" }
Assert ($pyCheck -and $pyCheck.ok) "Python+Tkinter embutido arranca (sem Python instalado)"
$tkCheck = $report.checks | Where-Object { $_.name -eq "janela-tk-cria-e-fecha" }
Write-Host "janela Tk cria/fecha: ok=$($tkCheck.ok) $($tkCheck.detail)"
Get-Content $reportTxt | Write-Host

# 5) Desinstalar: programa/atalhos/registo saem, dados ficam.
Run-Json $installedExe @("--uninstall-app") | Out-Null
$deadline = (Get-Date).AddSeconds(30)
while ((Test-Path $installedExe) -and (Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 1
}
Assert (-not (Test-Path $installedExe)) "desinstalado: programa removido"
Assert (-not (Test-Path $desktopLnk)) "desinstalado: atalho removido"
Assert (-not (Test-Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\C_A-Launcher")) "desinstalado: registo removido"
$configJson = Join-Path $roaming "C_A-Launcher\config.json"
Assert (Test-Path $configJson) "desinstalado: dados ficam (config.json)"
$cfg = Get-Content $configJson -Raw | ConvertFrom-Json
Assert ($cfg.activeAccount -eq "TesteWin" -and $cfg.selectedVersion -eq "1.21.4" -and $cfg.gameDir -eq $gameDir) "desinstalado: conta/versao/pasta intactas"

# Resumo para artefacto do CI.
$summary = [ordered]@{
  ok = $true; version = $ExpectedVersion; exeSha256 = $sha
  productName = $vi.ProductName; fileVersion = $vi.FileVersion
  account = $cfg.activeAccount; selectedVersion = $cfg.selectedVersion
  gameDir = $cfg.gameDir; tkWindowProbe = [bool]$tkCheck.ok
  note = "windows-latest CI; nao e o PC real do amigo"
}
$summary | ConvertTo-Json | Set-Content (Join-Path $WorkRoot "windows-proof-summary.json")
Write-Host "PROVA WINDOWS OK (CI) - versao $ExpectedVersion sha256 $sha"
