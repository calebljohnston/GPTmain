# Foothold

## Western Front dice-bag campaign

The main launcher opens the dice-bag expedition. For a new campaign, choose a soldier, pick their starting weapon and review the kit before deploying. Pick a route across the map, inspect the enemy's dice, hold any dice you want to keep, and decide whether to spend another order. A weapon or piece of gear issued to a soldier stays equipped across encounters. At camp, spend supply on a recruit, a die, a link between dice or one face of a particular die. The map advances into another sector after each fort.

The current source lives in `western-front/field/`. From the repository root, build the playable release with `python source/western-front/build.py /path/to/output`. The previous edition remains available at `scorecard.html` for its original campaign saves.

## Previous Western Front scorecard campaign

**Start campaign** deploys a Scout, Pistol and Smoke screen directly into Normandy Beach. The first standard deployment starts with 2, 2, 3, 4 and 5. It already scores a small straight. Keep 2, 3, 4 and 5 and reroll only the spare 2 to chase a large straight. Only a 1 or 6 completes it. **Choose squad** lets you pick a different loadout and visit the shop before rolling. **Continue** resumes your exact hand.

In a new company, each unused throw blocks one hit from the current enemy reply. The battle forecast shows the enemy health damage after armor, and the chance of losing at least one troop. Tap it for the arithmetic. The first two positions roll one reply die per 25 remaining enemy health, rounded up. River Crossing rolls one per 28. At zero health, the enemy cannot reply. The first two positions let you requisition and train equipment before you cross the river.

On turn two at River Crossing, 60 total attack silences the bridge guns for that turn. Armor still absorbs attack and a scorecard support volley counts toward the 60. Losing the threshold on a reroll restores the enemy reply. Companies started before this rule keep their original River encounter.

The first find changes which numbers to hold. A carried Scoped rifle rewards matching dice. A Rifleman rewards consecutive numbers. The new find appears on the first throw at the next position, then joins the usual draw. The shop can also improve one face on one die. A trained six still counts as a six when scoring.

Later requisitions call out one interaction with the kit you would keep, including the equipment or number pattern it needs. A replacement that removes the named partner does not claim the combination.

The scorecard files each attack automatically. Open **Scorecard** during a hand to choose a different open box. Every 15 points earns one Supply. Finishing the thirteenth box calls in a support volley for half the score, rounded down. Additional campaigns, prior versions and copy/paste saves are accessible from **Menu**.

## Alternate campaign · Breakthrough

Choose **Menu → Alternate · Breakthrough** to play the reverse tower-defense campaign. A fresh run starts with an empty 13-box scorecard and two routes to a supply depot. Build your hand with up to three throws, holding any squad or number dice you want to keep. Choose an open scorecard box, a route and an order. Press **Score & send** to bank the points and send all three sections together using the dice showing. You can commit after any throw.

Assaults damage outposts permanently. Sprints leave them standing and try to get troops past their fire. Destroying the depot wins immediately. If it survives the thirteenth box, the completed scorecard supplies six reserve sections on a fresh run, plus one per 25 points, including the 35-point upper bonus when earned. Choose a route and order for that final push. The depot must fall on this last deployment. This campaign has its own save.

From the repository root, run `node source/playtests/breakthrough.mjs 500` to compare four strategies on the same 500 seeded battlefields. The runner reports how often each strategy captured the depot early or with the final reserve.

## Earlier six-position campaign

Lead a company through six short battles, starting with 12 troops. Each hand gives you three manual throws across three special dice and five number dice. Tap a rolled die or its name to hold it. Tap a held die again to release it. Held dice keep their faces on rerolls of either row or both rows. Info below each die shows all its faces, equipment and combo links, including before the first throw and after the last. Soldiers and equipped weapons add 10 damage each. A total of at least 17 dots adds 10 damage for each complete group of 17. Three or four of a kind, full house, small or large straight, and Yahtzee multiply the damage. Other rolls score as Chance. These are Foothold damage multipliers. Armor takes the hit first unless a face grants penetration. Every 50 enemy HP remaining gives one reply die, rounding up. Clear the patrol, pick a reward and advance to the next position. Saved battles from an earlier version finish under their original rules and switch on advancing.

