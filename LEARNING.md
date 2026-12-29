# Rebuilding SkateTree

SkateTree helps a skater choose a goal, find a playable step and record the result in one tap. The central idea is a directed acyclic graph. A flatground edge adds exactly one movement. Park edges express explicit practice prerequisites. Both views use the same rules for attempts and goals.

## Reading order and responsibilities

| Read | Responsibility | Question to answer |
| --- | --- | --- |
| [game.js](game.js) | Catalog, graph, streaks, suggestions, search and save validation | Why does a BS shove-it open different moves from an FS shove-it? |
| [park.js](park.js) | Three hand-authored tracks | How do moves share the graph API without creating four artificial variants? |
| [tests/game.test.js](tests/game.test.js) | Executable examples of the rules | What stays true for all four stances? |
| [routes.js](routes.js) | Checklist, next step, suggested goal and resume policy | Which missing step can I try now? |
| [rewards.js](rewards.js) | XP, thresholds and badges | Can undo ever duplicate a reward? |
| [decks.js](decks.js) | Eligibility from badges, SVG styles | What happens if an unlock is undone? |
| [sessions.js](sessions.js), [journal.js](journal.js) | Immutable session summaries, ranking and history UI | Which attempts count toward a suggestion? |
| [profile.js](profile.js) | Read old formats, validate and serialize the profile | How can a new save leave earlier versions intact? |
| [lines.js](lines.js) | Random draws and one-round transitions | How can mastered moves remain playable? |
| [skate.js](skate.js), [skate.css](skate.css) | Local turn order, letters and the multiplayer dialog | Who sets next after the last match? |
| [index.html](index.html) and [app.js](app.js) | Static controls, one-time DOM construction, rendering and events | What changes on a landing? |
| [style.css](style.css), [practice.css](practice.css), [icons.svg](icons.svg) and [deck.svg](deck.svg) | Responsive layout, stance colours, SVG references, touch and motion | What fits when the keyboard or browser bars take up room? |
| [manifest.webmanifest](manifest.webmanifest) and [sw.js](sw.js) | Installation metadata, icons, app cache and updates | Which version does an offline visitor get? |
| [package.json](package.json), [tests](tests) and [CI](.github/workflows/test.yml) | Node scripts, browser scenarios and GitHub checks | What fails if a rule changes? |
| [android](android/README.md) | Java WebView host, document transfers and Python SDK build | How does an offline upgrade read the same phone storage? |

The browser loads native JavaScript modules directly. Archivo and Barlow Condensed live in `fonts/`. The PNG and SVG icons support installation and bookmarks. All 132 tricks work without a backend, bundler or framework.

## From a bitmask to a playable trick

Each stance starts with one foundation. A family mask uses bit 0 for shove, bit 1 for body varial and bit 2 for flip. An absent component has one possibility and a present component has two. Across all masks that gives 3 × 3 × 3 = 27 variations per stance.

Mask 5 is binary 101, so the four variations combine BS or FS with kick or heel. `regular|shove_flip|bs_kick` identifies Varial kickflip. Component order, family IDs and stance keys are a persistence contract. A display name can change without rewriting that ID.

```text
                  Ollie
                 /     \
         BS shove-it   Kickflip
                 \     /
             Varial kickflip
```

During module evaluation, `makeVariants` expands each enabled component. The catalog is built in increasing component count. For each new trick, scan earlier tricks in this stance for one fewer component and matching directions. Add the edges in both directions as `requires` and `next`. This small quadratic setup is easy to inspect. A large editable catalog would benefit from indexing component subsets by key.

`tricks` keeps the original 108 objects for the tree and comparison table. `parkTricks` holds 24 moves. Each park row names earlier parents in the same track. Its level is one more than the maximum parent level, with roots at zero. For example, `park|transition|roll` needs Kickturn and Rock to fakie, which share Pump to fakie. `allTricks` concatenates both catalogs. `byId` indexes those same objects. Serialize IDs, never the objects with cyclic links.

