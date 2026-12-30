"""Render an offline Mastery project using Chromium and FFmpeg."""
import argparse
import base64
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import wave

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FPS = 30
RATE = 24000


def write_track(page, output):
    # One shot per buffer. Transfer chunks rather than a whole movie via CDP.
    with wave.open(str(output), "wb") as wav:
        wav.setparams((1, 2, RATE, 0, "NONE", ""))
        for index in range(page.evaluate("scenes.length")):
            count = page.evaluate("""n=>{
             window.track=Int16Array.from(soundFor(scenes[n],n),x=>Math.round(x*32767))
             return track.length
            }""", index)
            for offset in range(0, count, 96000):
                encoded = page.evaluate("""offset=>{
                 const bytes=new Uint8Array(track.subarray(offset,offset+96000).slice().buffer)
                 let str=''
                 for (let i=0;i<bytes.length;i+=8192)
                   str+=String.fromCharCode(...bytes.subarray(i,i+8192))
                 return btoa(str)
                }""", offset)
                wav.writeframesraw(base64.b64decode(encoded))
        page.evaluate("delete window.track")


def render(args, folder):
    source = json.loads(args.project.read_text(encoding="utf-8-sig"))
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium)
        page = browser.new_page()
        page.route("https://**/*", lambda route: route.abort())
        page.route("http://**/*", lambda route: route.abort())
        page.goto((ROOT / "index.html").as_uri())
        length = page.evaluate("""([project,w,subtitles])=>{
          const checked=parse(project)
          cast=checked.cast
          scenes=checked.scenes
          cards()
          select(0)
          window.paint=renderer(w,subtitles)
          return total()
        }""", [source, args.width, not args.clean])
        audio = folder / "track.wav"
        write_track(page, audio)
        frames = (length * FPS + 999) // 1000
        movie = folder / "finished.mp4"
        command = [
            "ffmpeg", "-v", "error", "-f", "image2pipe", "-framerate", str(FPS),
            "-c:v", "png", "-i", "pipe:0", "-i", str(audio),
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "17",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-b:a", "128k",
            "-movflags", "+faststart", str(movie)
        ]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
            for n in range(frames):
                encoded = page.evaluate(
                    """async t=>(await paint(t)).toDataURL("image/png").split(",")[1]""",
                    n * 1000 // FPS,
                )
                encoder.stdin.write(base64.b64decode(encoded))
                if n % FPS == 0:
                    print(f"Frame {n+1}/{frames}", flush=True)
            encoder.stdin.close()
            if encoder.wait():
                raise RuntimeError("FFmpeg did not finish successfully")
        browser.close()
        with movie.open("rb") as stream, args.output.open("xb") as dest:
            shutil.copyfileobj(stream, dest)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--width", type=int, choices=(540, 720, 1080), default=1080)
    parser.add_argument("--clean", action="store_true", help="Omit captions")
    parser.add_argument("--chromium", default=os.getenv("MASTERY_CHROMIUM"))
    args = parser.parse_args()
    if args.output.suffix.lower() != ".mp4" or args.output.exists():
        parser.error("Choose a new .mp4 output filename")
    if not shutil.which("ffmpeg"):
        parser.error("FFmpeg must be on PATH")
    with tempfile.TemporaryDirectory() as temporary:
        render(args, Path(temporary))
    print(f"Saved {args.output}")


if __name__ == "__main__":
    main()