During an attack, watch the highlighted special dice build the squad's score, then the counted numbers and combo multiplier. The battlefield and health bars show where the damage lands before the enemy rolls. Use **Speed** during an attack to cycle between 1×, 2× and 3×. **Skip to result** opens the settled hand. Your speed setting carries across hands.

After your fifth attack, open **Choose company specialty** to take Hunter section or Support section for the operation. An aimed Three of a kind against an enemy line that has lost health adds up to 30 direct damage for Hunter. A Straight with a Support gun or Field mortar lets Support retain ground through an enemy surge. You can defer the choice and return through **Company kit** in the position header.

Your rank grows when you move to the next position. The company health bar shows current troops and capacity. Between positions, compare how much capacity and recovery each reward gives you. Field modification changes one face of your third special die. A six that improves your number set joins the best five. Otherwise it acts as Called shot and lets you aim. The title tracks your operation record. Use **Menu** to copy or restore your campaign save.

The scorecard has six upper boxes and seven combination boxes. Tap the suggested box next to Attack to change where the five scoring dice go. A full house of 4-4-4-2-2 can file 25 in Full house or 12 in Fours. Each box fills once. Reaching 63 upper points adds 35. Every 15 card points earns 1 Supply across hands and cards. Attack uses the rolled combination’s combat multiplier whichever box you file. A full sheet starts a new card on the next hand.

A fresh company starts with 4 Supply and can afford a first training before throwing. Reaching half enemy health pays 1 more, and clearing a position pays 3. Visit the **Field shop** before the first throw at a position or at the free promotion screen. A purchase can train a weapon, an action or the Six face, replace an individual side with a Sapper or Burst rifle, or issue Sandbag rolls. Field purchases last for the operation.

Both defeat and victory bring you to **Headquarters**. The company earns 3 merits on finishing, 2 more for victory and 1 for each new personal-best position. The service ribbon unlocks the Quartermaster order. Buy and equip one standing order for your next company. Your HQ record, cards and medals travel with the saved game.

Use the view control on the battlefield to switch among Front line, Terrain board and Field glasses. Your dice, health and encounter carry across views.

For a repeatable campaign and save-recovery playtest, run `node playtests/hand-campaigns.mjs /tmp/foothold-runs 180 25` from the source directory. The arguments select the results directory, duration in minutes and CPU percentage. Each checkpoint records run totals and per-position pacing.

## Earlier Western Front triads

Open `triads.html` for this edition. A new attack starts with eight unrolled dice. Press Roll to throw them, tap dice to hold them, and press Roll again to throw the loose dice. Each attack allows five throws including the first. You can attack earlier.

Build a set around three soldiers, two weapons, two numbers and a squad tactic. Assign each weapon to a soldier. A number can strengthen one person or weapon at full value, or give each soldier half its value rounded down. Inspect the attack forecast to see how additions, multipliers and enemy armor change the damage each soldier deals. The fight ends in victory when enemy troops reach zero. Ground improves subsequent attacks. Surviving enemies can reduce your troop count.

The new campaign and its copyable backup have a separate save slot. The previous dice campaign opens in `field-company.html` and the earlier card campaign opens in `card-front.html`. Both use their existing save keys.

## Earlier Western Front dice campaign

### Field guide release

**Learn to play** opens a one-turn practice battle. Hold Scouts and a 4, reroll the two middle dice, and choose which symbol your pair doubles. **Try a field decision** repeats an Infantry opening with three ways to play it. Keep 5 ground and avoid losses, risk one die with a 1-in-6 chance to capture, or pay 2 supply for an immediate capture. The forecast and recap use the same combat rules as a campaign. Practice uses a separate company.

**Menu → Operation map** shows the ten positions, the hospital/depot fork, and the next two enemy replies if a fight continues. Regional bosses have distinct silhouettes and combat cues. After a defeat, **Review last roll** checks whether a change of number effect, crew or paid die turn could have captured or kept troops alive. Try a guaranteed alternative in practice, or inspect the favorable sides in a possible one-die reroll.

