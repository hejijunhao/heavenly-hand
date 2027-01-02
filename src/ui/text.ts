// Every word the UI shows, in one place.

export const WIND_NAMES: { [wind: string]: string } = { E: "East", S: "South", W: "West", N: "North" };
export const WIND_GLYPHS: string[] = ["東", "南", "西", "北"];

export const CHOICE_LABELS: { [kind: string]: string } = {
  win: "Win",
  kong: "Kong",
  pong: "Pong",
  chow: "Chow",
  pass: "Pass",
  nextHand: "Next hand",
};

/** Names for the tai rule ids that arrive in scored.items. */
export const RULE_LABELS: { [rule: string]: string } = {
  seatFlower: "Flower of your seat",
  animal: "Animal",
  dragonPong: "Dragon pong",
  seatWind: "Seat wind",
  prevailingWind: "Round wind",
  replacementWin: "Win on a replacement tile",
  allPongs: "All pongs",
  halfFlush: "Half flush",
  fullFlush: "Full flush",
};

export const WIN_TYPE_LABELS: { [type: string]: string } = {
  selfDraw: "Self-drawn",
  discard: "On a discard",
  replacement: "On a replacement tile",
};

export const TEXT = {
  you: "You",
  wall: "Wall",
  hand: "Hand",
  round: "round",
  play: "Play",
  resume: "Resume",
  settings: "Settings",
  theme: "Theme",
  back: "Back",
  pace: "Pace",
  seed: "Seed",
  newGame: "New game",
  playAgain: "Play again",
  drawnHand: "Drawn hand",
  drawnDetail: "The wall ran out. Nobody pays.",
  wins: "wins",
  youWin: "You win",
  tai: "tai",
  from: "from",
  finalScores: "Final scores",
  roundOver: "The round is over",
  rotate: "Turn your phone sideways",
  rotateDetail: "Heavenly Hand is played in landscape.",
  dealerKeeps: "East keeps the deal",
  dealPasses: "The deal passes",
  menu: "Menu",
};

export const SPEED_LABELS: { [speed: string]: string } = { relaxed: "Relaxed", normal: "Normal", fast: "Fast" };
