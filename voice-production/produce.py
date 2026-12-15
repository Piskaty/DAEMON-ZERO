"""Invoke from the repo root with the installed Voice Lab Python. Never creates profiles."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
NOTES = ROOT / "voice-production"
LAB = Path(os.environ.get("LAB", "/Users/stabil/Projects/casefiles/voice-lab"))
SOURCE = ROOT / "voice-source/en"
PUBLIC = ROOT / "public/audio/dialogue/en"


def render(line, wav, voice, check):
    args = [sys.executable, "-B", str(LAB / "game_voice.py"), "render",
            "--voice", voice, "--text", line["text"], "--seed", str(line["seed"]),
            "--speed", str(line.get("speed", 1.0)),
            "--out", str(wav), "--dictionary", str(NOTES / "pronunciation.json")]
    subprocess.run(args + ["--check"], check=True, stdout=None if check else subprocess.DEVNULL)
    if check:
        return
    while True:
        with urlopen("http://127.0.0.1:8791/api/job", timeout=10) as response:
            status = json.load(response)
        if not status or not status.get("running"):
            break
        time.sleep(3)
    result = subprocess.check_output(args, text=True)
    with (NOTES / "takes.jsonl").open("a") as out:
        out.write(result)
    info = json.loads(result)
    print(info["take_id"], info["seconds"], "flags", info["review_flags"], flush=True)


def pack(line, wav):
    # The studio already bundles this encoder. Nothing from the studio goes into JS.
    from imageio_ffmpeg import get_ffmpeg_exe
    import soundfile as sf
    info = sf.info(wav)
    if (info.channels, info.samplerate, info.subtype) != (1, 48000, "PCM_24"):
        raise ValueError(f"Unexpected dry format: {wav}")
    PUBLIC.mkdir(parents=True, exist_ok=True)
    mp3 = PUBLIC / (line["id"] + ".mp3")
    edit = []
    if "endSec" in line:
        end = line["endSec"]
        if not 0.02 < end < info.duration:
            raise ValueError(f"Bad out point: {wav}")
        edit = ["-af", f"atrim=end={end},afade=t=out:st={end - 0.02}:d=0.02"]
    subprocess.run([get_ffmpeg_exe(), "-v", "error", "-y", "-i", str(wav),
                    *edit, "-map_metadata", "-1", "-ac", "1", "-ar", "48000",
                    "-codec:a", "libmp3lame", "-b:a", "96k", str(mp3)], check=True)


def approve(line, wav, voice):
    log = (NOTES / "takes.jsonl").read_text().splitlines()
    for record in reversed(log):
        take = json.loads(record)
        if Path(take["wav"]) != wav:
            continue
        if take["voice_id"] != voice or take["seed"] != line["seed"]:
            raise ValueError(f"Voice or seed mismatch: {wav}")
        folder = Path(take["take_folder"])
        if wav.read_bytes() != (folder / "audio.wav").read_bytes():
            raise ValueError(f"Master differs from studio take: {wav}")
        line.update(approved=True, take=take["take_id"])
        return
    raise ValueError(f"No take logged for {wav}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["check", "render", "approve", "pack"])
    parser.add_argument("ids", nargs="*", help="Specific line IDs. Required for approve.")
    args = parser.parse_args()
    cast = json.loads((NOTES / "cast.json").read_text())
    lines = json.loads((NOTES / "dialogue.json").read_text())
    indexed = {line["id"]: line for line in lines}
    if len(indexed) != len(lines) or set(args.ids) - indexed.keys():
        parser.error("Duplicate or unknown cue ID")
    if args.action == "approve" and not args.ids:
        parser.error("List the IDs you have listened to and approved")
    for key in args.ids or indexed:
        line = indexed[key]
        actor = key.split("_")[0]
        if not key.replace("_", "").isalnum() or not key.isascii():
            parser.error("Invalid cue ID")
        # A re-read is a new master. Its stable in-game cue is unchanged.
        revision = int(line.get("revision", 1))
        stem = key if revision == 1 else f"{key}_r{revision}"
        wav = SOURCE / actor / (stem + ".wav")
        if args.action == "approve":
            approve(line, wav, cast[actor]["voice"])
        elif args.action == "pack":
            if line.get("approved") and not line.get("test"):
                pack(line, wav)
        elif not wav.exists() and not line.get("approved"):
            print(key, flush=True)
            render(line, wav, cast[actor]["voice"], args.action == "check")
    if args.action == "approve":
        rows = [json.dumps(line, ensure_ascii=False, separators=(",", ":")) for line in lines]
        (NOTES / "dialogue.json").write_text("[\n  " + ",\n  ".join(rows) + "\n]\n")
    if args.action == "pack":
        ids = sorted(key for key, line in indexed.items()
                     if line.get("approved") and not line.get("test")
                     and (PUBLIC / (key + ".mp3")).is_file())
        (ROOT / "src/audio/voices.json").write_text(json.dumps(ids, indent=2) + "\n")


if __name__ == "__main__":
    main()