The fourth, sixth and eighth field shops can sell one piece of equipment for 6 supply. A Rangefinder adds 3 damage before multipliers for exactly one number and a crewed weapon. A March compass adds 3 ground for a troop and two different numbers. Signal flags add 2 cover for two different troop types. The first qualifying play in each position activates the equipment. You can carry one item. A new purchase shows what it replaces, and changing a die face shows its effect on the carried item's opening odds.

On 2,700 fresh Normandy starts with a simple hold-and-reroll policy, 2,663 cleared three positions, 888 reached the boss, and 372 won. That gives a 13.8% clear rate per start and 41.9% per boss arrival. The same policy at plausible HQ purchase milestones won 11.4% in Northern France, 15.7% in the Ardennes, 18.0% in the Rhineland, and 20.6% in Bavaria. To reproduce a region, run `node western-front/roll-audit.mjs 900 learn company-infantry-arrival,company-patrol-arrival,company-aid-arrival 0 146701` and replace the region index 0 with 1 through 4 for the later operations. The [design notebook](dist/roguelike-research.html) details the purchases assumed and the first-time-player questions that need human testing.

### Starting kit and campaign rules

A new operation starts with a choice of three companies. Infantry can earn supporting fire from staffed weapons and two troops. Scout Patrol earns ground for rolling Scouts with numbers. Aid Convoy rewards committing the opening roll with enough cover to recover wounded troops. Each company has a starting kit, and its individual dice can be customized. A kit must include at least one troop face.

**Turn die** spends 2 supply once per position to move a die to its next different printed face and hold it. The preview shows exactly how the replacement scores. This uses the same supply as the field shop. Holding a number or uncrewed weapon shows the chance of finding its partner on the remaining dice. A shop refit shows how it changes the opening chance of matching numbers.

The six illustrated locations cover the beach exit, bocage, river crossing, rail depot, winter ridge and bunker. Near and distant scenery move as the company advances. Action labels appear over the troops, equipment or opposing line affected.

For the first overnight release, one automated strategy that holds dice, compares forecasts and buys die turns for immediate captures or survival won 155 of 1,080 fresh Normandy runs with Infantry (14.4%), 107 with Scout Patrol (9.9%) and 123 with Aid Convoy (11.4%). Reproduce with `node western-front/roll-audit.mjs 1080 learn company-infantry,company-patrol,company-aid 0 80808`. Existing operations keep their original rules. For additional playtests, compare how often new players discover their specialty, whether refitting creates a second viable build, and how many optional objectives change a hold.


New operations start with four six-sided dice. Each standard die has four troop, tactic or weapon symbols and two numbers. All standard dice carry a 4. Choose one optional number die (1–6) in an existing slot. Hold any dice and reroll the loose ones once, or play immediately. A troop operates one weapon. Smoke and supply work alone. Headquarters can unlock a fifth die and a third roll.

The highest number adds its value to an attack. A number pair or triple can instead double or triple one active symbol’s damage, ground and cover. Three consecutive numbers can double all printed ground and cover. **Choose effect** compares the outcomes before committing. The field shop’s **Dice workshop** fits any number on one side for 2 supply. **Menu → Restart from scratch** opens a confirmation before erasing local Western Front progress and taking the player to Normandy setup.

In the supply shop, choose a face and then the die and side to replace. The offer shows its cost, the wallet after purchase and the change in face odds on that die. Face training increases a symbol’s power wherever it appears. Face replacements apply to the current operation. Earlier pooled-roster saves can finish with their original odds and combat rules.

The forecast adds face damage and active pair bonuses first. Called shot (Rifle section, M1 Garand and Spotter call) multiplies total damage by 1.5. Company colors multiplies by 1.25 with two different troop types. Round down after each factor, then apply enemy protection. Practice a combo uses seed 1018237009 and the issued dice. Hold the 4 and Scouts. Reroll the middle dice and compare 6 damage with doubling the carbine to capture the beach exit with 8 ground.

Run `node --test tests/*.test.mjs western-front/*.test.mjs` for regression checks. Run `node western-front/roll-audit.mjs 1080 learn mixed,mixed-reserve,mixed-trained 0 4000` for the previous mixed-dice edition’s Normandy simulations with the issued dice. Using one visible-forecast strategy, fresh companies reached the boss 286 times and beat it 102 times (9.4%). One Reserve roster upgrade raised wins to 135 (12.5%). The fully trained comparison won 1,014 runs (93.9%). The strategy buys supplies, holds and rerolls, and chooses a number effect using the displayed outcome. These figures describe the simulator’s choices. For the browser walkthrough, build with `python western-front/build.py dist --phone-check` and open `roll-check.html` from a local static server.

