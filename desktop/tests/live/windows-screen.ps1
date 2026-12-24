# Makes a Windows runner ready for the live test and what is beside it (run.mjs, answers.mjs, long.mjs): WebView2, which
# the app's installer brings where Windows has none and the bare program can't (0.0.0.0 is what an uninstalled one
# leaves behind), a larger screen that stays on, and only the test's own windows on it. Only for a runner: it changes the screen.
$key = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
function Installed {
  "HKLM:\SOFTWARE\WOW6432Node\$key", "HKLM:\SOFTWARE\$key", "HKCU:\Software\$key" |
    ForEach-Object { (Get-ItemProperty $_ -ErrorAction SilentlyContinue).pv } | Where-Object { $_ -and $_ -ne '0.0.0.0' } | Select-Object -First 1
}
if (-not (Installed)) {
  Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile "$env:RUNNER_TEMP\webview2.exe" -UseBasicParsing
  $setup = Start-Process "$env:RUNNER_TEMP\webview2.exe" '/silent', '/install' -Wait -PassThru
  if ($setup.ExitCode -ne 0 -or -not (Installed)) { throw "WebView2 could not be installed (exit code $($setup.ExitCode))" }
}
"WebView2 $(Installed)"
try { Set-DisplayResolution -Width 1920 -Height 1080 -Force; Start-Sleep 3 } catch { "::warning::The screen stays as it is: $_" }
# (Without anyone at the keyboard Windows would switch it off after some minutes, and the companions stop with it.)
powercfg /change monitor-timeout-ac 0
powercfg /change standby-timeout-ac 0
(New-Object -ComObject Shell.Application).MinimizeAll()
