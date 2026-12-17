"""Always-on microphone -> one line of text per spoken phrase, on this PC (faster-whisper).

stdout protocol for the widget: "READY" once, then one phrase per line. "ERR: ..." on failure.
"""
import collections, glob, os, queue, sys, threading

RATE, BLOCK = 16000, 480      # 30 ms blocks
LANGUAGE = "en"               # None = auto-detect (less reliable on short phrases)
MIN_LEVEL = 0.008             # raise if background noise triggers it, lower if it misses quiet speech
END_BLOCKS = 18               # ~0.55 s of quiet ends a phrase (Claude handles a sentence split in two)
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


def main():
    if len(sys.argv) > 1:
        threading.Thread(target=exit_with, args=(int(sys.argv[1]),), daemon=True).start()
    import numpy as np
    import sounddevice as sd

    model = load()
    audio, phrases = queue.Queue(), Phrases()
    with sd.InputStream(samplerate=RATE, blocksize=BLOCK, channels=1, dtype="float32",
                        callback=lambda data, *_: audio.put(data[:, 0].copy())):
        print("READY", flush=True)
        count = 0
        while True:
            block = audio.get()  # recording continues while we transcribe
            level = float(np.sqrt(np.mean(block ** 2)))
            count += 1
            if count % 2 == 0:
                print(f"@{level:.4f}", flush=True)  # drives the widget's animation
            phrase = phrases.feed(block, level)
            if phrase is None:
                continue
            segments, _ = model.transcribe(np.concatenate(phrase), language=LANGUAGE, beam_size=1,
                                           vad_filter=True, condition_on_previous_text=False)
            text = " ".join(s.text.strip() for s in segments if s.no_speech_prob < 0.6).strip()
            if text:
                print(text, flush=True)


def selftest():
    p = Phrases()
    levels = [0.001] * 50 + [0.1] * 40 + [0.001] * 40      # quiet, speech, quiet
    out = [r for i, lv in enumerate(levels) if (r := p.feed(i, lv)) is not None]
    assert len(out) == 1, out
    assert out[0][0] <= 50 and out[0][-1] >= 89, "speech was clipped"
    p = Phrases()
    assert all(p.feed(i, 0.001) is None for i in range(1000)), "silence made a phrase"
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
