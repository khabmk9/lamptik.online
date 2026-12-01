# Watch the yt-dlp bridge so a dead origin or a dropped tunnel announces itself
# instead of showing up as a failed download.
#
# Three independent checks, because they fail apart from each other:
#   origin   http://127.0.0.1:7860/health      the service stopped or wedged
#   tunnel   cloudflared service + metrics     the connector has no open edge
#            (cloudflared_tunnel_ha_connections on 127.0.0.1:20241)
#   public   https://bridge.lamptik.online/health   what a visitor actually gets
#
# A failing run raises a desktop toast (WinRT, no module to install) and posts
# the same message to the phone channel configured in .env.local (ntfy, Discord,
# Slack or Telegram). A line goes to scripts\bridge-service\bridge-watchdog.log
# and state lives in scripts\bridge-service\bridge-watchdog-state.json, so a
# long outage reminds you every 30 minutes instead of every run, and recovery is
# announced once.
#
# A toast dies with the machine, so an off-machine channel matters:
#   BRIDGE_ALERT_WEBHOOK   ntfy topic URL, Discord/Slack webhook, or any URL
#                          that accepts a POST - alert arrives on the phone
#   TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID   Telegram instead, or as well
#   BRIDGE_HEARTBEAT_URL   Healthchecks-style ping URL; every run pings it, so
#                          a PC that is off or offline stops pinging and the
#                          service raises the alarm from outside the house
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/bridge-watchdog.ps1 -Install
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/bridge-watchdog.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/bridge-watchdog.ps1 -Uninstall
#
# -Install registers a Scheduled Task (lamptik-bridge-watchdog) that runs the
# check every two minutes in your session. It is not a service on purpose: a
# toast needs a logged-in session, and it needs no administrator rights. The
# flip side is that a machine nobody is logged into reports nothing - the log
# picks up on the first run after you sign back in.

param(
    [switch]$Install,
    [switch]$Uninstall,
    [switch]$NoToast,
    [string]$LocalUrl = "http://127.0.0.1:7860/health",
    [string]$PublicUrl = "https://bridge.lamptik.online/health",
    [string]$MetricsUrl = "http://127.0.0.1:20241/metrics"
)

$ErrorActionPreference = "Continue"

$root = Split-Path -Parent $PSScriptRoot
# Beside the scripts (gitignored), never in the throwaway .scratch: the log is
# the outage history, and clearing scratch would erase it.
$runtimeDir = Join-Path $PSScriptRoot "bridge-service"
$logFile = Join-Path $runtimeDir "bridge-watchdog.log"
$stateFile = Join-Path $runtimeDir "bridge-watchdog-state.json"
$taskName = "lamptik-bridge-watchdog"
$taskIntervalMinutes = 2
$remindMinutes = 30
$heartbeatHours = 12

# The anycast addresses the named tunnel resolves to. A flaky LAN resolver made
# a live tunnel look dead here before, so a failed lookup is retried against
# these instead of being reported as an outage.
$pinnedEdges = @("104.16.231.132", "104.16.232.132")

# Toasts have to be sent under a registered AppUserModelID; PowerShell's own is
# the one identifier every Windows 10/11 box already has.
$toastAppId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'

if (-not (Test-Path $runtimeDir)) { New-Item -ItemType Directory -Path $runtimeDir | Out-Null }

# --- alert channels -------------------------------------------------------
# The scheduled task runs as you, so it can read the gitignored .env.local that
# the site and the bridge installer use. Missing values simply disable a
# channel; nothing here is ever printed.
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
$alertWebhook = if ($envLocal["BRIDGE_ALERT_WEBHOOK"]) { [string]$envLocal["BRIDGE_ALERT_WEBHOOK"] } else { "" }
$telegramToken = if ($envLocal["TELEGRAM_BOT_TOKEN"]) { [string]$envLocal["TELEGRAM_BOT_TOKEN"] } else { "" }
$telegramChat = if ($envLocal["TELEGRAM_CHAT_ID"]) { [string]$envLocal["TELEGRAM_CHAT_ID"] } else { "" }
$heartbeatUrl = if ($envLocal["BRIDGE_HEARTBEAT_URL"]) { [string]$envLocal["BRIDGE_HEARTBEAT_URL"] } else { "" }

