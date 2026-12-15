# Use only with a dedicated Android test emulator. Does not clear application data.
param(
  [Parameter(Mandatory)][ValidatePattern('^emulator-\d+$')][string]$Serial,
  [Parameter(Mandatory)][int]$VersionCode,
  [ValidateRange(1,10)][int]$Runs = 3
)

$ErrorActionPreference = 'Stop'
$package = 'com.mudit.x1kashmir'
function Invoke-X1Adb {
  $result = & adb -s $Serial @args
  if ($LASTEXITCODE -ne 0) { throw "adb command failed for $Serial" }
  return $result
}

if ((Invoke-X1Adb shell getprop sys.boot_completed).Trim() -ne '1') {
  throw 'Wait for Android to finish booting.'
}
$installed = Invoke-X1Adb shell dumpsys package $package
if (!($installed -match "versionCode=$VersionCode\b")) {
  throw "Expected X1 Kashmir build $VersionCode"
}
for ($i = 1; $i -le $Runs; $i++) {
  Invoke-X1Adb shell am force-stop $package
  $launch = Invoke-X1Adb shell am start -W -n "$package/.MainActivity"
  if (!($launch -match 'Status: ok')) { throw 'Android rejected launch' }
  # Android can return Status: ok even if its initialization provider then crashes.
  $process = Invoke-X1Adb shell pidof $package
  Start-Sleep -Seconds 12
  $foreground = Invoke-X1Adb shell dumpsys activity activities
  if (!$process -or $process -ne (Invoke-X1Adb shell pidof $package) -or
      !($foreground -match '(?:topResumedActivity|mResumedActivity|ResumedActivity).*com\.mudit\.x1kashmir/\.MainActivity')) {
    throw "X1 did not stay in the foreground after launch $i. Check adb logcat -b crash."
  }
  Write-Output "Build $VersionCode stayed open after cold start $i."
}
