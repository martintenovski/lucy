"""Global shortcuts Electron can't give the widget: mouse side buttons, keys you hold (push to talk), and
recording a new shortcut before Windows acts on it (Alt+Space would open the window menu, Win+key the Start menu).

argv: <widget pid> <json>   json = {"binds": {"type": "Alt+Space", "ptt": "Mouse5"}, "record": false, "games": ["type"]}
stdout: "down <name>" / "up <name>" for each bind; in record mode "rec <shortcut>" for every key or side button pressed.
Bound keys and buttons are swallowed, so the app under the cursor doesn't also act on them (no browser "Back"),
except while a fullscreen game (or video) is in front: then they go to it and Lucy stays out of the way,
unless the bind is listed in "games" (the user wants that one to reach Lucy in games too).
"""
import ctypes, ctypes.wintypes as w, json, os, sys, threading

user32, kernel32 = ctypes.WinDLL("user32"), ctypes.WinDLL("kernel32")
WH_KEYBOARD_LL, WH_MOUSE_LL = 13, 14
KEY_DOWN, KEY_UP = (0x100, 0x104), (0x101, 0x105)
WM_XBUTTONDOWN, WM_XBUTTONUP = 0x20B, 0x20C
INJECTED = 0x10
ACCEPT_INJECTED = 0 if os.environ.get("LUCY_KEYS_TEST") else 0xFF  # tests send keys with SendInput
MASK = 0xE8  # an unassigned key: tapping it stops a lone Alt/Win release from opening a menu or Start


class KBD(ctypes.Structure):
    _fields_ = [("vk", w.DWORD), ("scan", w.DWORD), ("flags", w.DWORD), ("time", w.DWORD), ("extra", ctypes.c_size_t)]


class MOUSE(ctypes.Structure):
    _fields_ = [("x", w.LONG), ("y", w.LONG), ("data", w.DWORD), ("flags", w.DWORD), ("time", w.DWORD), ("extra", ctypes.c_size_t)]


HOOKPROC = ctypes.WINFUNCTYPE(ctypes.c_ssize_t, ctypes.c_int, w.WPARAM, w.LPARAM)
user32.SetWindowsHookExW.argtypes = [ctypes.c_int, HOOKPROC, w.HINSTANCE, w.DWORD]
user32.SetWindowsHookExW.restype = ctypes.c_void_p
user32.CallNextHookEx.argtypes = [ctypes.c_void_p, ctypes.c_int, w.WPARAM, w.LPARAM]
user32.CallNextHookEx.restype = ctypes.c_ssize_t
user32.GetAsyncKeyState.argtypes = [ctypes.c_int]
user32.GetAsyncKeyState.restype = ctypes.c_short
kernel32.GetModuleHandleW.restype = w.HMODULE
user32.GetForegroundWindow.restype = w.HWND
user32.MonitorFromWindow.restype = w.HMONITOR
user32.GetWindowLongW.restype = ctypes.c_long

# Names match Electron accelerators (and settings.js keyName), so main.js can hand keyboard ones to globalShortcut.
NAMES = {0x20: "Space", 0x25: "Left", 0x26: "Up", 0x27: "Right", 0x28: "Down", 0x24: "Home", 0x23: "End", 0x21: "PageUp",
         0x22: "PageDown", 0x2D: "Insert", 0x2E: "Delete", 0xC0: "`", 0xBD: "-", 0xBB: "=", 0xDB: "[", 0xDD: "]", 0xBA: ";",
         0xDE: "'", 0xBC: ",", 0xBE: ".", 0xBF: "/", 0xDC: "\\", 0x1B: "Escape", 0x14: "Capslock", 0x91: "Scrolllock",
         0x2C: "PrintScreen"}
NAMES.update({c: chr(c) for c in range(0x41, 0x5B)})
NAMES.update({c: chr(c) for c in range(0x30, 0x3A)})
NAMES.update({0x70 + i: f"F{i + 1}" for i in range(24)})
VK = {v: k for k, v in NAMES.items()}
MODS = [("Control", (0x11,)), ("Alt", (0x12,)), ("Shift", (0x10,)), ("Super", (0x5B, 0x5C))]
BUTTONS = {1: "Mouse4", 2: "Mouse5"}  # XBUTTON1 = back, XBUTTON2 = forward


class MONITORINFO(ctypes.Structure):
    _fields_ = [("size", w.DWORD), ("monitor", w.RECT), ("work", w.RECT), ("flags", w.DWORD)]


DESKTOP = {"Progman", "WorkerW"}  # the desktop covers the whole screen too, but it isn't a game
WS_CAPTION = 0x00C00000


def fullscreen(h=None):
    """Is the window in front a fullscreen game (or video)? It covers its whole monitor and has no title bar.
    Maximized windows don't count: they stop at the taskbar, or keep their title bar when it hides."""
    h = h or user32.GetForegroundWindow()
    if not h or user32.IsZoomed(h) or user32.GetWindowLongW(h, -16) & WS_CAPTION == WS_CAPTION:
        return False
    name = ctypes.create_unicode_buffer(64)
    user32.GetClassNameW(h, name, 64)
    if name.value in DESKTOP:
        return False
    r, info = w.RECT(), MONITORINFO()
    info.size = ctypes.sizeof(info)
    if not user32.GetWindowRect(h, ctypes.byref(r)) or not user32.GetMonitorInfoW(user32.MonitorFromWindow(h, 2), ctypes.byref(info)):
        return False
    m = info.monitor
    return r.left <= m.left and r.top <= m.top and r.right >= m.right and r.bottom >= m.bottom


