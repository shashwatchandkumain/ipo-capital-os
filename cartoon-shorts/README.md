# Cartoon 3D shorts (Remotion + three.js)

Project for the `cartoon-3d-short` skill (github.com/mromidev/claude-animated-shorts, MIT).
`src/videos/bridge/` is the skill's example short, kept as the starting template.

- Test stills: `node scripts/stills.mjs BridgeShort out/test/b_ 100,700 0.5`
  (uses the preinstalled Chromium with software WebGL; ~12 s a still at half size here, no GPU)
- The Kenney CC0 prop models (`public/bridge/kenney/*.glb`) are not included; the world skips them.
