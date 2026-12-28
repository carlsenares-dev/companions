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
# (A window that is dragged goes along with the pointer, as on people's computers. A server can be set to drag only its outline and to put the
# window there in the end: then nothing on it notices how it went.)
Add-Type -Namespace Live -Name Drag -MemberDefinition @'
[DllImport("user32.dll", EntryPoint = "SystemParametersInfoW", SetLastError = true)] public static extern bool Get(uint what, uint none, out int on, uint how);
[DllImport("user32.dll", EntryPoint = "SystemParametersInfoW", SetLastError = true)] public static extern bool Set(uint what, uint on, IntPtr none, uint how);
'@
$whole = 0
[void][Live.Drag]::Get(0x26, 0, [ref]$whole, 0)
if (-not [Live.Drag]::Set(0x25, 1, [IntPtr]::Zero, 3)) { throw 'Windows does not let whole windows be dragged' }
"Dragging moves the whole window (before: $(if ($whole) { 'too' } else { 'only its outline' }))"
# (A plain grey desktop. Windows' own picture is as blue as Bit in places, and a picture of the screen can't tell there where its feet end.)
Add-Type -Namespace Live -Name Desktop -MemberDefinition @'
[DllImport("user32.dll", EntryPoint = "SystemParametersInfoW", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool Picture(uint what, uint none, string file, uint how);
[DllImport("user32.dll", SetLastError = true)] public static extern bool SetSysColors(int many, int[] which, int[] colors);
'@
Set-ItemProperty 'HKCU:\Control Panel\Colors' Background '128 128 128'
if (-not ([Live.Desktop]::Picture(0x14, 0, '', 3) -and [Live.Desktop]::SetSysColors(1, @(1), @(0x808080)))) { '::warning::The desktop keeps its picture' }
(New-Object -ComObject Shell.Application).MinimizeAll()
# (A message box stays where it is then. Once one of Windows' own lay there from the start: companions stood on it, and what was
# to be clicked in front of the test's window was in front of it. So such a one is named here, with what it says, and closed. And as
# one goes it can open the next: Windows does that where something is wrong with its paging file.)
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class Boxes {
    delegate bool Each(IntPtr h, IntPtr more);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr more);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, Each each, IntPtr more);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint message, IntPtr w, IntPtr l);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder name, int most);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder text, int most);
    static string Text(IntPtr h) { var text = new StringBuilder(300); GetWindowText(h, text, text.Capacity); return text.ToString(); }
    // What each of them says, title first. (`close`: and closes it, as its cross does.)
    public static string[] Say(bool close) {
        var said = new List<string>();
        EnumWindows((h, _) => {
            var name = new StringBuilder(64);
            GetClassName(h, name, name.Capacity);
            if (!IsWindowVisible(h) || name.ToString() != "#32770") return true;
            var texts = new List<string> { Text(h) };
            EnumChildWindows(h, (child, __) => { var text = Text(child); if (text != "") texts.Add(text); return true; }, IntPtr.Zero);
            said.Add(string.Join(" | ", texts));
            if (close) PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero);   // WM_CLOSE
            return true;
        }, IntPtr.Zero);
        return said.ToArray();
    }
}
'@
for ($times = 0; $times -lt 6; $times++) {
  $boxes = [Boxes]::Say($true)
  foreach ($box in $boxes) { "Closed a message box: $box" }
  Start-Sleep 2
}
foreach ($box in [Boxes]::Say($false)) { "::warning::A message box stays on the screen: $box" }
