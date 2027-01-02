// What the page address asks for. Everything is optional.
//
//   ?seed=12345        play that seed (skips the menu)
//   ?scene=deal|claim|win   a named scene from config/scenes.json (skips the menu)
//   ?screen=loading|menu|settings|theme|results|final
//                      go straight to a page, for screenshots. menu, settings and theme
//                      open over a game when a seed or scene is given. results plays the
//                      win scene (or the given seed) to the end of the hand; final plays a
//                      whole round to the final scores.
//   ?theme=sunshower|storm-lantern
//   ?back=honey|green  tile back, for the open question on back colour
//   ?speed=4           pacing speed factor
//   ?auto=2            answer this many of the player's requests with the hint AI, then stop
//   ?scale=0.5         fixed resolution scale; switches adaptive resolution off

export interface Params {
  seed: number | null;
  scene: string | null;
  screen: string | null;
  theme: string | null;
  back: string | null;
  speed: number | null;
  auto: number;
  scale: number | null;
}

function numberOf(text: string | null): number | null {
  if (text === null || text.trim() === "") return null;
  const n = Number(text);
  return isFinite(n) ? n : null;
}

export function readParams(search: string): Params {
  const q = new URLSearchParams(search);
  const seed = numberOf(q.get("seed"));
  const speed = numberOf(q.get("speed"));
  const auto = numberOf(q.get("auto"));
  const scale = numberOf(q.get("scale"));
  return {
    seed: seed === null ? null : Math.floor(Math.abs(seed)) % 4294967296,
    scene: q.get("scene"),
    screen: q.get("screen"),
    theme: q.get("theme"),
    back: q.get("back"),
    speed: speed !== null && speed > 0 ? speed : null,
    auto: auto !== null && auto > 0 ? Math.floor(auto) : 0,
    scale: scale !== null && scale > 0 ? Math.min(1, scale) : null,
  };
}