## State and execution

```text
index.html → app.js → game.js and park.js build the catalog
                    → readProfile → resumeTrick → construct controls → render
tap Landed → attempt → snapshot for Undo → recordAttempt → save → render → announce
                                                              ↘ storage event in sibling tabs
sw.js → install asset batch → wait for old clients → activate → serve cached files
```

One write to `skatetree-progress-v3` stores the entire profile. The following example shows two makes toward a goal.

```json
{
  "version": 3,
  "progress": { "regular|ollie|base": 2 },
  "goal": "regular|shove_flip|bs_kick",
  "sessions": [{
    "start": 1746000000000, "last": 1746000060000, "ended": false,
    "tricks": { "regular|ollie|base": { "attempts": 2, "lands": 2 } }
  }],
  "deck": "bolt"
}
```

- A missing key follows prerequisite rules. An explicit zero means a tried or migrated trick. One and two count consecutive landings. Three is unlocked. These distinctions keep old progress playable.
- `readProfile` looks for v3, v2, then v1. A bad newer save blocks ordinary writes. `readSave` and `readProgress` validate IDs, version and counters. Raw v1 maps and versioned v1 backups use 1 for Wonky and 2 for Solid. Convert those to 0 and 3. Preserve v2 counts and goals. Retain the old keys. Never synthesize attempts from a streak.
- `selected` is the move in the dock. `goal` is the pinned destination. Reload prefers the next step of an unfinished goal, then practiced moves. Undo retains the previous progress and session objects, the trick and its review mode. Import or an external profile change invalidates that snapshot.
- `attempt` returns the same object for an illegal action. For a legal one it copies the small progress map, then increments or resets one streak. This makes undo a reference swap. A normal streak update touches only its tree family, relevant goal controls and dock. The visible comparison list rechecks filters. An unlock can affect several families and recomputes totals and rewards.
- The app uses native buttons and one modal dialog. The live region announces the result, and reduced motion disables confetti. Strings used for HTML come from the catalog and fixed labels. Never interpolate unchecked notes, search text or imported names into HTML.

## Trace one complete goal

Start a Regular varial kickflip from an empty save. `routeTo` follows prerequisites backwards into a Set and returns those objects in catalog order. The shared Ollie appears once. A triple has eight steps in a fresh tree. Only locked steps require missing parents, so imported access stays useful.

1. Three Ollies earn 25 XP and open all six singles. The checklist shows 1/4.
2. Either matching single can come first. `nextStep` prefers the longest streak, then tried moves, then tree order. A Kickflip at 2/3 takes precedence over an untouched BS shove-it.
3. Each single adds 50 XP. At 125 XP the double is ready. A bail on it retains the earlier unlocks.
4. The double adds 75 XP. The total is 200 XP, level 2, with First pop and Double up. Undo the last landing to return to 125 XP and a 2/3 streak.

The reward model sums `25 × (level + 1)` over unlocked tricks. The trick level is its flatground component count or Park depth. Player XP levels 1–10 keep their original thresholds through 8,100. Levels 11 and 12 start at 8,800 and 9,450. Badges derive from completed moves. Decks use those badges. If undo removes the equipped deck's prerequisite, `availableDeck` falls back to Bolt. CSS properties select artwork in one SVG.

## Sessions and games

1. Bail after the example's two makes. The streak resets, but the session shows 2/3 landed. Undo restores 2/2 and the old streak. Three makes unlock the trick. **Practice again** updates only the log.
2. `recordAttempt` copies the affected counters. A new session begins after an explicit end, 30 minutes idle or a backwards clock change. Keep 30 summaries. History can show rates per trick and session, but cannot replay individual attempts.
3. `recommend` excludes locked moves, then considers live streaks, landing at most half of at least three tries across the latest three sessions, and a week away. Frequency by trick, section and family helps break ties. `showJournal` puts a pinned route step first and shows three options at most. The rules are heuristics.
4. `drawLine` removes three random choices from a copy of the mastered pool. A repeated order rotates once. `lineAttempt` updates that round only.
5. In S.K.A.T.E. the setter calls any move. After a successful set, advance around the roster, skipping eliminated players. Return to the setter after the last match. A missed set rotates the lead. A missed match adds one letter, with a retry before elimination. `skateAttempt` links to the previous immutable state for undo. Keeping the round in memory lets a player close and reopen the dialog. Reloading clears names and results.

