"""Builds the demo video from the recordings, layers and narration: python build.py (VIDEO_DRAFT=1 for the draft).

Needs out/timeline.json and out/frames from record.mjs, out/layers from layers.mjs and out/voice from voice.ps1.
"""
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
DRAFT = os.environ.get("VIDEO_DRAFT") == "1"
FPS = 30
LEAD = 0.35  # the voice starts this long into a scene
BG = "0x101c36"

script = json.loads((HERE / "script.json").read_text(encoding="utf-8"))
layout = json.loads((OUT / "layers" / "layout.json").read_text(encoding="utf-8"))
timeline = {s["id"]: s for s in json.loads((OUT / "timeline.json").read_text(encoding="utf-8"))}
films = {}
for name in ("phone", "desk"):
    data = json.loads((OUT / "frames" / name / "frames.json").read_text(encoding="utf-8"))
    films[name] = (data["frames"], data["stoppedAt"])


def run(args):
    done = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if done.returncode:
        sys.exit(f"ffmpeg failed:\n{done.stderr[-3000:]}")


def length(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    return float(out.stdout)


def voice(scene):
    draft = OUT / "voice" / f"{scene['id']}-draft.wav"
    return draft if DRAFT and scene.get("draft") and draft.exists() else OUT / "voice" / f"{scene['id']}.wav"


def frame_list(name, start, end, target):
    """Writes an ffmpeg concat list that shows each captured frame for as long as it was on screen between start and end."""
    frames, stopped = films[name]
    folder = OUT / "frames" / name
    first = max([i for i, f in enumerate(frames) if f["t"] <= start] or [0])
    lines = []
    for i in range(first, len(frames)):
        t = frames[i]["t"]
        if t >= end:
            break
        nxt = frames[i + 1]["t"] if i + 1 < len(frames) else stopped
        shown = min(nxt, end) - max(t, start)
        if shown <= 0:
            continue
        path = (folder / frames[i]["file"]).as_posix().replace("'", r"'\''")
        lines += [f"file '{path}'", f"duration {shown:.4f}"]
    lines.append(lines[-2])  # the concat reader needs the last file once more
    target.write_text("\n".join(lines) + "\n", encoding="utf-8")


def audio_filter(index, lead, total):
    ms = int(lead * 1000)
    return f"[{index}:a]adelay={ms}|{ms},apad,atrim=0:{total:.3f},aformat=sample_rates=48000:channel_layouts=stereo[a]"


def card(scene, target, first, last):
    talk = voice(scene)
    total = round(length(talk) + 1.5, 2)
    fades = [f"fade=t=in:st=0:d={0.6 if first else 0.3}", f"fade=t=out:st={total - (0.8 if last else 0.3):.2f}:d={0.8 if last else 0.3}"]
    run(["ffmpeg", "-y", "-loop", "1", "-framerate", str(FPS), "-t", str(total), "-i", str(OUT / "layers" / f"{scene['id']}.png"), "-i", str(talk),
         "-filter_complex", f"[0:v]format=yuv420p,{','.join(fades)}[v];" + audio_filter(1, 0.5, total),
         "-map", "[v]", "-map", "[a]", "-t", str(total), *ENCODE, str(target)])


def app_scene(scene, target):
    when = timeline[scene["id"]]
    total = round(when["end"] - when["start"], 3)
    holes = layout[scene["id"]]["holes"]
    args, chains, last = ["ffmpeg", "-y"], [f"color=c={BG}:s=1920x1080:r={FPS}:d={total}[b0]"], "b0"
    for n, hole in enumerate(holes):
        listing = OUT / "scenes" / f"{scene['id']}-{hole['src']}.txt"
        frame_list(hole["src"], when["start"], when["end"], listing)
        args += ["-f", "concat", "-safe", "0", "-i", str(listing)]
        chains.append(f"[{n}:v]fps={FPS},scale={hole['w']}:{hole['h']}:flags=lanczos,setsar=1,setpts=PTS-STARTPTS[v{n}]")
        chains.append(f"[{last}][v{n}]overlay={hole['x']}:{hole['y']}:eof_action=repeat[b{n + 1}]")
        last = f"b{n + 1}"
    k = len(holes)
    args += ["-loop", "1", "-framerate", str(FPS), "-t", str(total), "-i", str(OUT / "layers" / f"{scene['id']}.png"), "-i", str(voice(scene))]
    chains.append(f"[{last}][{k}:v]overlay=0:0,format=yuv420p[v]")
    chains.append(audio_filter(k + 1, LEAD, total))
    run(args + ["-filter_complex", ";".join(chains), "-map", "[v]", "-map", "[a]", "-t", str(total), *ENCODE, str(target)])


ENCODE = ["-r", str(FPS), "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-ar", "48000"]

(OUT / "scenes").mkdir(parents=True, exist_ok=True)
parts = []
for i, scene in enumerate(script["scenes"]):
    target = OUT / "scenes" / f"{scene['id']}.mp4"
    if layout[scene["id"]]["card"]:
        card(scene, target, i == 0, i == len(script["scenes"]) - 1)
    elif scene["id"] in timeline:
        app_scene(scene, target)
    else:
        sys.exit(f"{scene['id']} was not recorded: run node record.mjs {scene['id']}")
    parts.append(target)
    print(f"{scene['id']}: {length(target):.1f} s")

listing = OUT / "scenes" / "all.txt"
listing.write_text("".join(f"file '{p.as_posix()}'\n" for p in parts), encoding="utf-8")
final = HERE / ("PartFinder-demo-draft.mp4" if DRAFT else "PartFinder-demo.mp4")
run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(listing), "-c", "copy", "-movflags", "+faststart", str(final)])
print(f"{final.name}: {length(final):.1f} s, {final.stat().st_size / 1e6:.0f} MB")
