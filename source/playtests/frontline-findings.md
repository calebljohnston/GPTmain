# Frontline Dice playtest

## Why try another combat loop?

In Supply Run, choosing a scorecard box usually determined score and income after the attack had already been calculated. In a 300-seed comparison using Scout, Carbine, and Smoke, holding soldiers and fishing for triples won 297 times with the suggested box and 297 with boxes filled in printed order. Both strategies passed equipment and spent nothing. Starter choice mattered. Some other kits performed much worse.

Frontline Dice gives each die three possible jobs, with two free orders per hand. Fire and Guard want the printed number. Maneuver uses the opposite face for power while keeping the printed number for links. Assigning a die removes it from the other jobs. Guard can cost a finishing shot. Taking a reroll can cost next turn’s third order.

Two developer interviews influenced the experiment. LocalThunk described how a card-leveling shop alone left an early version of Balatro wanting, and how persistent Joker rules gave runs direction. Greg Kasavin described the pull between pursuing a build and adapting to the offers a run actually gives you.

- [LocalThunk interview, Rogueliker](https://rogueliker.com/balatro-interview/)
- [Greg Kasavin interview, GameSpot](https://www.gamespot.com/articles/hades-changes-what-it-means-to-be-a-roguelike/1100-6483420/)

## What changed in testing?

- **Early prototype.** Playing the highest die on Fire, the next on Guard, and adding Maneuver when possible cleared 3,000 out of 3,000 scripted runs across three companies and two reward rules. More gear alone would have left that routine intact.
- **Enemy intent.** Later enemies can punish a repeated opening order. Field supplies expose the next opening attack and armor before the player accepts a route. The Bell Tower can be interrupted on its charging turn to weaken the following reply.
- **Low dice.** Before the Maneuver flip, allowing ones and twos improved the best Standard plan in 10 of 240 sampled situations where three or more high dice were already available. The release build raised that count to 61. The comparison values enemy damage, health, and future resources.
- **Build payoff.** Two qualifying pieces can earn a signature before the final position. An early Quickloader required both banked attack and a reroll. General-purpose policies almost never triggered it. In the release, spending at least four banked attack on Fire can restore Command. It triggered on 190 of 492 hands in which the simulated squad owned it.

## Release measurements

Run the following from the repository root. The two configurations use the same 120 seeds for each company and policy.

```sh
node source/playtests/frontline-campaigns.mjs 120
node source/playtests/frontline-campaigns.mjs 120 veteran
```

Combined, the simulations completed 3,240 campaigns, 54,987 hands, and 67,299 save round trips. Each row below contains 360 runs per difficulty, with equal numbers from each company.

| Policy | Standard wins | Veteran wins |
| --- | ---: | ---: |
| Fixed high-die opening | 112 | 25 |
| Alternate openings | 295 | 141 |
| Alternate and avoid marked dice | — | 228 |
| Choose one order ahead | 341 | 325 |
| Search complete hand sequences | 359 | 358 |

Changing just the enemy intent reversed the preferred plan on 29 of 60 identical Standard rolls. Changing just the company did so on 27 of 60. Changing just a boon, with the next encounter held constant, did so on 26 of 72. These are strict reversals under the harness’s declared scoring assumptions. Optimal play under a different valuation of health or future resources can differ.

Two reward forks now offer different destinations. In 180 Standard decisions with the same opening dice and gear, changing just the encounter reversed which sequence the simulation preferred 76 times. On Veteran it happened 97 times. On Standard, the route and its bundled item pulled in opposite directions in 33 of those decisions. The comparison rewards a clear, then values each health point as much as two hands of play. In a separate 2,400-campaign test of fixed routes, every route won at least 281 of 300 Standard runs and at least 252 of 300 Veteran runs with a one-order-ahead policy.

## Playability judgment

The strongest hands offered a reason to reverse order, spend health, or use a low die on purpose. In an isolated Relay browser run, a pair of ones cleared the 17-health Signal Depot. Maneuver flipped the first one to six power. Fire matched the second for three more power and spent ten attack banked on the previous turn. The enemy’s armor absorbed one, and the lethal shot canceled its reply.

Across the earlier revisions we played seven distinct browser campaigns and repeated the final seed to verify its ending. Echo Company cleared all five positions in 14 hands with 15 squad health remaining. Choosing Signal Flag and Thread the Gap earned Detonator. The equipment survived a reload. At the Bell Tower, Guard 6 → Fire 5 → Maneuver 4 chained three dice. The preview predicted the remaining 12 enemy health would fall to zero. The receipt showed 7 attack bypassing armor and 5 piercing damage from Detonator. A second playthrough reproduced the result.

In the branching version we replayed the same Signal Depot save twice on an 844 × 390 mobile browser. Glass Bridge → Switchyard cleared the rest of the operation in nine hands, ending at 17 health. Lockgate Bastion → Tollhouse Patrol took twelve, ending at 23. At Lockgate, Fire 5 → Guard 5 dealt zero damage and cost zero health. Reversing the two dice removed five armor, dealt eight damage, and cost one health. The new reward cards showed both the gear and the fight before committing. The two alternate encounters survived reload. At full health the interface now omits the healing offer. Playback shows an impact for each ten lost health plus the remainder, and highlights the order being resolved. A live check of an 11-damage shot displayed successive hits of 10 and 1.

Standard remains forgiving once a player learns to alternate openings. Veteran and the boss add reasons to break that habit. Each campaign visits five of seven designed positions. It has a much smaller variety of encounters than either reference game. The browser playthroughs were AI-operated, including some forecast-ranked choices. Caleb’s feedback applied to the earlier Supply Run. There has been no fresh human feedback on this mode.