See [the roguelike research and playtest notebook](dist/roguelike-research.html) for design comparisons, measured results and the prioritized backlog. Reproduce its matched Normandy audit with `node western-front/depot-audit.mjs 900 47220 all`.

## Earlier Western Front card campaign

On a phone, the battlefield spans the screen. The hand fills one row in landscape and two in portrait. Tap a card to queue or undo it, Card info for the full rule, Plan for the forecast and play order, or Briefing for the objective and enemy reply. The field shop shows every offer and its price together. Tap an offer to inspect or buy it. Longer reference sheets have Previous and Next controls.

After a combat defeat, Replay the final turn restores the original hand, equipment, enemy intent and risk roll for one practice turn. Compare the two results, or reveal one legal way to capture or survive. If every legal sequence loses, the debrief says so. Replay is also available on the title screen until the next operation starts. Loading an older defeat can recover the turn when its matching prior autosave is available.

The iPhone launcher opens a turn-based deckbuilder across five operations of ten positions each. A victory opens the next region, from Normandy to the Alpine Redoubt. The Earlier campaigns link opens Road to Raven Ridge on the same browser origin.

Choose Practice battle from the title or card key. Beach Exit starts on turn one of three with ten troops and the same six opening cards on every replay. Practice uses its own company and the normal combat rules. With two or more cards queued, tap Reorder to try moving a card earlier and compare the forecast before applying it.

The side-view battlefield follows each queued card and the enemy reply. The camera holds while the position is contested. Capturing it opens the road to field camp, and marching from the shop takes you into the next encounter. Skip playback or open Last turn to review the card effects.

Each battle starts with a deployed squad, a six-card hand and two command points. Play two one-point cards or commit both points to a card like Forced march. Spend one point to cycle the hand and bring a third point into the next turn. Hold position to keep the hand, take four cover and bank a point. Holding uses a turn and skips the squad attack and equipment effects. Squads and gear stay on the field for the battle. End a turn with a spare order to carry one into the next hand. Break the defense or reach the ground target before the enemy reply. Supply buys cards, ranks, replacements, and deck thinning between positions. Some shops offer a legendary contract that strengthens the next enemy. Merits and unlocked formations stay at headquarters between operations.

Risk the last queued card for +4 hits, ground or cover. The forecast gives both outcomes and the enemy reply. The turn's opening adds 20 percentage points to the base 40% chance, and a matching setup adds 15. A missed roll costs up to 3. Each turn keeps its roll through a reload. A veteran equipment issue after the first win can give the starting formation rank 2 and matched gear rank 3 for the rest of that operation.

A rival officer appears at position three or four. Meet the officer's two conditions in one turn to earn supply, prevent the boss reinforcement, and start subsequent battles with the formation’s matched gear at rank 2 or better. After position five, choose the hospital for up to five troops on arrival or the harder depot for its advertised upgraded card on victory. Earned merits fund both general headquarters upgrades and three courses for each region. A position saved on the old three-point budget keeps its hand and queued orders. The new budget begins at the next position.

Shops let you add a card or swap it for one copy from the deck at the same price. The workshop offers two mutually exclusive specializations for one card in the deck. Either applies to every copy for the operation and can stack with ordinary ranks. Run `node western-front/diversity.mjs 200` to compare six buying strategies on matching routes with the same combat policy and starting formation, including the number of distinct turn outcomes and shop baskets.

Troops, equipment and tactics use the same labeled icons in the hand, deck and shop. The turn forecast shows hits, ground, cover and projected troop losses before committing. The title and battle screens both include a worked combo example in the card key.

Each field shop offers a squad to recruit. Replacements restore up to five troops immediately. A recruited squad adds its card and assists a different lead once per position whenever the printed condition is met. Recruits refresh at the next position. Additional copies improve draw frequency, and retiring or swapping the last copy removes that role from support. The first four roles are Rifle section, Scouts, Engineers and Field medics. The other three come from headquarters unlocks. Current Western Front saves can recruit at their next squad purchase.

