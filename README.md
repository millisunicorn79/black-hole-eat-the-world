# BLACK HOLE: EAT THE WORLD

Playable Stage 1 prototype built with Three.js + TypeScript + Vite.

## Requirements
- Node.js 20.19+ or 22.12+
- npm

## Run locally
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
npm run preview
```

## Current prototype
- Isometric orthographic camera
- Stylized blockout city with roads, parks, buildings and trees
- Black hole with animated accretion rings
- WASD / arrow-key movement
- Touch joystick for mobile
- 45 simple absorbable objects
- Size-gated absorption, matter rewards and level growth
- Basic HUD and reset button

This is a first playable blockout, not final art. Models are procedural primitives. Next milestone: tune movement and absorption, replace placeholder objects with authored GLB assets, then add object pools, district progression and persistent save data.