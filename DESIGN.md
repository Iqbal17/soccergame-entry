# DESIGN.md — "Sunset Strikers" soccer game

Decision record for the make.fun bounty "Make the best soccer game"
(best-soccer-game-20261207-1600). Written by the build coordinator before
any game code was written.

## Candidate concepts (weighed)

### A. 5v5 arcade kickabout, top-down, 2-minute match (CHOSEN)
- One player-controlled team vs an AI team, full pitch, two goals, kickoff /
  goal / full-time states, 2-minute clock, match ends at full time or
  first-to-3. Passing (short, ball travels), shooting (hold to charge, ball
  rises), stamina that drains on sprint and regens, simple AI pressing and
  marking, crowd reaction on goals.
- Pros: shows every judged element in the screenshots (pitch, two goals, two
  teams, ball, scoreboard, clock, a match that can end); genuinely playable
  and fun in 2 minutes; scope is shippable; top-down canvas is readable at
  small sizes, which matters because the judge sees shrunken screenshots.
- Cons: AI is simple; no offside / fouls / set pieces beyond kickoff.
- Verdict: best fit for the judging criteria, in priority order.

### B. Penalty shootout duel
- Alternate shooter / keeper, aim with mouse, power meter, best of 5.
- Pros: tiny scope, very polished feel possible, mouse play is natural.
- Cons: not a complete soccer game — no pitch, no teams moving, no clock,
  no match that "ends" in the soccer sense. Fails criterion 1 outright
  (needs pitch, two goals, two teams, ball, scoreboard, clock). Rejected.

### C. 1v1 street dribble game
- One attacker vs one defender + keeper on a small court, first to 5.
- Pros: tight controls, skill moves, easy to make fun.
- Cons: only two players on screen looks thin against criterion 1 (two
  teams); a 1v1 reads as a mini-game, not a soccer match. Rejected.

### D. Turn-based tactics manager
- Pick formations and plays, then watch the match simulate.
- Pros: original, deep.
- Cons: barely a game you *play* with keyboard/mouse; screenshots would
  show menus, not soccer; judging criterion 2 (fun/depth of play) is weak.
  Rejected.

## Chosen game: "Sunset Strikers"
- 5v5, top-down 2D canvas, pitch 960x600 logical units, goals at each end.
- Teams: home "Harbor Gulls" (teal kits) vs away "Ember Foxes" (orange kits).
  Original names, original art (all shapes drawn in code, no assets).
- Controls: WASD / arrows move, Shift sprint (drains stamina), X or J pass
  to the best teammate in the facing direction, Space or K shoot (hold to
  charge power, ball rises with power), mouse click passes toward the clicked
  point. P pauses, M mutes, R restarts after full time.
- Match: 2-minute clock (120 s), kickoff after every goal, first-to-3 ends
  the match early, otherwise full time at 0:00. Scoreboard + clock always
  visible; goal banner + crowd noise on goals; crowd dots in the stands
  react (jump) when a goal is scored.
- Feel: pass travels with a lead to the receiver; shot rises (ball scales
  up + shadow separates) with charge; ball friction, bounce off posts,
  goalkeeper dive; stamina bar under the controlled player.
- Scenes for screenshots via URL query (?scene=menu|kickoff|goal|fulltime,
  &score=2-1 etc.): real renders of the game's own code in distinct states.
- Sound: synthesized with WebAudio (whistle, kick thump, crowd swell) —
  no audio files, no network.
- Structure: one file per job under game/src/ (config, input, audio, ai,
  physics, render, game, main) + game/index.html; plain vanilla JS, no
  libraries, no network, no eval, no cookies, no service worker.

## Revision plan
- Pass 1: full game written fresh by a writer agent from the behavior
  contract below; play-tested in headless Chrome; screenshots taken.
- Pass 2: genuine revision (tuning + fixes found in play-test), retested,
  rescreenshotted. Both passes committed separately.
