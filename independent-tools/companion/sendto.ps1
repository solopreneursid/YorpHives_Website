# Optional per-user Windows Explorer Send To integration. No administrator access or policy bypass.
[CmdletBinding()]
param([ValidateSet('Install','Uninstall')][string]$Action = 'Install')
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'Windows is required.' }
$desktop = (Resolve-Path (Join-Path $PSScriptRoot 'desktop.ps1')).Path
$sendTo = [Environment]::GetFolderPath('SendTo')
if (-not $sendTo -or -not (Test-Path -LiteralPath $sendTo -PathType Container)) { throw 'Send To folder unavailable.' }
$path = Join-Path $sendTo 'YorpHives Convert.lnk'
$exe = (Get-Command powershell.exe -ErrorAction Stop).Source
$argsString = '-NoProfile -File "' + $desktop + '"'
$shell = New-Object -ComObject WScript.Shell
if (Test-Path -LiteralPath $path) {
    $existing = $shell.CreateShortcut($path)
    if ($existing.TargetPath -ne $exe -or $existing.Arguments -ne $argsString) { throw 'Existing shortcut differs; refusing to modify it.' }
    if ($Action -eq 'Uninstall') { Remove-Item -LiteralPath $path; Write-Output 'YorpHives Send To shortcut removed.' } else { Write-Output 'Shortcut already installed.' }
} elseif ($Action -eq 'Install') {
    $null = Get-Command node -ErrorAction Stop
    $shortcut = $shell.CreateShortcut($path)
    $shortcut.TargetPath = $exe
    $shortcut.Arguments = $argsString
    $shortcut.WorkingDirectory = $PSScriptRoot
    $shortcut.Description = 'Convert selected images locally using a YorpHives preset'
    $shortcut.Save()
    Write-Output 'Installed. Use Explorer > Send to > YorpHives Convert.'
} else { Write-Output 'Shortcut not installed.' }
