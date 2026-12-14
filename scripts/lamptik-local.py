from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import parse_qs, urlsplit


def video_id(value):
    parts = urlsplit(value.strip())
    host = parts.hostname
    if parts.scheme != "https" or parts.username is not None:
        raise ValueError
    if host == "youtu.be":
        candidate = parts.path.removeprefix("/")
    elif host in {"www.youtube.com", "youtube.com", "m.youtube.com", "music.youtube.com"}:
        if parts.path == "/watch":
            candidate = parse_qs(parts.query).get("v", [""])[0]
        elif parts.path.startswith(("/shorts/", "/embed/")):
            candidate = parts.path.split("/", 2)[2]
        else:
            raise ValueError
    else:
        raise ValueError
    if not re.fullmatch(r"[A-Za-z0-9_-]{11}", candidate):
        raise ValueError
    return candidate


def main():
    """Run on demand with Python 3.10+, yt-dlp, yt-dlp-ejs and Node.js on PATH."""
    try:
        key = video_id(input("Paste a public YouTube link you have permission to save: "))
    except (ValueError, EOFError):
        sys.exit("Expected an HTTPS YouTube video or Shorts link.")
    target = Path.cwd() / (key + ".mp4")
    if target.exists():
        sys.exit("The destination already exists. Original file preserved.")
    print("Downloading one MP4 into the current folder...", flush=True)
    result = subprocess.run([
        sys.executable, "-m", "yt_dlp", "--ignore-config", "--no-playlist",
        "--no-overwrites", "--js-runtimes", "node", "--match-filter", "!is_live",
        "--socket-timeout", "15", "--retries", "2", "-f", "best[ext=mp4][protocol=https]",
        "-o", "%(id)s.%(ext)s", "--", "https://www.youtube.com/watch?v=" + key,
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if result.returncode or not target.is_file():
        sys.exit("No file saved. Check yt-dlp, yt-dlp-ejs, Node.js and video availability.")
    with target.open("rb") as media:
        if media.read(12)[4:8] != b"ftyp":
            sys.exit("File did not pass the MP4 header check.")
    print("Saved", target.name, target.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
