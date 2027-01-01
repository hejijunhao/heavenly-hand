// AI decisions. The AI is handed its view and the options core is offering,
// and returns one of those options. It never invents an intent.
//
// Three knobs, each 0 to 100 (config/ai.json):
//   defence          how much the danger of a discard counts against it
//   speedOverValue   100 takes the fastest hand; 0 leans hard toward flushes and all pongs
//   claimAppetite    how readily it calls a discard for a meld
//
// Every comparison is on integers and every tie goes to the earlier option
// or the lower kind, so the same view always gives the same answer.

import { PLAYING_KINDS, emptyCounts, idiv, kindFromCode } from "../tiles";
import type { AiProfile, AiWeights, Intent, RulesConfig } from "../types";
import type { AiView } from "./aiview";
import type { EvalContext, HandEval } from "./evaluate";
import {
  discardDanger,
  evaluateHand,
  keepValue,
  makeContext,
  readTable,
  securedTaiWith,
  ukeire,
  withMeld,
} from "./evaluate";

function handCounts(view: AiView): number[] {
  const counts = emptyCounts();
  for (let i = 0; i < view.handKinds.length; i++) counts[view.handKinds[i]]++;
  return counts;
}

function findByType(options: Intent[], type: string): number {
  for (let i = 0; i < options.length; i++) {
    if (options[i].type === type) return i;
  }
  return -1;
}

/** The evaluation after the best discard from a hand that holds one tile too many. */
function bestAfterDiscard(counts: number[], ctx: EvalContext): HandEval {
  let best: HandEval | null = null;
  for (let k = 0; k < PLAYING_KINDS; k++) {
    if (counts[k] === 0) continue;
    counts[k]--;
    const evaluation = evaluateHand(counts, ctx);
    counts[k]++;
    if (best === null || evaluation.cost < best.cost) best = evaluation;
  }
  if (best === null) return evaluateHand(counts, ctx);
  return best;
}

/**
 * The seat's own turn: win if it can, kong when that costs nothing, otherwise
 * choose a discard.
 */
export function chooseTurnIntent(
  view: AiView,
  options: Intent[],
  afterDraw: boolean,
  profile: AiProfile,
  weights: AiWeights,
  rules: RulesConfig,
): Intent {
  const winIndex = findByType(options, "win");
  if (winIndex >= 0) return options[winIndex];

  const ctx = makeContext(view, profile, weights, rules);
  const counts = handCounts(view);

  // Cost of the hand after each possible discard, by kind.
  const evals: (HandEval | null)[] = [];
  let bestCost = 0;
  let haveBest = false;
  for (let k = 0; k < PLAYING_KINDS; k++) {
    if (counts[k] === 0) {
      evals.push(null);
      continue;
    }
    counts[k]--;
    const evaluation = evaluateHand(counts, ctx);
    counts[k]++;
    evals.push(evaluation);
    if (!haveBest || evaluation.cost < bestCost) {
      bestCost = evaluation.cost;
      haveBest = true;
    }
  }

  // A kong gives an extra draw. Take it when the hand is no worse for it.
  if (afterDraw) {
    for (let i = 0; i < options.length; i++) {
      const option = options[i];
      if (option.type !== "kong") continue;
      const kind = kindFromCode(option.kind);
      let cost: number;
      if (option.kongType === "concealed") {
        counts[kind] -= 4;
        cost = evaluateHand(counts, withMeld(ctx, "kong", kind)).cost;
        counts[kind] += 4;
      } else {
        counts[kind] -= 1;
        cost = evaluateHand(counts, ctx).cost;
        counts[kind] += 1;
      }
      if (cost <= bestCost) return option;
    }
  }

  // Score each discard. Ukeire only separates discards that are within one
  // shanten of the best, so it is only worked out for those.
  const read = readTable(view, weights, rules);
  let bestKind = -1;
  let bestScore = 0;
  for (let k = 0; k < PLAYING_KINDS; k++) {
    const evaluation = evals[k];
    if (evaluation === null) continue;
    let score = -evaluation.cost;
    if (evaluation.cost < bestCost + weights.shantenCost) {
      counts[k]--;
      const live = ukeire(counts, ctx, evaluation);
      counts[k]++;
      score += (live > weights.ukeireCap ? weights.ukeireCap : live) * weights.ukeirePerTile;
    }
    // Danger counts for more the further the hand is from ready: a hand
    // that is far away has little to lose by folding. (A strong threat is
    // never discounted: see discardDanger.)
    let far = evaluation.shanten < 0 ? 0 : evaluation.shanten;
    if (far >= weights.dangerByShanten.length) far = weights.dangerByShanten.length - 1;
    const danger = discardDanger(k, view, read, ctx.unseen, weights, weights.dangerByShanten[far]);
    score -= idiv(danger * profile.defence, weights.dangerScale);
    score -= keepValue(k, ctx);
    if (bestKind < 0 || score > bestScore) {
      bestKind = k;
      bestScore = score;
    }
  }

  // The first tile of that kind in the options: the lowest id.
  for (let i = 0; i < options.length; i++) {
    const option = options[i];
    if (option.type === "discard" && kindOfOwnTile(view, option.tileId) === bestKind) return option;
  }
  // Unreachable when a discard is offered, which it always is on a turn.
  return options[options.length - 1];
}

