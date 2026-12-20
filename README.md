# ba8ba8an

Desktop parrots for Windows. A small brass cage stands on your taskbar; click it and the birds wake, stretch, climb out and fly around your screen, perching on your windows.

Nine birds to choose from (an African grey, blue quakers, blue ringnecks, a Senegal and a pineapple conure), up to two out at a time. You can name them, give them words that appear above their heads, pick their scream or add a recording of your own parrot, tie a sound to a word so it plays whenever the bird says it, and set timers and quiet time.

## Install

Open **PowerShell** and paste this line:

```powershell
irm https://raw.githubusercontent.com/Atrozy/ba8ba8an/main/install.ps1 | iex
```

It downloads the installer (about 117 MB), installs it for your user only, and starts the app. Windows 10 or 11, 64-bit.

You can also download `ba8ba8an-Setup-…exe` from [Releases](https://github.com/Atrozy/ba8ba8an/releases/latest) and double-click it. The installer is not signed, so Windows may show "Windows protected your PC": choose **More info**, then **Run anyway**.

## Use

- **Click the cage** to open or close it.
- **Right-click a bird or the cage** for the menu: birds, names, words, screams, timer, quiet time, quit.
- **Drag a bird** to carry it.

## Remove

Settings → Apps → Installed apps → ba8ba8an → Uninstall. Your birds' names and words are kept in `%APPDATA%\ba8ba8an`; delete that folder too if you want them gone.

## Sounds

The recorded bird calls are by wildlife recordists who share their work under Creative Commons licences; see [SOUND-CREDITS.txt](SOUND-CREDITS.txt). Treat them as non-commercial: share the app freely, do not sell it.
