# Foothold · Western Front

## The gear roll and the attack roll

A fresh campaign starts with one soldier, one chosen weapon die and five attack dice. The first gear roll draws that weapon and rolls one of its six faces. After Beach Road, the player can add a second weapon die to the bag for free. Leaving it behind keeps the original weapon guaranteed.

1. **Roll gear dice.** Draw one physical die for each available type. The lead can draw their assigned items or spares in the bag. Other living soldiers keep their own assigned dice. The draw shows each active item's name, printed power and rolled face. A powered face adds its engraved bonus. Where available, redrawing a gear type costs one order.
2. **Roll attack dice.** Draw five dice from the attack bag. Each attack die matching the weapon face adds 3 attack. The enemy roll and the forecast are visible before firing. A one-die reroll leaves the enemy dice alone. Rerolling two or more gives the enemy a chance to improve one die. The gear and its faces stay fixed.
3. **Fire.** The lead's rolled weapon, gear, skills and attack dice determine the exchange. The enemy fires back. The battlefield holds the result until the player chooses the next action.

The following notes document earlier editions and their playtests. Current balance and phone playthrough results are in [the campaign playtest](qa/campaign-review.md).

## What changes a run

| Build | Decisions it changes |
| --- | --- |
| Inés Ortiz and the Welrod | Ortiz heals from printed 1s. The Welrod halves incoming damage with exactly one 1. With one already showing, a second 1 buys healing and costs the weapon's protection. Check the incoming roll before chasing it. |
| Claude Moss in woods or marsh | His lowest die copies the highest for patterns on those terrains. Four 2s and a 1 become five 2s. The same squad has a different reason to visit a bridge. |
| Vera North and Requisition | Equipping gear earns guard and a future order from Vera. Requisition pays for an equipment change and cuts the price of engraving a blank face. A draw spent changing loadout can fund the next camp visit. |
| Effie Long and Vickers | Vickers brings a supply die into the draw when available and converts powered supply levels into attack. Effie wants powered faces from two types. Stacking every upgrade on a single supply die leaves part of the build idle. |
| Oona Park and Signal Pair | Oona draws different die types when available. Signal Pair rewards a matching weapon and tactic number. At the workshop, powering the same pip on both types turns an ordinary pair into a reason to hold it. |
| Ada Wynn and Springfield M1903 | Ada rewards keeping exactly one die. The Springfield rewards keeping the unique highest die alone. A high even face can protect the squad and drive its attack on the same exchange. |

All 21 characters, 21 weapons, 21 tactics and nine equipment options have an inspectable rule in the Field Guide. Milestones at 1, 2, 3, 6, 9 and 12 secured positions expand the available pool. The 12th position completes the collection's unlock track. The expedition continues while the squad survives.

## Why the bag matters

Buying a new die adds a physical object with its own six faces. Commissioning a second Garand creates a fresh copy with its signature face. You can store an unneeded die at camp, then return it later with its upgrades intact. Each clash draws five dice from the active bag.

With ordinary draws, a particular two-die combination appears on 2/3 of opening trays from a six-die bag. Expand the same bag to eight and the chance falls to 5/14. Typed draws, storage and specialists let the player manage that cost. On a given die, powering one face gives a 1/6 opening chance. Powering three different faces gives 1/2. With up to three independent looks at that die, the figures become 42.1% and 87.5%. In play each extra look competes for orders and exposes the squad to the opposing roll.

## The terrain is part of the build

Each sector spans six successive landmarks, with locally connected roads converging on a fort. The overview shows the approaching forks and the path already taken. A bridge may offer an escort victory by accumulating guard. A marsh rewards low faces and a village rewards unused orders. Each combat objective offers another way to secure the actual landmark. The enemy still rolls and can hurt the squad during that attempt.

Quiet stops present their own decisions. For example, the ferry can restore the squad or yield a larger supply payment at a health cost. Five fort rules recur in rotation. At the first fort the highest enemy die sounds an alarm, and matching it protects the squad. At the third, two separate player dice must answer the enemy's lowest and highest faces to open both gates.

## Research behind the changes