## Run, debug and release

1. Serve the root and run the [README commands](README.md#develop-locally). Node's built-in runner covers the model and a simulated service worker. Playwright Core drives a separate Chrome profile with a temporary loopback server. Set `BASE_URL` to a test or deployed site ending in a slash to run the same workflow there.
2. For a fast edit cycle, enable **Bypass for network** under DevTools → Application → Service Workers. Turn it off when testing offline behavior. Use a disposable profile for reset, import and interruption tests.
3. Break at `record` in `app.js`. Compare the previous and next maps and check `selected.id`, `goal?.id` and `stats.xp`. In the browser console, inspect the graph directly.

```js
const { byId } = await import('./game.js')
const { routeTo } = await import('./routes.js')
routeTo(byId.get('regular|shove_flip|bs_kick'), {}).map(t => t.name)
```

4. Add any new runtime asset to `sw.js` and bump the cache version on every runtime release. A failed batch leaves the previous worker active. After an online update check, close all old windows, reopen offline and test a landing. The [worker lifecycle](https://web.dev/articles/service-worker-lifecycle/) explains why one reload can keep the earlier version.
5. Review and test locally, then push verified changes to `main`. GitHub Pages serves the root. The test workflow and Pages deployment are independent. Verify both runs, the remote commit and the live workflow.
6. [Build Android](android/README.md) with the same asset list. `MainActivity` serves an allowlist from the APK under the original HTTPS origin, so the browser worker is skipped. Export and import use the document picker. Run `node tests/android.cjs SkateTree.apk` after signing. Separately test a physical in-place upgrade with a backup.

## Rebuild and extend

Work in a separate scratch directory. Each row gives a testable milestone.

| Stage | Build | Acceptance check |
| --- | --- | --- |
| 1 | Expand masks and generate exact edges | 108 unique IDs, 27 per stance and one parent per component |
| 2 | Record attempts and import legacy saves | Land, land, bail gives zero. A v1 Solid gives three |
| 3 | Add the practice bar, tree, then list | Both views show the same streak. Changing stance preserves it |
| 4 | Add goals, reward derivation and lines | Every fresh route terminates. The example gives 200 XP. Line attempts leave the save unchanged |
| 5 | Add export, offline setup and recovery | The browser test passes after a clean start and offline reload |
| 6 | Add sessions, suggestions and decks | Undo restores counts and eligibility. Replaying a mastered trick leaves XP unchanged |
| 7 | Append the three Park tracks | All 24 routes complete independently. The 108 original IDs and rewards are unchanged |
| 8 | Implement a match, then the Android host | A final retry is reversible. Match actions leave storage intact. The SDK check passes without keys |

Try these independent changes on a branch.

- **Search alias.** Extend `searchKey` to recognize “k flip” as Kickflip. Test a positive result for Kickflip and a negative result for Heelflip without changing any ID.
- **Badge.** Add a badge for both flip singles in one stance. One Regular and one Switch must fail. A matching pair must pass. Undo must remove it. Update badge-count tests.
- **Change the streak length.** Audit `GOAL`, the progress dots, messages, schema and tests together. Preserve previous unlocks with a versioned migration. Verify every previous 3 remains unlocked while every 2 remains in progress.

## Boundaries

There is no cloud reconciliation. Multiple tabs receive storage events, but simultaneous writes can still overwrite each other. A browser may evict local data. Export backups. The app relies on self-reported attempts. A route encodes game dependencies, and a shuffled line makes no guarantee about a real transition or a skater's readiness. See [verification notes](VERIFICATION.md) for what was measured.
