# Watch the yt-dlp bridge so a dead origin or a dropped tunnel announces itself
# instead of showing up as a failed download.
#
# Three independent checks, because they fail apart from each other:
#   origin   http://127.0.0.1:7860/health      the service stopped or wedged
#   tunnel   cloudflared service + metrics     the connector has no open edge
#            (cloudflared_tunnel_ha_connections on 127.0.0.1:20241)
#   public   https://bridge.lamptik.online/health   what a visitor actually gets
#
# A failing run raises a desktop toast (WinRT, no module to install) and writes
# a line to .scratch\bridge-watchdog.log. State lives in
# .scratch\bridge-watchdog-state.json so a long outage reminds you every 30
# minutes instead of every run, and recovery is announced once.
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
$scratch = Join-Path $root ".scratch"
$logFile = Join-Path $scratch "bridge-watchdog.log"
$stateFile = Join-Path $scratch "bridge-watchdog-state.json"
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

if (-not (Test-Path $scratch)) { New-Item -ItemType Directory -Path $scratch | Out-Null }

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

# 200 from curl, with a pinned-edge retry for the public host. `curl -o NUL`
# keeps the body out of the way; only the status code matters.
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
        if (-not $NoToast) { $state.lastNotify = $now.ToString("o") }
    }

    Log ("DOWN   {0}  [{1}]" -f ($problems -join "; "), $summary)
    $state.status = "down"
    $state.since = $since.ToString("o")
} else {
    if ($previous -eq "down") {
        $since = Get-Stamp $state.since
        $duration = if ($since) { Format-Duration ($now - $since).TotalMinutes } else { "a while" }
        Show-Toast "LampTik bridge recovered" "answering again after $duration"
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

if ($Install) {
    if ($status -eq "ok") {
        Show-Toast "Bridge watchdog installed" "checking every $taskIntervalMinutes min - bridge and tunnel healthy"
    }
}
