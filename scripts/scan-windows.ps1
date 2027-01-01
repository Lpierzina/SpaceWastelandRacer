# Scans a packaged Windows build with Microsoft Defender, before it can be downloaded (.github/workflows/desktop.yml).
#   pwsh scripts/scan-windows.ps1 release/win-unpacked
# Stops the build when Defender finds a threat, when a scan doesn't finish, or when the scanner can't be trusted: it
# first has to catch a harmless file made for testing virus scanners. It removes nothing and sends no files anywhere.
param([Parameter(Mandatory)][string]$Folder)
$ErrorActionPreference = 'Stop'; $PSNativeCommandUseErrorActionPreference = $false
$Folder = (Resolve-Path $Folder).Path
$summary = $env:GITHUB_STEP_SUMMARY ? $env:GITHUB_STEP_SUMMARY : [IO.Path]::GetTempFileName()
function Say($text) { Write-Host $text; Add-Content $summary $text }
function Stop-Build($why) { Say "**Stopped, nothing to download:** $why"; Write-Host "::error::$why"; exit 1 }

# Defender updates itself into a folder per version: take the newest (next to them can be one named CurrentVersion)
$tools = @(Get-ChildItem "$env:ProgramData\Microsoft\Windows Defender\Platform\*\MpCmdRun.exe" -ErrorAction SilentlyContinue |
  Sort-Object { if ($_.Directory.Name -match '^\d+(\.\d+){1,3}') { [version]$Matches[0] } else { [version]'0.0' } } -Descending | ForEach-Object FullName)
$tool = @($tools + "$env:ProgramFiles\Windows Defender\MpCmdRun.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $tool) { Stop-Build 'Microsoft Defender is not on this machine, so nothing was scanned.' }

Write-Host "Scanning with $tool"

# today's list of known threats
foreach ($try in 1..3) { & $tool -SignatureUpdate | Out-Host; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 10 }
$state = Get-MpComputerStatus
if (-not $state.AMServiceEnabled) { Stop-Build 'Microsoft Defender is switched off on this machine, so nothing was scanned.' }
if ($state.AntivirusSignatureAge -gt 7) { Stop-Build "Defender's list of known threats is $($state.AntivirusSignatureAge) days old and could not be updated." }

# -DisableRemediation: reports what it finds and leaves it there, looks inside archives, and ignores the exclusions
# GitHub sets on its machines (whole drives, so an ordinary scan would skip everything and still say "no threats")
function Scan($path) {
  $out = (& $tool -Scan -ScanType 3 -File $path -DisableRemediation) -join "`n"; $code = $LASTEXITCODE
  Write-Host $out
  if ($code -eq 0 -and $out -match 'found no threats') { return @{ clean = $true; names = @() } }
  $names = @([regex]::Matches($out, '(?m)^Threat\s*:\s*(.+?)\s*$') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
  if (-not $names -and $out -notmatch 'found \d+ threats') { Stop-Build "The scan of $path did not finish (code $code)." }
  return @{ clean = $false; names = $names }
}

$temp = Join-Path ([IO.Path]::GetTempPath()) "scan-$PID"; New-Item -ItemType Directory $temp | Out-Null
try {
  # does it catch anything at all? (the EICAR test file: text every scanner reports; in two halves, so this script isn't)
  [IO.File]::WriteAllText("$temp\test.com", 'X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-' + 'ANTIVIRUS-TEST-FILE!$H+H*')
  if ((Scan "$temp\test.com").clean) { Stop-Build 'The scanner did not notice the test file, so its answer about the game means nothing.' }
  Remove-Item "$temp\test.com" -ErrorAction SilentlyContinue

  # the folder as it is handed out, then the game's own files unpacked from their one big file
  $results = @(Scan $Folder)
  npx --no-install asar extract "$Folder\resources\app.asar" "$temp\app"; if ($LASTEXITCODE) { Stop-Build 'The game''s files could not be unpacked for the scan.' }
  $results += Scan "$temp\app"
  $files = @(Get-ChildItem $Folder, "$temp\app" -Recurse -File).Count
} finally { Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue }

Say "### Microsoft Defender: $(Split-Path $Folder -Leaf)"
$bad = @($results | Where-Object { -not $_.clean })
if ($bad) { Stop-Build "Defender found: $((@($bad.names) | Select-Object -Unique) -join ', ')" }
Say "**No threats found** in $files files. The scanner was tried on a test file first, and caught it."
Say "Threat list $($state.AntivirusSignatureVersion) of $($state.AntivirusSignatureLastUpdated.ToUniversalTime().ToString('yyyy-MM-dd HH:mm')) UTC, engine $($state.AMEngineVersion)."
exit 0
