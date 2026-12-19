"""Makes docs/media/main-flow.gif: the engineer's phone from breakdown to part received, sped up. python flow_gif.py"""
import json
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
TARGET = HERE.parent / "docs" / "media" / "main-flow.gif"
SPEED, FPS, WIDTH = 4, 10, 270

timeline = {s["id"]: s for s in json.loads((OUT / "timeline.json").read_text(encoding="utf-8"))}
data = json.loads((OUT / "frames" / "phone" / "frames.json").read_text(encoding="utf-8"))
frames, stopped = data["frames"], data["stoppedAt"]
start, end = timeline["04-breakdown"]["start"], timeline["09-accepted"]["end"]
lines = []
for i, f in enumerate(frames):
    nxt = frames[i + 1]["t"] if i + 1 < len(frames) else stopped
    shown = min(nxt, end) - max(f["t"], start)
    if shown > 0:
        lines += [f"file '{(OUT / 'frames' / 'phone' / f['file']).as_posix()}'", f"duration {shown:.4f}"]
lines.append(lines[-2])
listing = OUT / "flow.txt"
listing.write_text("\n".join(lines) + "\n", encoding="utf-8")
TARGET.parent.mkdir(parents=True, exist_ok=True)
look = f"setpts=PTS/{SPEED},fps={FPS},scale={WIDTH}:-1:flags=lanczos"
subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(listing), "-filter_complex",
                f"[0:v]{look},split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle",
                "-loop", "0", str(TARGET)], check=True, capture_output=True)
print(f"{TARGET.name}: {TARGET.stat().st_size / 1e6:.1f} MB")