On 150 matched Normandy starts, the limited-search policy cleared the region 9 times and averaged 7.05 positions. The adaptive and scout policies each cleared it 22 times. Random play averaged 2.91 positions. Reproduce the comparison with `node western-front/playtest.mjs 150 0 learning,adaptive,random,scout`. The limited-search policy checks Hold and eight sampled card sequences per turn. To compare personnel and recovery, use `node western-front/diversity.mjs 400 5000`.

Run `node --test western-front/rules.test.mjs` for the rules and save checks. To replay progression across all regions, run `node western-front/pace.mjs journey 240 0 entry learning 25000`. These campaigns purchase training from their own earnings and use fresh draws on each attempt.

Run `python package_source.py`, then `python build_web.py` to reproduce the full release, including the original launcher and earlier campaigns. For phone-interface tests on a disposable local origin, run `python western-front/build.py web-release --phone-check` after the full build, serve web-release, then open phone-check.html and choose Run phone checks. The test uses a separate save namespace and exercises the same bundled client through its controls. Production uses game.html and loads all art and fonts from the release.

Road to Raven Ridge is a turn-based dice and card game for iPhone. Start with ten troops, take two positions, then capture Raven Ridge by day five. You get one attempt at the ridge.

## Road to Raven Ridge

- Choose a position for its reward. Each troop you send rolls one die and uses one packing space. A fourth troop costs two supplies. Troops at camp stay safe.
- Your squad works out winning dice combinations automatically. When an optional mission would cost a win, choose the reward or the fight. After clearing the first wave, you may send a troop home with 2 supplies or keep the squad together. If defenders hold, commit scarce equipment, pay 2 supplies for a six, risk a reserve volunteer, hold or withdraw.
- Positions grant heroes, vehicles and equipment for the run. Three wins with singles or pairs unlock training. Before deploying, Practice pairs lets the squad favor Teamwork when both attack plans beat the same number of defenders. At camp, supplies buy replacements, another card for the draw pool, or a lasting ability.
- A legendary side mission can appear on a detour after the ridge opens. Its contract costs one supply and needs two specific dice on the opening roll. The detour has an extra defender and a guaranteed enemy 6 each roll. New expeditions also face a guaranteed enemy 6 each roll at the ridge. Take the position to keep the legendary card. Waiting makes the ridge stronger by one defender per day. Repeat expeditions vary the starting positions and draw.
- The game saves each action. Use the Foothold menu to copy a backup to Notes. Open Saved runs to restore a backup as a separate expedition.
- Run `node --test tests/*.test.mjs` for rules and saves, and `node tests/dice-balance.mjs` for matched campaigns. Serve the project root on a disposable origin and open `tests/dice-browser.html` to play through the phone interface.

### Overnight playtest record

The first pass removed forced re-roll taps after a cleared wave. On 1,000 matched first-expedition seeds, the three-troop policy went from 708 manual rolls with no enemy dice and no pending side mission to 27. The remaining rolls allow banking protection. The opening tutorial hand stays consistent on a first expedition. Repeat expeditions sampled all 16 opening route pairs and all ten starting equipment combinations.

Run `node tests/dice-replay-audit.mjs 2000` to compare going straight to the ridge with chasing a legendary side mission. Across 2,000 repeat expeditions the hunter earned a legendary in 222 and both in 25. Of the 385 seeds where the hunter took a detour, only the direct route won on 23 and only the detour won on 53. Both won on 298 and both lost on 11. These are scripted play styles. Four campaigns also ran through real browser controls at phone widths, plus an additional legendary mission and a mid-battle save and reload.

A later pass compared squad sizes on 2,500 repeat-expedition seeds (31 + 2,389 × index). Two-troop companies previously won 406 campaigns. Allowing a fourth roll alone won 537, and limiting enemies to two dice per roll alone won 436. Combining those rules won 1,305 and reduced troop losses from 7,161 to 4,934. The three-troop comparison won 2,095 before and after. The deployment cards now show each squad size’s roll limit and enemy dice. A squad keeps the rules for the size it departed with. Existing battles and saves remain readable.

