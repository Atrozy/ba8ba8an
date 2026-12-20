Set a = WScript.Arguments
CreateObject("WScript.Shell").Run "powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File F:\Kasuku\tools\grab.ps1 " & a(0) & " " & a(1) & " " & a(2) & " " & a(3) & " """ & a(4) & """", 0, True
