# Pip: an original cartoon character with 29 moves

Pip is drawn and animated entirely in code (`pip.js`), with no image assets.

- `index.html` is the preview page: open it in a browser to play any move.
- `clips/` holds every move, about 3 seconds of seamless loops at 720×960, 30 fps:
  - `<move>_green.mp4`: green screen, works in any editor with chroma key
  - `<move>.webm`: transparent background (VP9 alpha)
  - `<move>.gif`: small looping preview
- `tools/render.cjs` re-renders the clips after you change `pip.js`
  (needs Playwright and ffmpeg): `node tools/render.cjs` or `node tools/render.cjs Wave Jump`

Moves: Armsup, Belly, Cheer, Duck, Feel, Fist, Flinch, Gasp, Hammer, Hips, Jump,
Kneel, Laugh, Lean, No, Nod, Pocket, Point, Run, Salute, Shrug, Sit, Talk, Thumb,
Tiphat, Turn, Walk, Wave, Think.

## The Short: "Pip goes viral"

- `shorts/pip-goes-viral.mp4`: 30 s, 1080×1920, 30 fps, with music and sound effects
- `short/short.js` holds the story (shots, captions, sound cues); open `short/index.html` to preview it in a browser
- Re-render after edits: `node tools/render-short.cjs` (needs Playwright, ffmpeg, Python 3 with numpy)
- Captions use the Fredoka font (SIL Open Font License, see `short/fonts/`)