LocalThunk described constraining Joker descriptions so a player can understand an item quickly and discover the strategy through interaction. We used short, inspectable rules and tested whether swapping a single leader actually changed a decision. [Game Informer interview](https://gameinformer.com/interview/2024/03/21/balatro-was-almost-called-joker-poker-and-other-details-from-its-creator)

Tann's selective rerolls and Subset Games' visible attacks informed the decision to roll the enemy first and show the cost of committing. The uncertainty in Foothold comes from actively inviting another roll. [Slice & Dice](https://play.google.com/store/apps/details?id=com.com.tann.dice) · [Into the Breach](https://www.subsetgames.com/itb.html)

Dice Forge makes the face itself a purchase. The Quest for El Dorado connects choices about a player's deck to the physical ground that deck can cross. We linked those ideas by letting a low face, an unspent order or a supply die secure a particular place on the map. [Dice Forge](https://www.libellud.com/game/dice-forge/) · [The Quest for El Dorado rulebook](https://product-files.ravensburger.cloud/manuals/665012.pdf)

## Ten design and playtest passes

| Pass | What we tried and what changed |
| --- | --- |
| 1. Remove the scorecard | We traced the existing default client, its scoring boxes and its iPhone launcher. The new campaign commits a roll directly to a clash. Patterns give immediate effects, and previous saves remain playable in their own edition. |
| 2. Make the workshop decision real | We compared the odds of concentrating and spreading upgrades. A fresh copy starts with one powered face. A stored die keeps its own improvements. We exercised commissioning, storing, restoring and upgrading through the actual camp controls. |
| 3. Make holding cost something | Early held-face rules were vulnerable to tapping Hold immediately before committing for a free bonus. Those effects now require the die to survive a real reroll. The opposing die may improve on that same reroll. |
| 4. Make the terrain worth reading | We put the convoy on the bridge, low-pip markers in the marsh, and reserved orders in the village. Two starting orders completed an early version of the village objective immediately. Raising the target to three left the one-exchange rescue available to specialized squads. |
| 5. Give the expedition a shape | We checked lane connectivity across 100 first sectors. Each allowed 99 connected six-landmark paths into the fort. The road topology repeats by design. Landmarks, risks and quiet stops vary with the seed, and five fort rules change the final exchange. |
| 6. Check what recruiting buys | We tested independent wounds, changing the active soldier, equipping a new recruit, and clearing a position on the same turn a soldier fell. Both sides resolve. We corrected the forecast for the case where completing the objective also costs the squad's last soldier. |
| 7. Test whether one pickup changes a decision | We ran all 72 items against 180 fixture boards, checking their distinct rules. With four 2s and a 1 in the woods, Mara should reroll the 1 and Claude should keep it. The paired-hand regression checks the reversal across every player and enemy replacement face. |
| 8. Tune the opposition | Initially, a policy that immediately committed every hand reached the third fort in 35 of 36 runs. Increasing later pressure, rewarding enemy matches and adjusting lead bonuses made the quality of equipment and reroll decisions matter in the subsequent matched-seed sweep. |
| 9. Put the game on a phone-sized screen | We exercised route selection, enemy dice, the camp, face upgrades, save restore and the next fork by touch. We moved primary actions inside the safe area, gave the leaders individual portraits, and changed the camera to follow the march into a close view of the chosen landmark. |
| 10. Replay the complete expedition | We reran four policies on the same 160 seeds, checked the old launcher, and exercised reloads and two open tabs. We also checked malformed backups against valid states in all five phases. The reference results below describe the delivered rules. |

### Matched campaign results

Each policy played the same 160 starting seeds with the same route and camp purchasing policies. Runs ended on defeat or at 18 captured landmarks. The forecast-aware policy could change leaders, equip items and evaluate holds against independent sample rolls. It had no access to the actual next roll.

| Combat policy | Median ground secured | Reached first fort | Reached third fort |
| --- | ---: | ---: | ---: |
| Commit the opening roll | 9 | 124/160 | 0/160 |
| Hold matches or high faces when under pressure | 9 | 120/160 | 0/160 |
| Chase rerolls whenever available | 7 | 110/160 | 0/160 |
| Evaluate the forecast, equipment and lead soldier | 18 (test cap) | 159/160 | 83/160 |

The forecast-aware policy used 2,848 rerolls. Its immediate evaluation improved 2,124 times, fell 639 times and tied 85 times. The test cap limits conclusions about late expeditions. The benchmark measures one bot's decisions across several systems together. It cannot assign the gain to rerolling alone, or tell us whether a human finds the next fork worth playing.

### Reproduce

From this directory, run the following commands.

```sh
node --test qa/*.test.cjs
node qa/contracts.cjs
node qa/catalog-check.cjs
node qa/paired-hands.cjs
node qa/campaigns.cjs 160 18 stop,selective,risky,decisions
```
