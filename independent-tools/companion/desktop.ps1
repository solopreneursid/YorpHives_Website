# Windows local companion, requires Node 22+ and installed FFmpeg for image conversion.
param([Parameter(ValueFromRemainingArguments=$true)][string[]]$Files)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$node = Get-Command node -ErrorAction Stop
$cli = Join-Path $PSScriptRoot 'yhconvert.mjs'
if (-not $Files) {
  $picker = New-Object System.Windows.Forms.OpenFileDialog
  $picker.Multiselect = $true
  $picker.Filter = 'Images|*.jpg;*.jpeg;*.png;*.webp|All files|*.*'
  if ($picker.ShowDialog() -ne 'OK') { exit 0 }
  $Files = $picker.FileNames
}
$preset = New-Object System.Windows.Forms.OpenFileDialog
$preset.Title = 'Choose exported conversion preset'
$preset.Filter = 'Preset JSON|*.json'
if ($preset.ShowDialog() -ne 'OK') { exit 0 }
$result = & $node.Source $cli convert --preset $preset.FileName -- @Files 2>&1 | Out-String
$code = $LASTEXITCODE
[void][System.Windows.Forms.MessageBox]::Show($result, "YorpHives Convert (exit $code)")
exit $code
