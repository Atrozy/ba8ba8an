param([string]$action,[int]$a=0,[int]$b=0,[int]$c=0,[int]$d=0,[int]$e=1000,[int]$f=0)
Add-Type @"
using System; using System.Runtime.InteropServices;
public class KIn {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
}
"@
switch ($action) {
  'keys'   { for ($i=0; $i -lt $a; $i++) { [KIn]::keybd_event(0x87,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 25; [KIn]::keybd_event(0x87,0,2,[UIntPtr]::Zero); Start-Sleep -Milliseconds 70 } }
  'move'   { [KIn]::SetCursorPos($a,$b) | Out-Null }
  'wiggle' { for ($i=0; $i -lt 40; $i++) { [KIn]::SetCursorPos($a + [int](14*[Math]::Sin($i*0.9)), $b + [int](5*[Math]::Cos($i*0.7))) | Out-Null; Start-Sleep -Milliseconds 30 } }
  'click'  { [KIn]::SetCursorPos($a,$b) | Out-Null; Start-Sleep -Milliseconds 350; [KIn]::mouse_event(2,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [KIn]::mouse_event(4,0,0,0,[UIntPtr]::Zero) }
  'rclick' { [KIn]::SetCursorPos($a,$b) | Out-Null; Start-Sleep -Milliseconds 350; [KIn]::mouse_event(8,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [KIn]::mouse_event(16,0,0,0,[UIntPtr]::Zero) }
  'fullscreen' {
    Add-Type -AssemblyName System.Windows.Forms
    $sc = [System.Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary } | Select-Object -First 1
    if ($a -eq 0 -or -not $sc) { $sc = [System.Windows.Forms.Screen]::PrimaryScreen }
    $f = New-Object System.Windows.Forms.Form
    $f.FormBorderStyle = 'None'; $f.StartPosition = 'Manual'; $f.BackColor = 'Black'; $f.ShowInTaskbar = $false; $f.TopMost = $true
    $f.Bounds = $sc.Bounds
    $t = New-Object System.Windows.Forms.Timer; $t.Interval = $b; $t.Add_Tick({ $f.Close() }); $t.Start()
    [System.Windows.Forms.Application]::Run($f)
  }
  'drag'   {
    # press at (a,b), travel to (c,d) in e milliseconds, rest there f milliseconds, let go
    [KIn]::SetCursorPos($a,$b) | Out-Null; Start-Sleep -Milliseconds 400
    [KIn]::mouse_event(2,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 120
    $n = [Math]::Max(4, [int]($e / 16))
    for ($i=1; $i -le $n; $i++) {
      $u = $i / $n; $u = $u * $u * (3 - 2 * $u)
      [KIn]::SetCursorPos([int]($a + ($c - $a) * $u), [int]($b + ($d - $b) * $u)) | Out-Null
      Start-Sleep -Milliseconds 16
    }
    if ($f -gt 0) { Start-Sleep -Milliseconds $f }
    [KIn]::mouse_event(4,0,0,0,[UIntPtr]::Zero)
  }
  'esc'    { [KIn]::keybd_event(0x1B,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 40; [KIn]::keybd_event(0x1B,0,2,[UIntPtr]::Zero) }
}
