// The public surface of core. Everything a client, a test or a port needs.

export { createGame, submit, pendingOptions, pendingSeats, isGameOver, suggestIntent } from "./engine";
export type { NewGame } from "./engine";
export { viewFor } from "./view";
export { EVENT_FIELDS, INTENT_FIELDS, REJECT_REASONS } from "./schema";
export { catalogProblems, rulesProblems, aiProblems, findProfile, findRules } from "./config";
export {
  KIND_CODES,
  WIND_CODES,
  WALL_SIZE,
  kindCode,
  kindFromCode,
  isBonus,
  isSuited,
  isHonour,
  windOfSeat,
} from "./tiles";
export { TAI_RULE_IDS } from "./tai";
export type * from "./types";