The automatic-combat pass replayed 1,000 repeat-expedition seeds under nine policies (`node tests/dice-command-audit.mjs 1000`). The previous direct policy needed 27,713 taps just to assign winning dice. The new direct policy needed zero and made 5,374 combat decisions. Across 42,850 new combat orders, zero had just one offered option and zero left state unchanged. In five 320–390 px phone-width browser campaigns, 27 combat orders reached three wins and two losses. Reload, backup/import, gear swaps, the legendary mission fork and landscape layout also passed. In a separate screen-text playthrough, repairing the relay gave up one immediate kill, cost one troop on the next roll, and paid out an Armored car. These are browser and simulation measurements. Perceived difficulty and enjoyment on a physical iPhone still need player feedback.

The direct policy won 938/1,000 (843 on the previous release). Rush won 414, two-troop patrols 714, and a depleted start with three troops and no supplies won 849. The direct policy's 62 defeats were all at the ridge. Changing only the escort choice swung 95 results (56 wins only with the escort, 39 only with the full squad). Pair practice raised pair victories from 3,979 to 6,171 on the same seeds. For legendary hunters, a reinforced detour and a rarer second opportunity reduced double-legendary collections from 54 to 7/1,000. Hunters found at least one in 180 runs. Twin stars actually returned dice in 113 runs and Lucky compass did so in 3. Among 279 matched opportunities with the same hunter policy, 9 campaigns won only by detouring, 3 only by going straight, 266 both ways and 1 neither way. The hunter still wins frequently, and the compass rarely fires. Both are candidates for the next pass.

## Earlier campaigns · Company Run

From Earlier campaigns on the title screen, open a saved company or choose Iron Vale campaigns.

- Aim for Raven Ridge, four crossings from the start. Break the enemy to mark the next one for a critical, or block the convoy’s required amount before it leaves and recruit its survivors. The enemy attacks after the second card if it survives. Casually blocking after the convoy departs can still protect troops and store counter power.
- Tap the played first card to change it until an attack or crossing resolves. If one card remains after a crossing, it comes into the next opening hand alongside a drafted card. Every fourth crossing gives run-long training in strike damage or block according to how you crossed.
- At the field requisition, read the next contact, then choose a card or replacement troops. A drafted card enters your next opening hand. At zero troops the run ends. Three or six cleared sectors unlock alternative starting companies.
- **Start a new company** creates a separate slot. **Saved companies** reopens previous slots. **Deck → Copy Save** copies the current company and its unlocked record to Notes. The title screen's **Paste Save** opens a backup in its own slot. If the browser cannot write the clipboard, manually copy the selected text. Iron Vale saves use their original menu and format.
- To reproduce the balance check, run `node tests/crossing-balance.mjs` for matched opening choices and `node tests/company-balance.mjs` for play policies. Run `node --test tests/*.test.mjs` for rules and journal checks. On a disposable test origin serving the project root, open `tests/company-browser.html` for full runs, phone sizes, return to Iron Vale and save continuity.
- Company rules, catalog and tuning are in `dist/js/company.mjs`. Convoy and milestone tuning are in `companyroute.mjs`. The journal and Notes format are in `companysave.mjs`, and the phone interface is in `companyui.mjs`. Campaign slots use separate namespaces. No server state or real-time clock is required.


### Roads to the ridge

After the first clear of each leg, choose a relay station or field hospital. Both routes rejoin at the third crossing. Securing the relay grants one free mark. Securing the hospital grants one call for up to four replacements. Use the call before the first card of any round at either of the next two crossings. The camp forecast, choice, spent support and reversible hand share the company journal.

### Learning a hand

The combat screen shows remaining enemy damage, forecast troop losses, and the first or final card choice. Setup cards name a stronger follow-up from the current hand when one exists. On the final play, each option names its result. **Explain hand** expands individual calculations, applied bonuses and definitions. Between sectors, **Explain choices** describes the actual offers. Resources and crew details remain available in the deck view.

**Practice one round** uses the live card rules on an independent, unsaved company. Play Forward Observer and compare the two finishes. Rifle Section earns a breakthrough with 16 troops and carries Shield Detail. Shield Detail escorts the convoy with 19 troops and carries Rifle Section. Exit at any point to return to the menu or the same live hand. The practice can also be started from in-game help.

