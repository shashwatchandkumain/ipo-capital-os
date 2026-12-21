// Original characters for our cartoon shorts, drawn with the bean-head toon kit (toon.ts).
import { Outfit, INK } from "./toon";

export type Character = { id: string; name: string; tagline: string; outfit: Outfit };

export const CHARACTERS: Character[] = [
  { id: "raju", name: "Raju", tagline: "Everyday desi hero: chai, big dreams, bigger reactions",
    outfit: { jacket: "#f4efe2", pants: "#e6dcc6", boots: "#8a5632", hat: "hair", hair: "#2a1d1a", moustache: "#2a1d1a",
      skin: "#f2c59c", buttons: "#c9a86a", scarf: "#d8433a", scarf2: "#f4efe2" } },
  { id: "gyaan", name: "Professor Gyaan", tagline: "Explains the science, gets it wrong first",
    outfit: { jacket: "#f3f5f7", pants: "#3c4054", boots: INK, hat: "wildhair", hair: "#d5d8de", moustache: "#c9ccd3",
      glasses: INK, buttons: "#9aa3b2", build: "stout" } },
  { id: "toofan", name: "Captain Toofan", tagline: "Fearless explorer who is scared of everything",
    outfit: { jacket: "#b8995c", pants: "#6b5a3a", boots: "#4a3222", hat: "safari", hatCol: "#e2cf98", hatBand: "#7a5a33",
      belt: "#5a3d24", buttons: "#5a3d24", scarf: "#c8372f", skin: "#f5d2b0" } },
  { id: "meera", name: "Meera", tagline: "The smart one who saw it coming",
    outfit: { jacket: "#7b4fd0", pants: "#2f3350", boots: "#f4f1ea", hat: "bun", hair: "#1f1a24", skin: "#eec19b",
      buttons: "#f3c94c", scarf: "#f3c94c" } },
  { id: "pip", name: "Pip", tagline: "Your Pip, redrawn in the bean-head style",
    outfit: { jacket: "#ff7a1a", pants: "#34384d", boots: "#ffffff", hat: "bucket", hatCol: "#18b2a4", hatBand: "#ffd23f",
      buttons: "#ffffff", skin: "#ffe2c2" } },
];