def held_mods():
    return [name for name, vks in MODS if any(user32.GetAsyncKeyState(v) & 0x8000 for v in vks)]


def mask():
    user32.keybd_event(MASK, 0, 0, 0)
    user32.keybd_event(MASK, 0, 2, 0)


def say(line):
    sys.stdout.write(line + "\n")
    sys.stdout.flush()


def parse(shortcut):
    *mods, key = shortcut.split("+")
    return sorted(mods), key


def handlers(cfg, in_game=fullscreen, grant=lambda: None):
    """The two hook callbacks for a config, plus whether each hook is needed. grant runs before "down type", so the
    widget may take the focus (Windows only lets the app that got the key press do that)."""
    record = cfg.get("record", False)
    games = set(cfg.get("games", []))  # binds the user wants in fullscreen games too ("Typing shortcut in games")
    binds = {name: parse(s) for name, s in cfg.get("binds", {}).items() if s}
    step_aside = lambda name: name not in games and in_game()
    keys = {name: (mods, VK[key]) for name, (mods, key) in binds.items() if key in VK}
    buttons = {key: name for name, (mods, key) in binds.items() if key in BUTTONS.values()}
    down = set()  # binds being held, and keys swallowed on their way down (their release is swallowed too)

    def press(name):
        if name == "type":
            grant()
        say("down " + name)

    def on_key(code, wparam, lparam):
        if code == 0:
            k = KBD.from_address(lparam)
            if not k.flags & INJECTED & ACCEPT_INJECTED and k.vk in NAMES:
                mods = held_mods()
                if record:
                    if wparam in KEY_DOWN:
                        if k.vk not in down:
                            down.add(k.vk)
                            say("rec " + "+".join(mods + [NAMES[k.vk]]))
                            if "Alt" in mods or "Super" in mods:
                                mask()
                        return 1
                    if k.vk in down:
                        down.discard(k.vk)
                        return 1
                for name, (want, vk) in keys.items():
                    if k.vk != vk:
                        continue
                    # push to talk also works while other keys are held (Shift to walk, Ctrl to crouch); shortcuts match exactly
                    match = set(want) <= set(mods) if name == "ptt" else sorted(mods) == want
                    if wparam in KEY_DOWN and (name in down or match):
                        if name not in down:  # key repeat while held: swallow quietly
                            if step_aside(name):
                                break  # the game gets it, and its release
                            down.add(name)
                            if "Alt" in want or "Super" in want:
                                mask()
                            press(name)
                        return 1
                    if wparam in KEY_UP and name in down:
                        down.discard(name)
                        say("up " + name)
                        return 1
        return user32.CallNextHookEx(None, code, wparam, lparam)

    def on_mouse(code, wparam, lparam):
        if code == 0 and wparam in (WM_XBUTTONDOWN, WM_XBUTTONUP):
            m = MOUSE.from_address(lparam)
            button = BUTTONS.get(m.data >> 16)
            if button and not m.flags & 1 & ACCEPT_INJECTED:  # flag 1: injected
                if record:
                    if wparam == WM_XBUTTONDOWN:
                        say("rec " + button)
                    return 1
                name = buttons.get(button)
                if name and wparam == WM_XBUTTONDOWN and not step_aside(name):
                    down.add(button)
                    press(name)
                    return 1
                if name and wparam == WM_XBUTTONUP and button in down:  # only a press Lucy took
                    down.discard(button)
                    say("up " + name)
                    return 1
        return user32.CallNextHookEx(None, code, wparam, lparam)

    return on_key, on_mouse, bool(record or keys), bool(record or buttons)


def main():
    pid, cfg = int(sys.argv[1]), json.loads(sys.argv[2])
    threading.Thread(target=exit_with, args=(pid,), daemon=True).start()
    on_key, on_mouse, want_keys, want_mouse = handlers(cfg, grant=lambda: (mask(), user32.AllowSetForegroundWindow(pid)))
    hooks = []  # keep the callbacks alive
    module = kernel32.GetModuleHandleW(None)
    if want_keys:
        hooks.append(HOOKPROC(on_key))
        user32.SetWindowsHookExW(WH_KEYBOARD_LL, hooks[-1], module, 0)
    if want_mouse:
        hooks.append(HOOKPROC(on_mouse))
        user32.SetWindowsHookExW(WH_MOUSE_LL, hooks[-1], module, 0)
    say("READY")
    msg = w.MSG()
    while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:  # low-level hooks run inside this loop
        user32.TranslateMessage(ctypes.byref(msg))
        user32.DispatchMessageW(ctypes.byref(msg))


def exit_with(pid):
    """Remove the hooks (by exiting) as soon as the widget goes away."""
    kernel32.OpenProcess.restype = ctypes.c_void_p
    kernel32.WaitForSingleObject.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
    kernel32.WaitForSingleObject(kernel32.OpenProcess(0x100000, False, pid), 0xFFFFFFFF)
    os._exit(0)


if __name__ == "__main__":
    main()
