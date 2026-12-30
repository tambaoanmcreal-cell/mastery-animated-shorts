# Mastery Animated Shorts

An offline editor for vertical 2D dialogue scenes. Arrange shots, design a recurring cast, time captions, record a voice, and render a 9:16 movie. Everything runs on the device. There are no accounts, remote assets, analytics, or API keys.

![Three frames from the included waiting shed project](examples/frames.png)

## Make a short

1. Open **index.html** in a modern desktop browser. The editor starts with a nine-second Tagalog story. Press **Play** to preview it. The demo has rain and captions. You supply the voices.
2. Choose **New** for a blank project or edit the demo. **Save** downloads a JSON project. There is no autosave. **Open** reads that JSON, including any embedded audio. Projects from versions 0.1 through 0.3 are imported with defaults for new fields.
3. In **Cast**, design a character and choose **Use in this shot**. Changes to their appearance carry over to all their shots.
4. In **Shot**, choose framing, a starting and ending expression, and an action. Open **Second character & speaker** to add another actor or assign narration. Choose **Scenery** for an empty frame. One shot supports up to two people and one speaker. Duplicate the shot to switch speakers mid-conversation.
5. In **Setting**, choose a location, time of day, and weather. Use **Apply setting to all shots** for a conversation in a single location. The camera stays fixed.
6. In **Audio**, record with microphone permission or import a browser-decodable file, such as WAV. Set the voice start time and level. **Fit shot to voice** adjusts the duration. A shot can mix one voice and one effect. Choose weather, steps, a knock, a phone alert, silence, or a custom clip. Audio past the cut is trimmed. The mouth follows recording volume or a caption-based rhythm. Text alone does not create speech.
7. Click **＋ Shot** to carry over the current visual setup without its audio. Use **Duplicate** to copy all settings. **SRT** downloads separate captions. Leave a caption blank for a silent gap in the subtitle file.
8. **Export MP4** lets you choose 540 × 960, 720 × 1280 or 1080 × 1920, all at 30 fps. Uncheck **Include captions** for a clean version. Click **Create MP4**, keep the tab open, then **Save MP4**.

The editor writes project files locally. Project JSON contains the actual recorded or imported sound, even if an effect is inactive or muted. Remove private clips before sharing a project. Use material you can share.

## Playback and export limits

- Browser export requires WebCodecs H.264 encoding and an AAC or Opus encoder. The completion message identifies the audio codec. Some players need AAC. The desktop renderer below creates H.264/AAC without browser encoders.
- If the file viewer on a phone shows source text or a blank page, open the file in a browser with JavaScript enabled. Microphone access depends on browser permissions. File import works without a microphone.
- Browser export holds the finished movie in memory. Try Draft on memory-constrained devices. Full-timeline audio preview is limited to ten minutes at once. Each shot is 0.1–600 seconds and each audio import is limited to 64 MiB and ten minutes. Saved audio is mono 24 kHz PCM. Full HD is the output size of the vector animation.
- Expressions, front-facing walk cycles and gestures are preset. Lip motion tracks amplitude, not individual phonemes. The editor has no text-to-speech service, automatic story generation, background music or cloud storage.
- Short shots are sampled on a 30 fps time grid. Encoders may add a fraction of a second of audio padding. Caption wrapping depends on the available font.

## Optional desktop renderer

Use Python 3.10 or later, FFmpeg with libx264 and AAC on PATH, and Playwright Chromium. After installing dependencies, rendering works offline. Run from this folder.

```sh
python -m pip install -r requirements.txt
python -m playwright install chromium
python tools/render.py examples/waiting-shed.json movie.mp4
python tools/render.py examples/waiting-shed.json clean.mp4 --width 540 --clean
```

Use a new output filename. To select an existing Chromium executable, pass `--chromium` followed by its path or set `MASTERY_CHROMIUM`. The script reads the project with the editor, samples the same frames and audio, streams PNGs to FFmpeg and removes temporary files on completion.

## Build and test

The portable file is already included. After changing a source file, rebuild it with Python. The build requires only the standard library.

```sh
python build.py
python -m unittest discover -s tests -v
```

Tests require the desktop dependencies plus ffprobe. They run in an isolated browser with a simulated microphone. The browser encoding test skips when H.264 encoding is unavailable. The optional subtitle checker requires Node.js 24.2 or later.

```sh
node tools/caption-check/test.mjs
node tools/caption-check/check.mjs examples/waiting-shed.srt 9
```

| File | Purpose |
| --- | --- |
| index.html | Self-contained editor, generated by build.py |
| src/editor.html, src/style.css | Interface and responsive layout |
| src/editor.js | Shot state, project loading, validation and SRT output |
| src/stage.svg | Six original environments and weather layers |
| src/motion.js | Character drawing and time-based poses |
| src/sound.js | Recording, decoding, effects and mixing |
| src/export.js | Frame rendering, captions and MP4 encoding |
| examples/ | Sample storyboard, captions and rendered stills |
| tests/ | Browser and desktop integration tests |
| tools/ | Desktop renderer and subtitle checker |

## Credits and licensing

The vector artwork and editor were developed with AI assistance. This package includes the unmodified browser distribution of [mp4-muxer 5.2.2](https://www.npmjs.com/package/mp4-muxer/v/5.2.2), copyright 2023 Vanilagy. Its [MIT notice](vendor/mp4-muxer.LICENSE) also appears in the portable build. This pinned package has been superseded upstream. The editor uses it for local MP4 packaging. The third-party license applies to that dependency only. No redistribution license for the original project is specified here.
