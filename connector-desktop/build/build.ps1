# Builds GoTradeBuddies Connector: tests, the frozen app (PyInstaller) and the installer (Inno Setup), then copies the installer where the
# local TradeAxis serves it (public/connector, git-ignored) and prints its SHA-256. Run from anywhere: powershell -File build\build.ps1
# P2K.9: -Channel production -Server https://... builds for one fixed address; it needs a production release key and Authenticode signing
# ($env:TRADEAXIS_SIGN_COMMAND, docs/backend/code-signing.md). -Python uses an existing environment. -NoPublish leaves public\connector alone.
param([ValidateSet("local", "production")][string]$Channel = "local", [string]$Server = "http://localhost:3000", [string]$Python = "", [switch]$NoPublish)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$sign = $env:TRADEAXIS_SIGN_COMMAND  # signs and timestamps the file named by $f, for example: signtool sign /fd SHA256 /tr <url> /td SHA256 $f
if ($Channel -eq "production") {
  if ($Server -notmatch "^https://[A-Za-z0-9.-]+(:\d+)?$") { throw "A production build needs -Server with an https address" }
  if (-not $sign) { throw "A production build must be Authenticode-signed (TRADEAXIS_SIGN_COMMAND)" }
  if (-not ((Get-Content tradeaxis_connector\release_keys.json -Raw | ConvertFrom-Json).keys | Where-Object channel -eq "production")) { throw "No production release key exists yet" }
}
if (-not $Python) {
  # The Python that goes into the app, with its OpenSSL: python.org's own Windows build, pinned by its published SHA-256 and installed nowhere.
  $runtime = @{ version = "3.14.11"; sha256 = "3cc72b5a42e613a1927f9fcf8c595760164fb488ec86db37bda4d6c6f0e75d6e" }
  $folder = "$root\.runtime\$($runtime.version)"
  if (-not (Test-Path "$folder\python.exe")) {
    $zip = Join-Path $env:TEMP "tradeaxis-python-$($runtime.version).zip"
    Invoke-WebRequest -UseBasicParsing "https://www.python.org/ftp/python/$($runtime.version)/python-$($runtime.version)-amd64.zip" -OutFile $zip
    if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $runtime.sha256) { Remove-Item $zip; throw "The downloaded Python is not the pinned one" }
    New-Item -ItemType Directory -Force $folder | Out-Null
    & "$env:SystemRoot\System32\tar.exe" -xf $zip -C $folder
    Remove-Item $zip
  }
  $Python = "$folder\venv\Scripts\python.exe"
  if (-not (Test-Path $Python)) { & "$folder\python.exe" -m venv "$folder\venv" }
  & $Python -m pip install --disable-pip-version-check -q -r requirements-dev.txt
  if ($LASTEXITCODE -ne 0) { throw "Dependencies could not be installed" }
}
& $Python -m pytest -q tests
if ($LASTEXITCODE -ne 0) { throw "Connector tests failed" }
$config = "$root\tradeaxis_connector\build_config.json"
[IO.File]::WriteAllText($config, (@{ channel = $Channel; server = $Server } | ConvertTo-Json))
try {
# P2J-R1: compile the optional screenshot component with an installed MetaEditor. Without one the connector compiles it at install time
# with the terminal's own MetaEditor.
$editor = @("$env:ProgramFiles\MetaTrader 5\MetaEditor64.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($editor) {
  Remove-Item mql5\TradeAxisCapture.ex5 -ErrorAction SilentlyContinue
  Start-Process -FilePath $editor -ArgumentList "/compile:`"$root\mql5\TradeAxisCapture.mq5`"", "/log:`"$root\mql5\compile.log`"" -Wait | Out-Null
  if (-not (Test-Path mql5\TradeAxisCapture.ex5)) { throw "TradeAxis Capture did not compile (mql5\compile.log)" }
} else { Write-Warning "MetaEditor not found: the installer ships the capture source only." }
& $Python -m PyInstaller --noconfirm --clean --distpath dist --workpath build\work build\TradeAxisConnector.spec
if ($LASTEXITCODE -ne 0) { throw "PyInstaller failed" }
} finally { Remove-Item $config -ErrorAction SilentlyContinue }
function Invoke-Sign($file) {
  & cmd /c $sign.Replace('$f', "`"$file`"")
  if ($LASTEXITCODE -ne 0) { throw "Signing failed: $file" }
  $s = Get-AuthenticodeSignature $file
  if ($s.Status -ne "Valid" -or -not $s.TimeStamperCertificate) { throw "Not validly signed and timestamped: $file" }
}
if ($sign) { Invoke-Sign "$root\dist\TradeAxisConnector\TradeAxisConnector.exe" }
# What is inside: no secret, no unexpected program, no excluded component; and the SBOM.
& $Python build\inspect_build.py dist\TradeAxisConnector dist\TradeAxisConnector.cdx.json
if ($LASTEXITCODE -ne 0) { throw "The build contains something it must not contain" }
$iscc = @("$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe", "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw "Inno Setup 6 is not installed (winget install JRSoftware.InnoSetup --scope user)" }
$version = [regex]::Match((Get-Content tradeaxis_connector\__init__.py -Raw), '__version__ = "([\d.]+)"').Groups[1].Value
$options = @("/Q", "/DAppVersion=$version")
if ($sign) { $options += "/DSign", "/Srelease=$sign" }
& $iscc @options build\installer.iss
if ($LASTEXITCODE -ne 0) { throw "Inno Setup failed" }
$setup = Join-Path $root "dist\GoTradeBuddiesConnectorSetup.exe"
if ($sign) { $s = Get-AuthenticodeSignature $setup; if ($s.Status -ne "Valid" -or -not $s.TimeStamperCertificate) { throw "Setup is not validly signed" } }
if ($NoPublish) { "Installer: $setup"; return }
$public = Join-Path (Split-Path -Parent $root) "public\connector"
Copy-Item $setup $public -Force
$hash = (Get-FileHash $setup -Algorithm SHA256).Hash.ToLower()
"{0} *GoTradeBuddiesConnectorSetup.exe" -f $hash | Set-Content -Encoding ascii (Join-Path $public "GoTradeBuddiesConnectorSetup.exe.sha256")
# What TradeAxis shows next to the download (src/server/installer.ts checks it against the file it really serves).
$commit = (git rev-parse HEAD) + $(if (git status --porcelain -- .) { "-modified" })
$installed = (Get-ChildItem dist\TradeAxisConnector -Recurse -File | Measure-Object Length -Sum).Sum
$manifest = @{ version = $version; bytes = (Get-Item $setup).Length; sha256 = $hash; channel = $Channel; installedBytes = $installed; authenticode = [bool]$sign
  commit = $commit } | ConvertTo-Json
[IO.File]::WriteAllText((Join-Path $public "GoTradeBuddiesConnectorSetup.json"), $manifest)
"Installer: $setup ($([math]::Round((Get-Item $setup).Length / 1MB, 1)) MB) sha256 $hash"
"Next: node scripts\release\connector.mjs sign (docs/backend/connector-distribution.md). Until then no connector accepts this file as an update."
