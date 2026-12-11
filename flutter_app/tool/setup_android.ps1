# Generates the Android project files (android/) with `flutter create` and then
# lets the app reach the laptop server over plain HTTP on the local Wi-Fi.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Test-Path 'android')) {
  Write-Host '[..] Creating Android project files (flutter create)...'
  flutter create . --project-name arogyamitra --org com.arogyamitra --platforms android
  if ($LASTEXITCODE -ne 0) { throw 'flutter create failed' }
}

$m = 'android\app\src\main\AndroidManifest.xml'
$x = [IO.File]::ReadAllText($m)
if ($x -notmatch 'android.permission.INTERNET') {
  $x = $x -replace '<application', "<uses-permission android:name=`"android.permission.INTERNET`"/>`r`n    <application"
}
if ($x -notmatch 'usesCleartextTraffic') {
  $x = $x -replace '<application', '<application android:usesCleartextTraffic="true"'
}
$x = $x -replace 'android:label="arogyamitra"', 'android:label="ArogyaMitra"'
[IO.File]::WriteAllText((Resolve-Path $m), $x)
Write-Host '[OK] AndroidManifest.xml: INTERNET permission + local HTTP allowed.'