function Log([string]$message) {
    $line = "{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $message
    if ((Test-Path $logFile) -and (Get-Item $logFile).Length -gt 512KB) {
        Move-Item -Path $logFile -Destination "$logFile.1" -Force -ErrorAction SilentlyContinue
    }
    Add-Content -Path $logFile -Value $line -Encoding utf8
}

function Show-Toast([string]$title, [string]$body) {
    if ($NoToast) {
        Log "toast suppressed: $title - $body"
        return
    }
    try {
        [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
        $template = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent(
            [Windows.UI.Notifications.ToastTemplateType]::ToastText02
        )
        $texts = $template.GetElementsByTagName("text")
        $texts.Item(0).AppendChild($template.CreateTextNode($title)) | Out-Null
        $texts.Item(1).AppendChild($template.CreateTextNode($body)) | Out-Null
        $toast = [Windows.UI.Notifications.ToastNotification]::new($template)
        [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($toastAppId).Show($toast)
    } catch {
        # A silently missing toast would defeat the point, so say so in the log.
        Log "WARN could not show a toast: $($_.Exception.Message)"
    }
}

# The off-machine half: the same warning, to whatever phone channel is
# configured. A channel that fails is logged and never stops the check - one
# dead notifier must not hide the other.
function Send-Alert([string]$title, [string]$body) {
    $message = "{0}: {1}" -f $title, $body
    $delivered = @()
    $curl = Join-Path $env:SystemRoot "System32\curl.exe"

    if ($telegramToken -and $telegramChat) {
        try {
            $payload = @{ chat_id = $telegramChat; text = $message } | ConvertTo-Json -Compress
            Invoke-RestMethod -Uri ("https://api.telegram.org/bot{0}/sendMessage" -f $telegramToken) `
                -Method Post -ContentType "application/json; charset=utf-8" `
                -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -TimeoutSec 15 | Out-Null
            $delivered += "telegram"
        } catch {
            Log "WARN telegram alert failed: $($_.Exception.Message)"
        }
    }

    if ($alertWebhook) {
        try {
            if ($alertWebhook -match "discord(app)?\.com/api/webhooks") {
                $payload = @{ content = $message } | ConvertTo-Json -Compress
                & $curl -s -m 15 -X POST -H "Content-Type: application/json" -d $payload $alertWebhook | Out-Null
            } elseif ($alertWebhook -match "hooks\.slack\.com") {
                $payload = @{ text = $message } | ConvertTo-Json -Compress
                & $curl -s -m 15 -X POST -H "Content-Type: application/json" -d $payload $alertWebhook | Out-Null
            } else {
                # ntfy and any plain endpoint: the body is the message, the
                # title and priority ride in headers.
                & $curl -s -m 15 -X POST -H "Title: $title" -H "Priority: high" -H "Tags: warning" `
                    -d $body $alertWebhook | Out-Null
            }
            if ($LASTEXITCODE -ne 0) { throw "the endpoint answered curl exit $LASTEXITCODE" }
            $delivered += "webhook"
        } catch {
            Log "WARN webhook alert failed: $($_.Exception.Message)"
        }
    }

    if ($delivered.Count -gt 0) { Log "alert sent via $($delivered -join '+')" }
    return ($delivered.Count -gt 0)
}

# Dead-man's switch: a Healthchecks-style check expects a ping every run. When
# the PC is off or the line is down there is no ping, and the service - which
# lives outside this house - is what tells you. `/fail` reports a problem
# immediately instead of waiting for the grace time to expire.
function Send-Heartbeat([bool]$healthy) {
    if (-not $heartbeatUrl) { return }
    $uri = $heartbeatUrl.TrimEnd('/')
    if (-not $healthy) { $uri = "$uri/fail" }
    try {
        Invoke-WebRequest -Uri $uri -UseBasicParsing -TimeoutSec 10 | Out-Null
    } catch {
        Log "WARN heartbeat ping failed: $($_.Exception.Message)"
    }
}

# 200 from curl, with a pinned-edge retry for the public host.
function Test-Url([string]$uri, [string]$pinHost = $null) {
    $curl = Join-Path $env:SystemRoot "System32\curl.exe"
    if (-not (Test-Path $curl)) {
        try {
            return (Invoke-WebRequest -Uri $uri -UseBasicParsing -TimeoutSec 8).StatusCode -eq 200
        } catch {
            return $false
        }
    }
    for ($attempt = 0; $attempt -lt 2; $attempt++) {
        if ($attempt -eq 1 -and -not $pinHost) { break }
        $arguments = @("-s", "-o", "NUL", "-w", "%{http_code}", "-m", "8")
        if ($attempt -eq 1) {
            foreach ($ip in $pinnedEdges) {
                $code = & $curl @arguments --resolve "${pinHost}:443:$ip" $uri
                if ($LASTEXITCODE -eq 0 -and $code -eq "200") { return $true }
            }
            break
        }
        $code = & $curl @arguments $uri
        if ($LASTEXITCODE -eq 0 -and $code -eq "200") { return $true }
    }
    return $false
}

# Number of edge connections this tunnel holds, or $null when the metrics
# endpoint is off (older configs), in which case only the service state and the
# public probe speak.
function Get-TunnelConnections {
    $curl = Join-Path $env:SystemRoot "System32\curl.exe"
    try {
        $body = & $curl -s -m 5 $MetricsUrl
        if ($LASTEXITCODE -ne 0 -or -not $body) { return $null }
        $line = @($body -split "`n" | Where-Object { $_ -match '^cloudflared_tunnel_ha_connections\s+\d+' })
        if ($line.Count -eq 0) { return $null }
        return [int]([regex]::Match($line[0], '(\d+)\s*$').Groups[1].Value)
    } catch {
        return $null
    }
}

function Read-State {
    $state = @{ status = $null; since = $null; lastNotify = $null; lastOk = $null }
    if (-not (Test-Path $stateFile)) { return $state }
    try {
        $saved = Get-Content -Path $stateFile -Raw | ConvertFrom-Json
        foreach ($name in @("status", "since", "lastNotify", "lastOk")) {
            if ($saved.PSObject.Properties.Name -contains $name -and $saved.$name) { $state[$name] = [string]$saved.$name }
        }
    } catch {
        Log "WARN could not read $stateFile : $($_.Exception.Message)"
    }
    return $state
}

function Write-State($state) {
    try {
        $state | ConvertTo-Json | Set-Content -Path $stateFile -Encoding utf8
    } catch {
        Log "WARN could not write $stateFile : $($_.Exception.Message)"
    }
}

function Get-Stamp([string]$value) {
    if (-not $value) { return $null }
    try { return [datetime]::Parse($value, [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::RoundtripKind) } catch { return $null }
}

function Format-Duration([double]$minutes) {
    if ($minutes -lt 1) { return "under a minute" }
    if ($minutes -lt 120) { return "$([int]$minutes) min" }
    return "$([math]::Round($minutes / 60, 1)) h"
}

# --- install / uninstall --------------------------------------------------
if ($Uninstall) {
    if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
        Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
        Log "scheduled task $taskName removed"
    } else {
        Log "scheduled task $taskName was not registered"
    }
    exit 0
}

if ($Install) {
    $scriptPath = $PSCommandPath
    if (-not $scriptPath) { $scriptPath = Join-Path $PSScriptRoot "bridge-watchdog.ps1" }
    $action = New-ScheduledTaskAction -Execute "powershell.exe" `
        -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $scriptPath)
    # 3650 days rather than [TimeSpan]::MaxValue, which some builds reject when
    # the task XML is written.
    $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) `
        -RepetitionInterval (New-TimeSpan -Minutes $taskIntervalMinutes) `
        -RepetitionDuration (New-TimeSpan -Days 3650)
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
        -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
    $principal = New-ScheduledTaskPrincipal -UserId ("{0}\{1}" -f $env:USERDOMAIN, $env:USERNAME) `
        -LogonType Interactive -RunLevel Limited
    try {
        Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger `
            -Settings $settings -Principal $principal -Force `
            -Description "Warns when bridge.lamptik.online stops answering or the Cloudflare tunnel loses its connections." | Out-Null
        Log "scheduled task $taskName registered: every $taskIntervalMinutes min, runs while you are logged on"
    } catch {
        Log "ERROR could not register $taskName : $($_.Exception.Message)"
        exit 1
    }
}

# --- one check ------------------------------------------------------------
$now = Get-Date
$state = Read-State
$problems = @()
$detail = @()

if (Test-Url $LocalUrl) {
    $detail += "origin ok"
} else {
    $problems += "origin $LocalUrl is not answering"
    $detail += "origin down"
}

$tunnelService = Get-Service -Name "cloudflared" -ErrorAction SilentlyContinue
$connections = Get-TunnelConnections
if (-not $tunnelService) {
    $problems += "the cloudflared service is not installed"
    $detail += "tunnel service absent"
} elseif ($tunnelService.Status -ne "Running") {
    $problems += "the cloudflared service is $($tunnelService.Status)"
    $detail += "tunnel service $($tunnelService.Status.ToLower())"
} elseif ($null -ne $connections -and $connections -lt 1) {
    $problems += "the tunnel has no active edge connection"
    $detail += "0 connections"
} elseif ($null -eq $connections) {
    $detail += "tunnel metrics unavailable"
} else {
    $detail += "$connections connections"
}

if (Test-Url $PublicUrl ([Uri]$PublicUrl).Host) {
    $detail += "public ok"
} else {
    $problems += "$PublicUrl is not answering"
    $detail += "public down"
}

$status = if ($problems.Count -eq 0) { "ok" } else { "down" }
$previous = $state.status
$summary = ($detail -join ", ")

if ($status -eq "down") {
    $since = Get-Stamp $state.since
    if ($previous -ne "down" -or -not $since) { $since = $now }
    $lastNotify = Get-Stamp $state.lastNotify
    $notifyDue = (-not $lastNotify) -or (($now - $lastNotify).TotalMinutes -ge $remindMinutes)

    if ($notifyDue) {
        $title = if ($previous -eq "down") { "LampTik bridge still down" } else { "LampTik bridge down" }
        $body = ($problems -join "; ")
        if ($previous -eq "down") { $body = "down for $(Format-Duration ($now - $since).TotalMinutes) - $body" }
        Show-Toast $title $body
        if ($NoToast) {
            # -NoToast is the test switch: log only, so a simulated outage can
            # never page the phone.
            Log "alert suppressed (-NoToast): $title - $body"
        } else {
            Send-Alert $title $body | Out-Null
            $state.lastNotify = $now.ToString("o")
        }
    }

    Log ("DOWN   {0}  [{1}]" -f ($problems -join "; "), $summary)
    $state.status = "down"
    $state.since = $since.ToString("o")
} else {
    if ($previous -eq "down") {
        $since = Get-Stamp $state.since
        $duration = if ($since) { Format-Duration ($now - $since).TotalMinutes } else { "a while" }
        Show-Toast "LampTik bridge recovered" "answering again after $duration"
        if (-not $NoToast) { Send-Alert "LampTik bridge recovered" "answering again after $duration" | Out-Null }
        Log ("UP     recovered after {0}  [{1}]" -f $duration, $summary)
        $state.since = $null
        $state.lastNotify = $null
    } else {
        $lastOk = Get-Stamp $state.lastOk
        if ((-not $lastOk) -or (($now - $lastOk).TotalHours -ge $heartbeatHours)) {
            Log "ok     $summary"
        }
    }
    $state.status = "ok"
    $state.lastOk = $now.ToString("o")
}

Write-State $state
Send-Heartbeat ($status -eq "ok")

if ($Install) {
    if ($status -eq "ok") {
        Show-Toast "Bridge watchdog installed" "checking every $taskIntervalMinutes min - bridge and tunnel healthy"
    }
}
