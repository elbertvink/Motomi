# Motomi

Motomi is a motion-to-MIDI desktop studio built with React, Vite, and Electron.  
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

