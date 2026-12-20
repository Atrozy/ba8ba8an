# ba8ba8an — a pet parrot that lives on your Windows desktop

**ba8ba8an** (Arabic for "parrot", بغبغان) is a free desktop pet for Windows 10 and 11. A small brass cage stands on your taskbar. Click it and your parrots wake up, stretch a wing, climb out beak-first and fly around your screen, perching on top of your open windows while you work.

![Two parrots out of their cage, one perched on a window](images/desktop.png)

## Install with one line

Open **PowerShell** and paste:

```powershell
irm https://raw.githubusercontent.com/Atrozy/ba8ba8an/main/install.ps1 | iex
```

It downloads the installer (about 117 MB), installs it for your user only (no administrator rights needed) and starts the app. You only do this once: after that the app keeps itself up to date.

Prefer a normal download? Get `ba8ba8an-Setup-…exe` from [the latest release](https://github.com/Atrozy/ba8ba8an/releases/latest) and double-click it. The installer is not signed, so Windows may show "Windows protected your PC": choose **More info**, then **Run anyway**.

## The birds

![The nine birds](images/birds.png)

Nine parrots to choose from, up to two out at a time:

- African grey
- Blue quaker (monk parakeet), four of them
- Blue Indian ringneck, an adult with a neck ring and a baby without one
- Senegal parrot
- Pineapple green-cheeked conure

Give each one your own parrot's name.

## What they do

<img src="images/wake-up.png" alt="Two parrots waking up in the cage, one fanning a wing" width="420" align="right">

- **Live in a cage on the taskbar.** Shut, they sleep. Open, they stretch, climb to the top and fly off.
- **Perch on your windows**, walk along title bars, preen, nap, dance to music and bob while you type.
- **Say words** as text above their heads. You add the words yourself, in any language.
- **Scream like the real species.** Each kind has real recorded calls, and you choose which one, how often, or never.
- **Use your own parrot's voice.** Add a recording of your bird as its scream, or tie a sound to a word so it plays whenever the bird says it.
- **Follow your mouse** when you drag them, take treats, and sometimes steal your cursor.
- **Stay out of the way** with a timer, quiet time and daily quiet hours. The cage can stand in front of your windows or behind them (Settings → **Keep the cage behind my windows**).
- **Update themselves.** The app checks this page for a new version and downloads only what changed, usually a few MB.

## Use

- **Click the cage** to open or close it.
- **Click the parrot icon** in the system tray to open the birds window.
- **Right-click a bird or the cage** for the menu: birds, names, words, screams, timer, quiet time, quit.
- **Drag a bird** to carry it. **Drag the cage** along the taskbar to move it.

## Questions

**Is it free?** Yes. No ads, no account, no shop.

**Does it work on Mac or Linux?** No, Windows 10 and 11 (64-bit) only.

**Is it safe? Windows warned me.** The warning appears because the installer is not code-signed. The only thing it uses the internet for is checking this GitHub page for updates. It counts key presses only to bob along (it never reads what you type) and keeps its data in `%APPDATA%\ba8ba8an`.

**Does it slow my PC down?** It uses a small share of one processor core, less while the birds sleep.

**Can I add my own bird's sound?** Yes: right-click a bird → **Names, words & calls…** → **Add a recording of my own parrot…** (MP3, WAV, M4A, OGG…).

## Remove

Settings → Apps → Installed apps → ba8ba8an → Uninstall. Your birds' names and words are kept in `%APPDATA%\ba8ba8an`; delete that folder too if you want them gone.

## Sounds

The recorded bird calls are by wildlife recordists who share their work under Creative Commons licences; see [SOUND-CREDITS.txt](SOUND-CREDITS.txt). Treat them as non-commercial: share the app freely, do not sell it.

---

*Keywords: desktop pet, desktop parrot, virtual pet bird, screen pet, desktop buddy, desktop mate, African grey, quaker parrot, Indian ringneck, Senegal parrot, green-cheeked conure, Windows 11 desktop companion.*
