# Motomi

Motomi is a motion-to-MIDI desktop studio built with React, Vite, and Electron.  
It tracks body, hand, and face landmarks from your webcam and maps them to live MIDI output.

**Live demo:** [https://birdseye.studio/tools/motomi](https://birdseye.studio/tools/motomi)

![Motomi Studio tracking a musician’s hands and face, with three live MIDI mappings](docs/screenshots/studio.png)

_These screenshots use an AI-generated camera image and simulated tracking and MIDI data._

## Features

- Real-time webcam landmark tracking (face, hands, body)
- Map landmark axes (`x`, `y`, `distance`) to MIDI CC or note values
- Live stage view with highlighted tracked landmarks
- MIDI device selection and channel control
- Mapping calibration, output-range inversion, and smoothing controls
- Save/load project state as JSON
- Desktop runtime via Electron with dedicated hidden worker window

## Map a hand movement to MIDI

1. Open **Settings**, choose your camera and [MIDI output](#midi-output-setup), and turn on **Hands**.
2. Select **Add mapping**. Choose **Right palm** as the source, **Y-axis** for vertical movement, and **CC 74** as the output.
3. Click **Set** next to the minimum input value. Hold your hand at its highest position until the countdown finishes, then click **Set value**. Repeat for the maximum with your hand at its lowest position.
4. Move your hand up and down and watch **Live values**. Turn on **Invert** if you want the MIDI value to rise as you lift your hand.

<p>
  <img src="docs/screenshots/settings.png" width="38%" alt="Camera and MIDI settings with hand tracking enabled and IAC Driver Bus 1 selected">
  <img src="docs/screenshots/calibration.png" width="59%" alt="Calibrating the maximum Y-axis value for the right palm with a captured value of 0.64">
</p>

## Tech Stack

- React 19 + TypeScript
- TanStack Router / Start
- Vite 7
- Electron 45
- MediaPipe Tasks Vision
- Tailwind CSS 4 + Radix UI

## Prerequisites

- Node.js 20.19+ or 22.12+ (required by Vite 7)
- npm
- macOS for `dist:mac`
- A webcam
- A MIDI destination (hardware device, DAW, or a virtual port, see [MIDI output setup](#midi-output-setup))

## Browser support (web version)

The web version uses the Web MIDI API, so it needs a browser that supports it, such as Chrome, Edge, or
another Chromium-based browser (Firefox asks for an extra site permission). Safari does not support
Web MIDI. Camera and MIDI access require a secure context (HTTPS or `localhost`).

## Privacy

All tracking runs locally in your browser or in the Electron app: webcam frames are never uploaded.
The app does load these resources from third-party servers:

- MediaPipe WASM runtime from `cdn.jsdelivr.net`
- MediaPipe face, hand, and pose models from `storage.googleapis.com`
- Inter and JetBrains Mono fonts from Google Fonts

Settings and mappings are stored only in your browser's local storage.

## Getting Started

```bash
npm install
```

## Development

Run web app only (served at `http://localhost:8080`, reachable from this machine only):

```bash
npm run dev
```

Run Electron + Vite together:

```bash
npm run dev:electron
```

## MIDI output setup

Motomi sends MIDI to an output port. Without a hardware device, create a **virtual MIDI port**, select
it as the MIDI output in Motomi, and enable it as a MIDI input in your DAW or synth. The app also
shows these steps under **Settings → MIDI Output Device** once a MIDI output is detected.

### macOS (IAC Driver)

1. Open **Audio MIDI Setup** (Applications → Utilities).
2. Choose **Window → Show MIDI Studio**.
3. Double-click **IAC Driver**.
4. Check **Device is online** (optionally add a port with **+**).
5. Select an **IAC Driver** port in Motomi as your MIDI output device.

### Windows (loopMIDI)

1. Install [loopMIDI](https://www.tobias-erichsen.de/software/loopmidi.html).
2. Create a new port (e.g. “Motomi”).
3. Select that port in Motomi as your MIDI output device.

If Motomi doesn't list your port, create or enable it **before** starting Motomi, then restart the app.

## Build

Build web/electron renderer (TanStack Start / Cloudflare-oriented client + server output in `dist/`):

```bash
npm run build
```

### Static site for `birdseye.studio/tools/motomi`

Production build with base path `/tools/motomi/` (client-only SPA in `dist-web/`):

```bash
npm run build:web
```

Upload **everything inside** `dist-web/` to the directory on your server that is exposed as  
`https://birdseye.studio/tools/motomi/`  
(so `index.html` ends up at `.../tools/motomi/index.html`, next to the `assets/` folder).

To use a different URL path, change the `BASE` constant in `vite.static.config.ts` and rebuild.

**Local check** (folder layout must match the URL path):

```bash
mkdir -p /tmp/motomi-preview/tools/motomi && cp -R dist-web/* /tmp/motomi-preview/tools/motomi/
```

```bash
cd /tmp/motomi-preview && python3 -m http.server 8765
```

Then open `http://localhost:8765/tools/motomi/` in a browser.

### macOS desktop app

Create macOS distributables (DMG + ZIP) in `dist/` (run on macOS):

```bash
npm run dist:mac
```

On first launch macOS asks for camera access. If the webcam doesn't start, check that Motomi is
enabled under **System Settings → Privacy & Security → Camera**, then restart the app. To show the
prompt again after denying it, run `tccutil reset Camera com.motomi.studio`.

## Lint & Format

```bash
npm run lint
```

```bash
npm run format
```

## Notes

- App state is persisted in local storage (`motomi:v1`) and auto-migrates from older keys.
- You can also export/import project mappings and settings as JSON from the UI.

## License

Motomi is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).

Copyright (c) 2026 elbertvink
