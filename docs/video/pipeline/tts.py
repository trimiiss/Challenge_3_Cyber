"""Generate one narration clip per scene (edge-tts neural voice) + word timings for subtitles."""
import asyncio, json, sys, os
import edge_tts

VOICE = os.environ.get("VOICE", "en-US-AndrewNeural")
RATE = os.environ.get("RATE", "+6%")
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, "out", "tts")
os.makedirs(out, exist_ok=True)


async def one(scene):
    comm = edge_tts.Communicate(scene["text"], VOICE, rate=RATE, boundary="WordBoundary")
    words = []
    with open(os.path.join(out, scene["id"] + ".mp3"), "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append({"t": chunk["offset"] / 1e7, "d": chunk["duration"] / 1e7, "w": chunk["text"]})
    with open(os.path.join(out, scene["id"] + ".words.json"), "w", encoding="utf-8") as f:
        json.dump(words, f, ensure_ascii=False)
    print(scene["id"], len(words), "words, ends", round(words[-1]["t"] + words[-1]["d"], 2) if words else 0)


async def main():
    scenes = json.load(open(os.path.join(here, "narration.json"), encoding="utf-8"))
    only = sys.argv[1:]
    for s in scenes:
        if not only or s["id"] in only:
            await one(s)

asyncio.run(main())
