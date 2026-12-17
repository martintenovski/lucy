# Lucy

A small animated buddy who sits on top of your Windows desktop, listens to you, clicks and types for you, and answers your questions.
She answers in text, never out loud.

- **Hearing:** speech is turned into text on your own PC with [faster-whisper](https://github.com/SYSTRAN/faster-whisper). Your voice never leaves your computer.
- **Thinking:** [Claude Code](https://code.claude.com), signed in with **your own** Claude Pro or Max plan.
- **Answering:** ask her anything and she answers like a regular AI, without touching your PC. For things that change, such as news, weather or prices, she searches the web.
- **Doing:** [Cua Driver](https://cua.ai) moves an agent cursor in Lucy's color (the nearest of Cua's nine cursor colors) and acts on your apps.

## Install

1. Download `Lucy-Setup-<version>.exe` from the latest release and run it.
   Windows may warn that the app is from an unknown publisher (the installer isn't code-signed): choose **More info → Run anyway**.
2. Lucy opens her **welcome tour**: what she can do, then **Install**, her look, your shortcuts, auto-hide and Start with Windows, step by step. On **Install**, click **Set up everything**. It installs, each from its maker's official installer (you can keep going while it works):
   - **Claude Code** (Anthropic)
   - **Cua Driver** (Cua)
   - **Speech engine**: its own Python plus faster-whisper and a speech model. Required. Takes about 3.8 GB with an NVIDIA graphics card, about 0.8 GB without one.
3. When asked, sign in to Claude in the Claude window that opens. Sign-in happens on Claude's own page: Lucy never sees or stores your login.

You need a Claude Pro or Max plan (the free plan doesn't include Claude Code).

## Using her

- **Mic button** in the bar turns listening on and off. While it's on, the button's colors flip. After 30 minutes without any speech or command, the mic turns itself off.
- **Talk** and she does it while you keep talking. Say **"stop"** to cancel the current task, or **"stop listening"**.
- **Start talking with Lucy →**: click the bar's text to type a command instead.
- **Drag** her anywhere. **Right-click** her (or the tray icon) for **Model**, **Effort**, **Settings…**, **Hide Lucy** and **Quit Lucy**.
  If she's hidden when the PC shuts down, she starts with Windows hidden too (tray icon only). Click the tray icon to bring her back.
- **Updates:** she checks GitHub once a day and shows a notification when a new version is ready.
- **Settings** has the model and effort, Lucy's color, a glass or solid input bar in light or dark mode, **Start with Windows**, your own typing shortcut (Alt+Space), push to talk on a key or mouse side button, the setup status, the **Welcome tour** again and **Check for updates**.
- **Alt+Space** (or Ctrl+Alt+Space if that's taken) opens her bar so you can type, from anywhere. Pick your own in Settings.

She asks before sending, deleting, buying or submitting anything you didn't clearly ask for, and never types passwords or payment details.

## Where things live

- App: `%LOCALAPPDATA%\Programs\lucy-widget`
- Speech engine, its Python and settings for Cua: `%LOCALAPPDATA%\Lucy`
- Speech model: `%USERPROFILE%\.cache\huggingface`
- Settings (model, effort): `%APPDATA%\Lucy\settings.json`

Uninstalling Lucy (Settings → Apps) removes the app only. Delete `%LOCALAPPDATA%\Lucy` to free the speech engine's space.
Claude Code and Cua Driver stay installed, since other tools may use them.

## Build

```powershell
npm install
npm start          # run from source
npm run dist       # build dist\Lucy-Setup-<version>.exe
```

The character comes from the Lucy Buddy project, built on the `@norbert_bodziony/bloub` package (MIT, see `character/BLOUB-LICENSE`).

© 2026 Martin Tenovski, [Bearacle LLC](https://bearacle.com)
