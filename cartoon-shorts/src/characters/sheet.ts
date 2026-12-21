// Draws character sheets in a browser page (bundled with esbuild, run by scripts/char-sheet.cjs / pip-sheet.cjs).
import { Pen, bodyFront, Expr, FrontOpts } from "./toon";
import { CHARACTERS } from "./cast";

// bust = head and shoulders (design-canvas region x 120..480, y 40..520), else the full body
const draw = (canvas: HTMLCanvasElement, id: string, expr: Expr, bust = false, opts: Partial<FrontOpts> = {}) => {
  const c = CHARACTERS.find((x) => x.id === id)!;
  const g = canvas.getContext("2d")!;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.save();
  if (bust) { const k = canvas.width / 360; g.scale(k, k); g.translate(-120, -40); }
  else g.scale(canvas.width / 600, canvas.height / 1000);
  bodyFront(new Pen(g), c.outfit, { mode: "stand", expr, seed: 3, ...opts });
  g.restore();
};
(window as any).CHARS = CHARACTERS.map(({ id, name, tagline }) => ({ id, name, tagline }));
(window as any).drawChar = draw;
