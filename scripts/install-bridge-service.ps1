# Register the yt-dlp bridge (127.0.0.1:7860) as a Windows service, so the
# origin is up at boot with nobody logged in.
#
# Why: cloudflared runs as a service and owns bridge.lamptik.online from boot,
# but the bridge itself only ever started from a logon task
# (scripts/bridge-autostart.ps1) or a hand-run python. After a reboot the tunnel
# therefore came up against a dead origin and every MP3 resolve failed until
# somebody logged in. This makes the origin a service too, so both halves of the
# pair start with Windows.
#
# A Windows service cannot point straight at python.exe (the SCM wants a process
# that answers its control handler), so the interpreter is wrapped by WinSW - a
# small .NET wrapper that reads the XML config sitting next to its own exe. The
# wrapper is downloaded once into scripts\bridge-service (gitignored as a whole,
# because the config beside it carries BRIDGE_SECRET) and reused.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-bridge-service.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-bridge-service.ps1 -Uninstall
#
# Needs an elevated shell: installing a service writes to the service database.
# Idempotent: re-running rewrites the config and restarts the service.
#
# Everything the service needs at runtime - the wrapper exe, its XML config and
# the live logs - lives in scripts\bridge-service, not in the throwaway .scratch:
# a cleared scratch directory must never leave an installed service unstartable.
# Deleting scripts\bridge-service does, and re-running this script restores it
# (it only downloads a wrapper that is missing).

param(
    [switch]$Uninstall
)

$ErrorActionPreference = "Continue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$root = Split-Path -Parent $PSScriptRoot
# Service runtime state sits beside the scripts; .scratch is still searched for
# the bridge's virtualenv below.
$serviceDir = Join-Path $PSScriptRoot "bridge-service"
$logFile = Join-Path $serviceDir "bridge-service-install.log"
$scratch = Join-Path $root ".scratch"
$serviceName = "lamptik-bridge"
$displayName = "LampTik yt-dlp bridge"
$port = 7860
$appDir = Join-Path $root "bridge"
# WinSW resolves its config by matching the exe name, so both share a base name.
$wrapper = Join-Path $serviceDir "$serviceName.exe"
$configPath = Join-Path $serviceDir "$serviceName.xml"
$runLogs = $serviceDir
$winswUrl = "https://github.com/winsw/winsw/releases/download/v2.14.2/WinSW-x64.exe"

if (-not (Test-Path $serviceDir)) { New-Item -ItemType Directory -Path $serviceDir | Out-Null }

function Log([string]$message) {
    $line = "{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $message
    Add-Content -Path $logFile -Value $line -Encoding utf8
}

function Fail([string]$message) {
    Log "ERROR $message"
    exit 1
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)
if (-not $isAdmin) {
    Fail "administrator rights required - this installs a Windows service, so run it from an elevated PowerShell"
}

if (-not (Test-Path $wrapper)) {
    Log "downloading the WinSW service wrapper"
    try {
        Invoke-WebRequest -Uri $winswUrl -OutFile $wrapper -UseBasicParsing -TimeoutSec 300
    } catch {
        Fail "could not download the service wrapper from $winswUrl : $($_.Exception.Message)"
    }
}

$service = Get-Service -Name $serviceName -ErrorAction SilentlyContinue

if ($Uninstall) {
    if ($service) {
        if ($service.Status -ne "Stopped") { Stop-Service -Name $serviceName -Force -ErrorAction SilentlyContinue }
        $output = & $wrapper uninstall 2>&1
        Log "uninstall: $($output -join ' ')"
    } else {
        Log "service $serviceName is not installed"
    }
    if (Test-Path $configPath) { Remove-Item -Path $configPath -Force -ErrorAction SilentlyContinue }
    Log "done"
    exit 0
}

# --- interpreter and app --------------------------------------------------
# Same order bridge-autostart.ps1 uses, so whichever venv exists wins.
$python = $null
foreach ($candidate in @(
        (Join-Path $scratch "bridge-venv\Scripts\python.exe"),
        (Join-Path $root "bridge\.venv\Scripts\python.exe"))) {
    if (Test-Path $candidate) { $python = $candidate; break }
}
if (-not $python) { Fail "python not found (expected .scratch\bridge-venv or bridge\.venv)" }
if (-not (Test-Path (Join-Path $appDir "app.py"))) { Fail "bridge\app.py is missing" }

# --- environment ----------------------------------------------------------
# The service runs as LocalSystem and never inherits this shell, so the values
# the bridge needs are copied from the gitignored .env.local into the wrapper
# config (also gitignored, and never printed).
function Read-EnvLocal {
    $values = @{}
    $envFile = Join-Path $root ".env.local"
    if (-not (Test-Path $envFile)) { return $values }
    foreach ($line in Get-Content -Path $envFile -Encoding utf8) {
        if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') {
            $values[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
        }
    }
    return $values
}

$envLocal = Read-EnvLocal
$passthrough = @(
    "BRIDGE_SECRET",
    "PUBLIC_BASE_URL",
    "YTDLP_PROXY",
    "YTDLP_COOKIES_BASE64",
    "FFMPEG_LOCATION",
    "YTDLP_REMOTE_COMPONENTS",
    "RESOLVE_TIMEOUT_S",
    "MP3_TIMEOUT_S"
)
$serviceEnv = @{ PORT = "$port"; PYTHONUNBUFFERED = "1" }
foreach ($name in $passthrough) {
    if ($envLocal.ContainsKey($name) -and $envLocal[$name]) { $serviceEnv[$name] = [string]$envLocal[$name] }
}
if ($serviceEnv.ContainsKey("BRIDGE_SECRET")) {
    Log "BRIDGE_SECRET taken from .env.local"
} else {
    Log "WARN BRIDGE_SECRET is not in .env.local - the service starts unsecured and production will answer 401"
}

