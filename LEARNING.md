# Rebuilding SkateTree

SkateTree helps a skater choose a goal, find a playable step and record the result in one tap. The central idea is a directed acyclic graph. Each edge adds exactly one movement. The screen groups variants together, but the game checks individual moves.

## Reading order and responsibilities

| Read | Responsibility | Question to answer |
| --- | --- | --- |
| [game.js](game.js) | Catalog, graph, streaks, suggestions, search and save validation | Why does a BS shove-it open different moves from an FS shove-it? |
| [tests/game.test.js](tests/game.test.js) | Executable examples of the rules | What stays true for all four stances? |
| [routes.js](routes.js) | Checklist, next step, suggested goal and resume policy | Which missing step can I try now? |
| [rewards.js](rewards.js) | XP, thresholds and badges | Can undo ever duplicate a reward? |
| [lines.js](lines.js) | Random draws and one-round transitions | How can mastered moves remain playable? |
| [index.html](index.html) and [app.js](app.js) | Static controls, one-time DOM construction, rendering and events | What changes on a landing? |
| [style.css](style.css), [icons.svg](icons.svg) and [deck.svg](deck.svg) | Responsive layout, stance colours, inline SVG references, touch and motion | What fits when the keyboard or browser bars take up room? |
| [manifest.webmanifest](manifest.webmanifest) and [sw.js](sw.js) | Installation metadata, icons, app cache and updates | Which version does an offline visitor get? |
| [package.json](package.json), [tests](tests) and [CI](.github/workflows/test.yml) | Node scripts, browser scenarios and GitHub checks | What fails if a rule changes? |

The browser loads native JavaScript modules directly. Archivo and Barlow Condensed live in `fonts/`. The PNG and SVG icons support installation and bookmarks. No backend, bundler or framework is needed for a fixed 108-entry catalog.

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

`byId` points to the same objects as `tricks`. Relationships use object identity. Serialize IDs, never the objects with cyclic links.

## State and execution

```text
index.html → app.js → game.js builds the catalog
                    → readSave → resumeTrick → construct controls → render
tap Landed → attempt → snapshot for Undo → save → render → announce
                                              ↘ storage event in sibling tabs
sw.js → install asset batch → wait for old clients → activate → serve cached files
```

The only durable player state is one v2 record under `skatetree-progress-v2`. A typical save after two Ollies is

```json
{
  "version": 2,
  "progress": { "regular|ollie|base": 2 },
  "goal": "regular|shove_flip|bs_kick"
}
```

- A missing key follows prerequisite rules. An explicit zero means a tried or migrated trick. One and two count consecutive landings. Three is unlocked. These distinctions keep old progress playable.
- `readSave` validates the goal against `byId`. `readProgress` checks IDs, ranges and version before replacement. Raw legacy maps and v1 envelopes use 1 for Wonky and 2 for Solid. Reading v1 leaves the original key intact.
- `selected` is the move in the dock. `goal` is the pinned destination. An unpinned suggestion is transient. Reload prefers the next step of an unfinished goal, then practiced moves. Undo stores one earlier progress object in memory. An import or external change invalidates that snapshot.
- `attempt` returns the same object for an illegal action. For a legal one it copies the small progress map, then increments or resets one streak. This makes undo a reference swap. A normal streak update touches only its tree family, relevant goal controls and dock. The visible comparison list rechecks filters. An unlock can affect several families and recomputes totals and rewards.
- The app uses native buttons and one modal dialog. The live region announces the result, and reduced motion disables confetti. Strings used for HTML come from the catalog and fixed labels. Never interpolate unchecked notes, search text or imported names into HTML.

## Trace one complete goal

Start a Regular varial kickflip from an empty save. `routeTo` follows prerequisites backwards into a Set and returns those objects in catalog order. The shared Ollie appears once. A triple has eight steps in a fresh tree. Only locked steps require missing parents, so imported access stays useful.

1. Three Ollies earn 25 XP and open all six singles. The checklist shows 1/4.
2. Either matching single can come first. `nextStep` prefers the longest streak, then tried moves, then tree order. A Kickflip at 2/3 takes precedence over an untouched BS shove-it.
3. Each single adds 50 XP. At 125 XP the double is ready. A bail on it retains the earlier unlocks.
4. The double adds 75 XP. The total is 200 XP, level 2, with First pop and Double up. Undo the last landing to return to 125 XP and a 2/3 streak.

The reward model sums `25 × (level + 1)` over unlocked tricks. A trick’s level here is its component count, distinct from the player's ten XP levels. Level thresholds start at 0, 100, 300, 600, 1100, 1800, 2800, 4100 and 5800, then end at the catalog maximum of 8100. Badges derive from exact moves, stances and counts. Changing these rules recalculates rewards for existing saves.

`drawLine` removes three random choices from a copy of the mastered pool. A repeated order rotates once. `lineAttempt` updates that round only. This makes replay possible after 108 unlocks without inventing extra lifetime progress.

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

## Rebuild and extend

Work in a separate scratch directory. Each row gives a testable milestone.

| Stage | Build | Acceptance check |
| --- | --- | --- |
| 1 | Expand masks and generate exact edges | 108 unique IDs, 27 per stance and one parent per component |
| 2 | Record attempts and import legacy saves | Land, land, bail gives zero. A v1 Solid gives three |
| 3 | Add the practice bar, tree, then list | Both views show the same streak. Changing stance preserves it |
| 4 | Add goals, reward derivation and lines | Every fresh route terminates. The example gives 200 XP. Line attempts leave the save unchanged |
| 5 | Add export, offline setup and recovery | The browser test passes after a clean start and offline reload |

Try these independent changes on a branch.

- **Search alias.** Extend `searchKey` to recognize “k flip” as Kickflip. Test a positive result for Kickflip and a negative result for Heelflip without changing any ID.
- **Badge.** Add a badge for both flip singles in one stance. One Regular and one Switch must fail. A matching pair must pass. Undo must remove it. Update badge-count tests.
- **Change the streak length.** Audit `GOAL`, the progress dots, messages, schema and tests together. Preserve previous unlocks with a versioned migration. Verify every previous 3 remains unlocked while every 2 remains in progress.

## Boundaries

There is no attempt history, physical verification or cloud reconciliation. Multiple tabs receive storage events, but simultaneous writes can still overwrite each other. A browser may evict local data. Export backups. A route encodes component dependencies, and a shuffled line makes no guarantee about a real transition or a skater's readiness. See [verification notes](VERIFICATION.md) for what was measured.
