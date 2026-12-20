# ba8ba8an

Parrots who live on your Windows desktop. They sit in a brass cage on the
taskbar; open it and they fly out to perch on your windows, bob when you type,
come when called, show the words they know, and now and then make off with your
mouse pointer. An original app: the drawing and code are all in this folder
(the recorded calls come from wildlife recordists — see `assets/calls/CREDITS.txt`).

## The birds

Nine birds of five kinds: an African grey (Mido), four blue quakers (Bosaynet,
Bassant, Bolbol, Bassanta), two blue ringnecks (Mar3y, whose ring is only just
coming in, and Baby Mar3y, who has none yet), a Senegal parrot (Felfel) and a
pineapple green-cheeked conure (Koko and S). **One or two** are out at a time;
choose them under **Birds** in the menu. Each keeps its own name, words and
scream.

Shut in the cage they sleep. Open it and they wake and stretch: one wing opens
down and back like a fan, feather by feather, with the leg of that side out
behind and the tail spread. Then they lift both wings over their backs, climb
the bars beak-first to the top of the cage, look around from up there and fly
off.

## Using them

- **Your own parrot's voice:** in **Names, words & calls…**, under Scream, press
  **Add a recording of my own parrot…** and pick a sound file. It is copied
  into the app's data folder (`my-calls`) and used for that bird only.
- **A sound for a word:** next to each word there is a small list. Choose one
  of that bird's recordings, or **Upload a sound…**, and it plays every time
  the bird says that word. A recording tied to a word is no longer used as a
  scream.

- **Cage behind your windows:** Settings → **Keep the cage behind my windows**. The cage and the birds in it are then hidden wherever a window covers them; open the cage from the tray menu.
- **Updates:** an installed copy checks the GitHub releases and downloads only what changed, then restarts into the new version while the cage is shut.
- **Click the cage** to open it; click it again and they fly back in and the
  door shuts. The app always starts with the cage shut. **Drag the cage** along
  the taskbar to move it.
- **Right-click a bird** (or the cage, or the tray icon) for the menu.
  **Left-click the tray icon** to open the birds window; press **Ctrl+Alt+K** to call them.
- **Drag a bird** to carry it: it turns the way you move and flaps to keep up.
  Let go and it flutters to the nearest perch.
- **Rub the pointer over a head** for a head scratch.
- **Give a treat**: it sticks to your pointer; click to drop it.
- **Names, words & calls…** — rename a bird, add or remove its words (a word you
  add is known at once), and pick its scream. Words appear as text above the
  bird; nobody talks out loud.
- **Timer / Quiet time / Pomodoro** — ready-made times in the menu; *Custom…*
  opens a window with your own minutes and message, repeat, an open-ended quiet
  time, and quiet hours for every day.
- They hide from any screen that has a fullscreen game or video on it.

## Running and rebuilding

- Start: the *ba8ba8an* shortcut, or `dist\ba8ba8an-win32-x64\ba8ba8an.exe`.
- From source: `npm start`. Rebuild the exe after changing code: `npm run pack`.
- Installer for another PC: `npm run installer` → `dist\installer\ba8ba8an-Setup-<version>.exe`
  (double-click it, or run `ba8ba8an-Setup-<version>.exe /S` in a command prompt
  for a silent install). It is not code-signed, so Windows SmartScreen asks
  once: *More info → Run anyway*.
- Tests: `npm test` (simulates hours of bird life), `node test/ear.js`.
  `tools/sim.html` runs the stage in a plain browser; `tools/poses.html` shows
  every species in every pose.

## What it reads on this PC

Window positions and class names (never titles or contents), the pointer
position, *that* a key was pressed (never which key), and how loud the speakers
are (never the audio). The microphone is used only if you switch on
"Come when I whistle". Nothing is sent anywhere: the app blocks all network
requests. Its memory is `%APPDATA%\ba8ba8an\state.json`.

To remove it: quit from the menu, then uninstall *ba8ba8an* from Windows Settings
(if it was installed with the setup file) or delete this folder and the
shortcuts; `%APPDATA%\ba8ba8an` holds the names and words.
