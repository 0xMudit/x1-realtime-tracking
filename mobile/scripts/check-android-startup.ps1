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
  # Avoid am start -W. A provider crash can leave that command hanging on API 24.
  Invoke-X1Adb shell am start -n "$package/.MainActivity"
  # Slow emulators can accept the intent seconds before starting the process.
  # Only tolerate pidof's "not found" while waiting for the first PID.
  $deadline = [DateTime]::UtcNow.AddSeconds(30)
  do {
    Start-Sleep -Milliseconds 750
    $process = & adb -s $Serial shell pidof $package
    if ($LASTEXITCODE -notin 0,1) { throw "Cannot query the X1 process on $Serial" }
  } until ($process -or [DateTime]::UtcNow -ge $deadline)
  if (!$process) { throw "X1 did not start on launch $i. Check adb logcat -b crash." }
  Start-Sleep -Seconds 12
  $foreground = Invoke-X1Adb shell dumpsys activity activities
  if (!$process -or $process -ne (Invoke-X1Adb shell pidof $package) -or
      !($foreground -match '(?:topResumedActivity|mResumedActivity|ResumedActivity).*com\.mudit\.x1kashmir/\.MainActivity')) {
    throw "X1 did not stay in the foreground after launch $i. Check adb logcat -b crash."
  }
  Write-Output "Build $VersionCode stayed open after cold start $i."
}
