Set a = WScript.Arguments
s = """F:\Kasuku\node_modules\electron\dist\electron.exe"" ""F:\Kasuku"" --dev"
For i = 0 To a.Count - 1
  s = s & " " & a(i)
Next
CreateObject("WScript.Shell").Run s, 0, False
