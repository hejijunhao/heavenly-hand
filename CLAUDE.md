# Heavenly Hand — agent brief

This repo is the game bible for **Heavenly Hand (天胡)**, a premium Singapore-style mahjong game. Read `vision.md` first.

## Mode: discussion, not implementation
- This is a design conversation between Phil, Nova (Phil's game engineer) and you.
- **Do not scaffold code, pick an engine or set up a build.** Engine and platforms are explicitly deferred.
- Work on two things, in this order:
  1. **Lore & design**: world, characters, style, branding, aesthetics.
  2. **Mechanics**: the game *around* mahjong (collectibles, points, challenges, progression, status), not the mahjong rules themselves.

## How to contribute
- Propose a few strong options, not many weak ones. Challenge weak ideas. No filler, no generic AI or SaaS language.
- Aesthetic is tactile and material (bone, bamboo, felt, shophouse light), never casino gold-and-red.
- Hard rule: money buys time at the table; everything you show off is earned by playing. Points, packs and items are never cashable, tradeable or giftable.
- When a decision is agreed, update `vision.md` (prose source of truth) and `bible/index.html` (visual bible). Mark tiles `locked`, `draft` or `open`.
- Commit small, with clear messages. Don't push without Phil's say-so.

## Reference
- `refs/actionable-gamification.txt` (gitignored, Phil's copy): Yu-kai Chou, *Actionable Gamification* (the Octalysis framework, 8 core drives). Use it as the shared vocabulary for the mechanics phase. Map each system to its core drives, and prefer white-hat drives (meaning, accomplishment, ownership, creativity, social) over black-hat ones (scarcity, unpredictability, loss avoidance) except where we use those deliberately.