# --- wrapper config -------------------------------------------------------
$xml = New-Object System.Xml.XmlDocument
$xml.AppendChild($xml.CreateXmlDeclaration("1.0", "utf-8", $null)) | Out-Null
$serviceElement = $xml.CreateElement("service")
$xml.AppendChild($serviceElement) | Out-Null

function Add-Setting([string]$name, [string]$value) {
    $element = $xml.CreateElement($name)
    $element.InnerText = $value
    $serviceElement.AppendChild($element) | Out-Null
}

Add-Setting "id" $serviceName
Add-Setting "name" $displayName
Add-Setting "description" "yt-dlp extraction and media stream origin for lamptik.online (127.0.0.1:$port)."
Add-Setting "executable" $python
Add-Setting "arguments" "app.py"
Add-Setting "workingdirectory" $appDir

foreach ($name in ($serviceEnv.Keys | Sort-Object)) {
    $environment = $xml.CreateElement("env")
    $environment.SetAttribute("name", $name)
    $environment.SetAttribute("value", $serviceEnv[$name])
    $serviceElement.AppendChild($environment) | Out-Null
}

# Boot-time start: cloudflared is Automatic too, and the origin must exist
# before the first request arrives.
Add-Setting "startmode" "Automatic"
# The tunnel outlives a crash: SCM restarts the service, so a reboot or a dead
# yt-dlp never leaves the hostname pointing at nothing.
$failure = $xml.CreateElement("onfailure")
$failure.SetAttribute("action", "restart")
$failure.SetAttribute("delay", "10 sec")
$serviceElement.AppendChild($failure) | Out-Null
Add-Setting "resetfailure" "1 hour"
Add-Setting "logpath" $runLogs
Add-Setting "loglevel" "info"

$logElement = $xml.CreateElement("log")
$logElement.SetAttribute("mode", "roll-by-size")
$size = $xml.CreateElement("sizeThreshold")
$size.InnerText = "10240"
$logElement.AppendChild($size) | Out-Null
$keep = $xml.CreateElement("keepFiles")
$keep.InnerText = "5"
$logElement.AppendChild($keep) | Out-Null
$serviceElement.AppendChild($logElement) | Out-Null

if (-not (Test-Path $runLogs)) { New-Item -ItemType Directory -Path $runLogs | Out-Null }

$settings = New-Object System.Xml.XmlWriterSettings
$settings.Indent = $true
$settings.Encoding = New-Object System.Text.UTF8Encoding($false)
$writer = [System.Xml.XmlWriter]::Create($configPath, $settings)
$xml.Save($writer)
$writer.Close()
Log "wrote $configPath"

# --- install --------------------------------------------------------------
if ($service) {
    if ($service.Status -ne "Stopped") { Stop-Service -Name $serviceName -Force -ErrorAction SilentlyContinue }
    $output = & $wrapper uninstall 2>&1
    Log "removed the previous installation: $($output -join ' ')"
    for ($i = 0; $i -lt 10 -and (Get-Service -Name $serviceName -ErrorAction SilentlyContinue); $i++) {
        Start-Sleep -Seconds 1
    }
}

# A hand-started bridge still holds the port and would make the service fail to
# bind, so free it now that nothing service-owned is running.
foreach ($connection in @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)) {
    $process = Get-Process -Id $connection.OwningProcess -ErrorAction SilentlyContinue
    if (-not $process) { continue }
    if ($process.ProcessName -notlike "python*") {
        Log "WARN port $port is held by $($process.ProcessName) pid $($process.Id) - leaving it alone"
        continue
    }
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    Log "stopped the hand-started bridge pid $($process.Id) so the service can own :$port"
}
Start-Sleep -Seconds 2

$output = & $wrapper install 2>&1
Log "install: $($output -join ' ')"
$service = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
if (-not $service) { Fail "the service did not register - see the install output above" }

$config = & sc.exe qc $serviceName 2>&1
Log ("service config: " + (($config | Where-Object { $_ -match "START_TYPE|SERVICE_START_NAME" }) -join " "))

Start-Service -Name $serviceName -ErrorAction SilentlyContinue
Log "start requested"

# --- verify ---------------------------------------------------------------
# A registered service is not a working origin: wait for /health itself.
$health = $null
for ($i = 0; $i -lt 30 -and -not $health; $i++) {
    Start-Sleep -Seconds 2
    try {
        $response = Invoke-RestMethod -Uri "http://127.0.0.1:$port/health" -TimeoutSec 5
        if ($response.status -eq "ok") { $health = $response }
    } catch {
        # still starting
    }
}

if (-not $health) {
    Log "ERROR the service started but :$port/health never answered - see $runLogs"
    exit 1
}

$status = (Get-Service -Name $serviceName).Status
Log "service $serviceName is $status; health secured=$($health.secured) mp3=$($health.mp3) ytdlp=$($health.ytdlp)"
if ($serviceEnv.ContainsKey("BRIDGE_SECRET") -and -not $health.secured) {
    Log "ERROR the bridge reports secured=false although BRIDGE_SECRET was copied - production resolves will answer 401"
    exit 1
}
Log "done"
exit 0
