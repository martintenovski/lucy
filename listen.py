"""Always-on microphone -> one line of text per spoken phrase, on this PC (faster-whisper).

stdout protocol for the widget: "READY" once, then one phrase per line. "ERR: ..." on failure.
argv: <widget pid> [listen|hold]. stdin commands, one per line, switch what the mic does without reloading the model:
  listen  = always on, a phrase ends at a pause      hold    = push to talk: record everything until "release"
  release = stop recording and transcribe what was said while held (then the mic is closed until the next command)
"""
import collections, glob, os, queue, sys, threading

RATE, BLOCK = 16000, 480      # 30 ms blocks
LANGUAGE = "en"               # None = auto-detect (less reliable on short phrases)
MIN_LEVEL = 0.008             # raise if background noise triggers it, lower if it misses quiet speech
END_BLOCKS = 18               # ~0.55 s of quiet ends a phrase (Claude handles a sentence split in two)
EARLY_BLOCKS = 8              # ~0.25 s of quiet: start transcribing already (see Early)
MAX_BLOCKS = 500              # ~15 s: cut a phrase that never pauses


class Phrases:
    """Energy gate: feed (block, level), get a list of blocks back when a phrase ends.
    ponytail: loudness only; whisper's vad_filter drops non-speech. Swap in a streaming VAD if noise splits phrases."""

    def __init__(self):
        self.noise, self.pre = MIN_LEVEL / 3, collections.deque(maxlen=10)
        self.blocks, self.quiet, self.voiced = [], 0, 0

    def feed(self, block, level):
        loud = level > max(MIN_LEVEL, self.noise * 3)
        if not self.blocks:
            self.pre.append(block)                      # keep 0.3 s so the first word isn't clipped
            self.voiced = self.voiced + 1 if loud else 0
            if not loud:
                self.noise = 0.95 * self.noise + 0.05 * level
            if self.voiced >= 3:
                self.blocks, self.quiet = list(self.pre), 0
            return None
        self.blocks.append(block)
        self.quiet = 0 if loud else self.quiet + 1
        if self.quiet < END_BLOCKS and len(self.blocks) < MAX_BLOCKS:
            return None
        done, self.blocks, self.voiced = self.blocks, [], 0
        self.pre.clear()
        return done


class Early:
    """Transcribe in the pause, not after it (the idea is from freefall's audio/early.py, MIT).
    Once you have been quiet for EARLY_BLOCKS, what you said so far is transcribed at once. If the phrase then ends
    with nothing but quiet after that point, that text is the answer: no second transcription after the pause.
    If you talk again, it is thrown away and the whole phrase is transcribed as before."""

    def __init__(self, transcribe):
        self.transcribe, self.text, self.size = transcribe, None, 0

    def step(self, phrases, phrase):
        """Call after every phrases.feed(); phrase is what feed returned. Returns the text for a finished phrase."""
        if phrase is None:
            if phrases.blocks and phrases.quiet == EARLY_BLOCKS:
                self.size, self.text = len(phrases.blocks), self.transcribe(list(phrases.blocks))
            elif phrases.quiet == 0:
                self.text = None                        # talking again
            return None
        text, early = self.text, self.size
        self.text = None
        return text if text is not None and len(phrase) >= early else self.transcribe(phrase)


def load():
    # pip's NVIDIA packages keep their DLLs here; Windows won't find them by itself.
    for d in glob.glob(os.path.join(sys.prefix, "Lib", "site-packages", "nvidia", "*", "bin")):
        os.add_dll_directory(d)
        os.environ["PATH"] = d + os.pathsep + os.environ["PATH"]
    import numpy as np
    from faster_whisper import WhisperModel
    try:  # local_files_only: running the widget never downloads anything
        model = WhisperModel("large-v3-turbo", device="cuda", compute_type="float16", local_files_only=True)
        list(model.transcribe(np.zeros(RATE, np.float32), language="en")[0])  # missing GPU DLLs fail here
    except Exception as e:
        print(f"GPU unavailable ({e}), using CPU", file=sys.stderr)
        model = WhisperModel("small", device="cpu", compute_type="int8", local_files_only=True)
    return model


def exit_with(pid):
    """Stop using the microphone if the widget goes away. (Reading stdin in a thread deadlocks numpy on Windows.)"""
    import ctypes
    k = ctypes.windll.kernel32
    k.OpenProcess.restype = ctypes.c_void_p
    k.WaitForSingleObject.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
    k.WaitForSingleObject(k.OpenProcess(0x100000, False, pid), 0xFFFFFFFF)
    os._exit(0)


