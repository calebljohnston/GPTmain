# Impact dice playtest

Open impact-dice.html and choose Compare dice to switch rules. The first River crossing is a fixed teaching roll. Next drill or the drill buttons deal random openings. Replay opening repeats the seed. The experiment uses the campaign’s four issued symbol dice and symbol-combo scoring in the two-row and numbered-symbol versions. It runs three short battles in memory, with fixed enemy pressure, no shop and no permanent progression.

In Two rows, four company dice and three number dice share one reroll. In Mixed faces, each of four dice has four symbol sides and two number-only sides. In Numbered symbols, every side carries both. High numbers on damaging faces add damage. Pairs or triples can repeat a matching face’s damage, ground and cover, and a straight of three doubles those faces’ ground and cover. Choose one pattern or use a single high number. Existing symbol damage multipliers resolve afterward. Separate number dice can power any qualifying symbol.

## Comparison

The audit enumerates every opening for each mission and starter set. A usable number combo offers at least one pair, triple or straight effect on active symbols. An extra immediate win means at least one pattern can capture while playing the high-number option cannot.

| Opening measure | Two rows | Mixed faces | Numbered symbols |
| --- | ---: | ---: | ---: |
| Usable number combo | 53.6% | 6.8% | 82.2% |
| Extra immediate win from choosing a pattern | 5.3% | 0.1% | 7.2% |
| Can lose fewer troops on a nonwinning play than the high-number option | 25.4% | 3.3% | 30.3% |

The simulated player prioritizes taking the position, then progress and surviving troops. It samples 20 hypothetical outcomes per hold pattern independently of future game rolls. Over 240 drills per version it played a pattern on 75 of 362 turns with two rows, 12 of 495 with mixed faces, and 100 of 347 with numbered symbols. It used the second row on 19 of 218 rerolls in the two-row version. These results depend on the faces and missions, particularly the frequency of shared numbers on mixed dice. The drills do not measure human preferences or campaign win rates.

To rebuild from the repository root, run `python source/experiments/impact/build.py impact-dice.html`. Run `node source/experiments/impact/check.mjs` to repeat the rule checks and audit.