The presentation helpers are in `dist/js/companyhand.mjs`. The clarity regression tests compare the final-play text to actual casualty outcomes and check that explaining a hand does not change it.

### Command staff and special ammo

After the first clear, two named leaders compete with calling in replacement troops. Hiring adds a passive and puts that officer's signature card in the next opening hand. Up to two leaders can serve together. Signature cards earn levels at three and six plays. The next equipment issue lets you kit out a leader. **Crew & deck** shows each officer, personal gear and promotion progress. Between sectors, use it to move previously issued items. A new sidearm, satchel, optic or radio changes only the wearer's signature.

Vehicles and the Lantern Carbine work empty. Loaded cards spend the displayed ammo automatically. The company receives one round per sector and carries up to three. The Munitions Runner can refill it during a hand. Staff, promotions, equipment and ammo belong to this company's save. Pre-update hands and requisitions resume with their original contents.

The officer catalog and equipment rules are in `dist/js/companycrew.mjs`. Run `node tests/staff-balance.mjs` for a 48-seed comparison of twelve single-officer loadouts. The normal-run audit is `node tests/company-balance.mjs`.

## Run locally

Serve the static directory with `python3 -m http.server 8090 --directory dist` and open the local server in a browser. There is no build step, account or backend dependency.

## Publishing

Run `python3 package_source.py` and `python3 build_web.py`. The web-release directory contains the two stable Home Screen entries, game.html, the source archive and all local assets. Publish those paths to the existing foothold-iron-vale-v1 branch. The entry resolves the branch on launch and keeps the game on its original save origin. Earlier commit-pinned icons can be replaced once with the branch play.html link. Each campaign has an independent autosave on the same origin. The main menu offers New campaign and Saved campaigns. Campaign 1 reads the previous journal in place. Notes backups can open as separate campaigns through Settings → Paste Save.

## Source

- `dist/js/plays.mjs` composes legal card sequences, previews their consequences and commits them using the same underlying orders.
- `dist/js/front.mjs` and `frontview.mjs` implement the command-hand rules, intentions, combos and phone hand.
- `dist/js/content.mjs` defines tuning, authored layouts, enemy roles and equipment.
- `dist/js/engine.mjs` resolves movement, combat, objectives, casualties and territory.
- `dist/js/expedition.mjs` handles runs, persistent headquarters and announced columns.
- `dist/js/cards.mjs` handles reserves, card legality, draws, discards, combo effects and redraws.
- `dist/js/storage.mjs` validates, checksums, migrates and journals local saves.
- `dist/js/board.mjs` draws terrain, miniatures, targeting and action playback.
- `dist/js/views.mjs`, `app.mjs` and `style.css` implement the Iron Vale title screen, campaign, hand and mobile controls. All game artwork and fonts are local to the distribution.

## Verification

Run `node --test tests/*.test.mjs` for rules and storage regressions. Run `node tests/deck-balance.mjs` for the 72-run depot comparison, or `node tests/route-audit.mjs` for the 144-run audit across both routes. Earlier policy scripts exercise the underlying tactical rules independently of the deck.

Run `node tests/play-audit.mjs` for 144 current campaigns and `node tests/upgrade-audit.mjs` for 144 matched paid/free continuations.

Run `node tests/hand-balance.mjs` for the 144-run command-hand audit and `node tests/draft-audit.mjs` to replay each offered doctrine from matched post-crossing saves. Open `/tests/command-browser.html` on a disposable local origin to exercise Iron Vale, Notes backups and five viewports.

For the legacy browser suite, serve the project root with `python3 -m http.server 8091` and open `/tests/browser.html` on a disposable local origin. The suite drives the controls through victory, an escalating front, a full run loss and a restart. It also checks five viewport sizes, card preview and cancellation, undo, interruption and reload. It temporarily isolates the Foothold saves on that origin and restores them at the end.

Export and import are available through Settings. The browser-local deck edition imports the existing Iron Vale journal at its original origin. The previous edition retains its own save. Storage failures prompt an export or recovery. The practical limits of testing and the balance model are in DESIGN.md and the in-game Field notes.