def commands():
    """Lines waiting on stdin, without blocking (a reader thread would deadlock numpy, see exit_with)."""
    import ctypes, msvcrt
    k = ctypes.windll.kernel32
    k.PeekNamedPipe.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_uint32, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p]
    try:
        handle = msvcrt.get_osfhandle(0)
    except OSError:
        return lambda: []
    buffer = b""

    def read():
        nonlocal buffer
        avail = ctypes.c_uint32(0)
        if not k.PeekNamedPipe(handle, None, 0, None, ctypes.byref(avail), None) or not avail.value:
            return []
        buffer += os.read(0, avail.value)
        *lines, buffer = buffer.split(b"\n")
        return [line.decode().strip() for line in lines if line.strip()]
    return read


def main():
    if len(sys.argv) > 1:
        threading.Thread(target=exit_with, args=(int(sys.argv[1]),), daemon=True).start()
    mode = sys.argv[2] if len(sys.argv) > 2 else "listen"
    import numpy as np
    import sounddevice as sd

    model = load()
    audio, phrases, held, pending = queue.Queue(), Phrases(), [], commands()

    def transcribe(blocks):
        segments, _ = model.transcribe(np.concatenate(blocks), language=LANGUAGE, beam_size=1,
                                       vad_filter=True, condition_on_previous_text=False)
        return " ".join(s.text.strip() for s in segments if s.no_speech_prob < 0.6).strip()

    def say(blocks, text=None):
        text = transcribe(blocks) if text is None else text
        if text:
            print(text, flush=True)

    early = Early(transcribe)

    stream = sd.InputStream(samplerate=RATE, blocksize=BLOCK, channels=1, dtype="float32",
                            callback=lambda data, *_: audio.put(data[:, 0].copy()))
    stream.start()
    print("READY", flush=True)
    count = 0
    while True:
        for command in pending():
            if command in ("listen", "hold"):
                if not stream.active:
                    stream.start()
                if command == "hold":
                    held = []
                elif mode != "listen":
                    phrases, early.text = Phrases(), None
                mode = command
            elif command == "release" and mode == "hold":
                stream.stop()  # the mic is closed until the next press
                while not audio.empty():
                    held.append(audio.get())
                mode = "idle"
                if held:
                    say(held)
                held = []
        try:
            block = audio.get(timeout=0.05)  # recording continues while we transcribe
        except queue.Empty:
            continue
        if mode == "idle":
            continue
        level = float(np.sqrt(np.mean(block ** 2)))
        count += 1
        if count % 2 == 0:
            print(f"@{level:.4f}", flush=True)  # drives the widget's animation
        if mode == "hold":
            held.append(block)
            if len(held) >= 30 * RATE // BLOCK:  # 30 s: send what we have and keep going
                say(held)
                held = []
            continue
        phrase = phrases.feed(block, level)
        text = early.step(phrases, phrase)
        if phrase is not None:
            say(phrase, text)


def selftest():
    p = Phrases()
    levels = [0.001] * 50 + [0.1] * 40 + [0.001] * 40      # quiet, speech, quiet
    out = [r for i, lv in enumerate(levels) if (r := p.feed(i, lv)) is not None]
    assert len(out) == 1, out
    assert out[0][0] <= 50 and out[0][-1] >= 89, "speech was clipped"
    p = Phrases()
    assert all(p.feed(i, 0.001) is None for i in range(1000)), "silence made a phrase"
    # early: one transcription when the pause just continues, a full one when the speaker talks again
    calls = []
    fake = lambda blocks: calls.append(len(blocks)) or f"text{len(calls)}"
    p, e = Phrases(), Early(fake)
    out = [t for i, lv in enumerate([0.001] * 50 + [0.1] * 40 + [0.001] * 40) if (t := e.step(p, p.feed(i, lv))) is not None]
    assert out == ["text1"] and len(calls) == 1, (out, calls)
    calls.clear()
    p, e = Phrases(), Early(fake)
    levels = [0.001] * 50 + [0.1] * 40 + [0.001] * 10 + [0.1] * 20 + [0.001] * 40   # a pause, then more words
    out = [t for i, lv in enumerate(levels) if (t := e.step(p, p.feed(i, lv))) is not None]
    assert out == ["text2"] and len(calls) == 2 and calls[1] > calls[0], (out, calls)  # the first early run was dropped; the second covers it all
    print("selftest ok")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
    else:
        sys.stdout.reconfigure(encoding="utf-8")
        try:
            main()
        except Exception as e:
            print(f"ERR: {e}", flush=True)
            sys.exit(1)
