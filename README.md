# Motomi

Motomi is a motion-to-MIDI application built with React, Vite, and Electron.  
It tracks body, hand, and face landmarks from your webcam and maps them to live MIDI output.

Repository: `https://github.com/elbertvink/Motomi`

## Features

- Real-time webcam landmark tracking (face, hands, body)
- Map landmark axes (`x`, `y`, `distance`) to MIDI CC or note values
- Live stage view with highlighted tracked landmarks
- MIDI device selection and channel control
- Mapping calibration and smoothing controls
- Save/load project state as JSON
- Desktop runtime via Electron with dedicated hidden worker window

## Tech Stack

- React 19 + TypeScript
- TanStack Router / Start
- Vite 7
- Electron 41
- MediaPipe Tasks Vision
- Tailwind CSS 4 + Radix UI

## Prerequisites

- Node.js 20+
- npm
- macOS recommended for `dist:mac`
- A webcam
- A MIDI destination (hardware device, DAW, or virtual port like IAC on macOS)

## Getting Started

```bash
npm install
```

## Development

Run web app only:

```bash
npm run dev
```

Run Electron + Vite together:

```bash
npm run dev:electron
```

## MIDI output setup (virtual ports)

Motomi sends MIDI to an output device/port. If you don’t have hardware, create a **virtual MIDI port** and then select it in Motomi and/or your DAW.

### macOS (IAC Driver)

- Open **Audio MIDI Setup** (Applications → Utilities).
- Menu: **Window → Show MIDI Studio**.
- Double‑click **IAC Driver**.
- Check **Device is online**.
- (Optional) Add ports with the **+** button (e.g. “Motomi Out”).
- In your DAW/synth, enable the IAC port as a MIDI input, and in Motomi select it as the MIDI output.

### Windows (loopMIDI)

- Install **loopMIDI** (Tobias Erichsen).
- Run loopMIDI and click **+** to add a port (e.g. “Motomi Out”).
- In your DAW/synth, choose “Motomi Out” (or similar) as a MIDI input, and in Motomi select it as the MIDI output.

### Troubleshooting

- If Motomi doesn’t list your port, create/enable the port **before** launching Motomi, then restart Motomi.
- In the **web app** (`npm run dev`), Web MIDI support can vary by browser and security context. The **Electron app** (`npm run dev:electron`) is the recommended dev runtime for reliable MIDI device enumeration.

## Build

Build web/electron renderer:

```bash
npm run build
```

Create macOS distributables (DMG + ZIP):

```bash
npm run dist:mac
```

## Lint & Format

```bash
npm run lint
npm run format
```

## Notes

- App state is persisted in local storage (`motomi:v1`).
- You can also export/import project mappings and settings as JSON from the UI.