function kindOfOwnTile(view: AiView, tileId: number): number {
  for (let i = 0; i < view.handIds.length; i++) {
    if (view.handIds[i] === tileId) return view.handKinds[i];
  }
  return -1;
}

/**
 * A reaction to someone's discard: win if it can; otherwise take the meld
 * that improves the hand most, if the seat's appetite and the state of the
 * hand call for it; otherwise pass.
 */
export function chooseClaimIntent(
  view: AiView,
  tileKind: number,
  options: Intent[],
  profile: AiProfile,
  weights: AiWeights,
  rules: RulesConfig,
): Intent {
  const winIndex = findByType(options, "win");
  if (winIndex >= 0) return options[winIndex];
  const passIndex = findByType(options, "pass");

  const ctx = makeContext(view, profile, weights, rules);
  const counts = handCounts(view);
  const before = evaluateHand(counts, ctx);
  const securedBefore = securedTaiWith(counts, ctx) >= rules.minTai;
  const late = view.wallAtStart > 0 ? idiv((view.wallAtStart - view.wallLeft) * weights.urgencyLate, view.wallAtStart) : 0;

  let bestIndex = -1;
  let bestGain = 0;
  for (let i = 0; i < options.length; i++) {
    const option = options[i];
    let after: HandEval;
    let next: EvalContext;
    let threshold = weights.claimThreshold;
    let minGain = weights.claimMinGain;
    if (option.type === "pong") {
      next = withMeld(ctx, "pong", tileKind);
      counts[tileKind] -= 2;
      after = bestAfterDiscard(counts, next);
      counts[tileKind] += 2;
    } else if (option.type === "chow") {
      const a = kindOfOwnTile(view, option.tileIds[0]);
      const b = kindOfOwnTile(view, option.tileIds[1]);
      let low = a < b ? a : b;
      if (tileKind < low) low = tileKind;
      next = withMeld(ctx, "chow", low);
      counts[a]--;
      counts[b]--;
      after = bestAfterDiscard(counts, next);
      counts[a]++;
      counts[b]++;
    } else if (option.type === "kong") {
      // A kong draws a replacement instead of discarding, and only has to
      // leave the hand no worse.
      next = withMeld(ctx, "kong", tileKind);
      counts[tileKind] -= 3;
      after = evaluateHand(counts, next);
      counts[tileKind] += 3;
      threshold = weights.kongThreshold;
      minGain = 0;
    } else {
      continue;
    }

    const gain = before.cost - after.cost;
    if (gain < minGain) continue;
    let urgency = late;
    if (after.shanten <= 0) urgency += weights.urgencyTenpai;
    if (!securedBefore && next.securedTai >= rules.minTai) urgency += weights.urgencySecuresTai;
    if (profile.claimAppetite + urgency < threshold) continue;
    if (bestIndex < 0 || gain > bestGain) {
      bestIndex = i;
      bestGain = gain;
    }
  }
  if (bestIndex >= 0) return options[bestIndex];
  return options[passIndex >= 0 ? passIndex : options.length - 1];
}
