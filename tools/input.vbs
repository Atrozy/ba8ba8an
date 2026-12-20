Set a = WScript.Arguments
s = "powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File F:\Kasuku\tools\input.ps1"
For i = 0 To a.Count - 1
  s = s & " " & a(i)
Next
CreateObject("WScript.Shell").Run s, 0, True
