# SkateTree 2.0 verification

The web comparison point is [0daf8da](https://github.com/generalgroovy/SkateMindMapp/commit/0daf8da8aa885fd9dc4fac8bbb00462720328f12). The Android update target is 1.3, version code 4.

| Check | Previous web build | 2.0 |
| --- | ---: | ---: |
| Flatground variations | 108 | 108 |
| Independent Park moves | 0 | 24 |
| Session summaries retained | 0 | 30 |
| Local multiplayer | None | 2–5 players |
| Selectable board designs | 1 fixed | 6 |
| Levels / badges | 10 / 8 | 12 / 10 |
| Model and worker tests | 27 | 43 |
| Runtime bytes including worker, LF | 192,424 | 241,414 |
| Median Landed + Undo pair | 2.6 ms | 2.8 ms |
| 95th percentile | 5.6 ms | 5.5 ms |

Both timings in this table are from a fresh paired run on Chrome 159 using the procedure below. The extra modules and art cost 48,990 uncompressed bytes. The sample measures synchronous handlers and layout on this machine. It cannot establish a speed change on a phone.

## Upgrade and regression checks

- [Profile tests](tests/profile.test.js) check all 108 IDs with each of three Android states in raw and versioned form, v2 goal and streak retention, bad wrappers, v3 round trips and every Park route. A separate comparison with the original 1.3 catalog found the same 108 IDs.
- A local Chrome profile ran the previous release, pinned a varial kickflip and landed two Ollies. Both worker caches coexisted while v5 waited. After closing the old client and going offline, the third landing yielded 25 XP, retained the pin and left the v2 record byte-identical. An offline Park attempt survived reload. The v4 cache retired.
- [Session tests](tests/sessions.test.js) cover the 30-minute boundary, manual closure, backwards clocks, the 30-session cap, malformed imports and recommendation ranking. [Match tests](tests/skate.test.js) cover rotations, elimination, final retries, undo and duplicate names.
- [Chrome tests](tests/browser.cjs) use a clean profile. They cover nine initial layouts, touch, keyboard, reduced motion, offline goals, lines, imported saves, cross-tab typing, recovery, Park selection, practice after mastery, history, deck persistence, a pass-and-play win and all 132 unlocks. A separate check covered the Park controls at 24 sizes from 320 × 640 to 1920 × 1080.
- axe-core 4.14.1 returned no violations for the sampled Park, sessions, history, deck, stats, roster, scoreboard and trick picker states with WCAG A and AA tags through WCAG 2.2. These samples do not establish conformance or screen-reader usability.
- [Android builds](android/README.md) run UTF-8 transfer tests and check the package, alignment and bundled files. The locally signed 2.0 APK has code 5, the original certificate, valid APK v2 and v3 signatures, zero requested permissions and 25 matched files including font notices. [The Android-origin Chrome test](tests/android.cjs) ran against the packaged bytes. It covers legacy migration, Back, export, malformed input, confirmed restore and reload. CI builds without keys and exercises the same callbacks against source.

The Park tracks use game prerequisites informed by the [How to Skate roadmap](https://howtoskate.com.au/blog/2018/10/2/skateboard-trick-roadmap-the-best-skateboarding-tricks-for-beginners) and [transition examples](https://www.skatedeluxe.com/en/g/skateboard-trick-tips/transition/how-to-rock-to-fakie). The pass-and-play rules choose one casual variant from [School of Skate](https://www.schoolofskate.co.uk/2023/09/06/what-is-a-game-of-skate/) and [Skate Midwest](https://www.qskatepark.com/skate-midwest). Neither the routes nor the suggestion thresholds have been tested as coaching advice.

**Remaining checks** include a physical 1.3 → 2.0 update with a backup, native document picker and interrupted transfer, outdoor legibility and a real group match. No Android device or emulator was connected. Browser automation and SDK inspection cover different parts of the upgrade.

## Earlier gamification baseline

The comparison point is [e58d945](https://github.com/generalgroovy/SkateMindMapp/commit/e58d9456770184d0c3afd43810c88159abbbd758). The original already had 108 variations, a three-landing rule, undo, local progress and immediate suggestions. In the published app, selecting Varial kickflip and following the Ollie shortcut removed the destination from view.

### Changes up to 0daf8da

| Criterion | Earlier build | Gamified build |
| --- | --- | --- |
| Follow a chosen trick across practice and reload | Immediate suggestion | Saved goal, highlighted families, exact variations and checklist |
| Existing progress | Unlock counts | Same counts plus 10 levels and 8 derived badges |
| Practice after mastery | No further attempts on an unlock | Three-trick lines with separate bail and undo |
| Automated rules and worker tests | 11 | 27, plus a separate Chrome workflow |
| Complete runtime files including worker | 160,231 bytes | 192,424 bytes |
| Median synthetic Landed + Undo pair | 2.6 ms | 1.8 ms |
| 95th percentile of the same sample | 8.3 ms | 3.0 ms |

File sizes sum the uncompressed runtime files with LF text endings, including fonts, install icons and the service worker. They exclude docs, tests and tooling. Timing used headless Chrome 159 on Windows at 1366 × 768. Four alternating batches per build each discarded five warm-up pairs then measured 50 pairs on a fresh Regular Ollie. Each sample synchronously clicked Landed, clicked Undo and read layout. Workers were disabled. These are local observations of handler and layout work. They exclude painting, network, real fingers and device latency.

### Earlier reproducible checks

Run the [test commands](README.md#develop-locally). The [workflow](.github/workflows/test.yml) runs both suites on pushes to main and pull requests.

- [Rules](tests/game.test.js) check catalog shape, exact parents, aliases, legal moves, follow-ups and progress migration.
- [Routes](tests/routes.test.js) check all 108 fresh goals, unique subsets, stable checklists, branching choices, completed-goal resume and legacy shortcuts.
- [Rewards](tests/rewards.test.js) cover prior unlocks, duplicate attempts, undo, badge boundaries, all 108 unlocks, level 10 and malformed goals.
- [Lines](tests/lines.test.js) check sampling without replacement, stance filters, fresh orders, bail, retry and completion.
- [Worker tests](tests/sw.test.js) simulate installation, failed updates, scoped cleanup, aliases and cache misses.
- [Chrome](tests/browser.cjs) uses a disposable browser profile. It exercises nine initial layouts, touch, keyboard, reduced motion, offline navigation, goal completion, line play, file export, cancelled and invalid imports, v1 conversion, cross-tab refresh, a long triple at 320 pixels, max level and corrupted-save protection.

### Earlier release checks

- Measured initial and in-progress tree fit at 20 viewport sizes from 320 × 640 through 1920 × 1080, including 812 × 375 landscape. Also stressed 107/108 and 108/108 states. The smallest layouts can scroll vertically when space is limited. Long goal titles can truncate in the bar. Tap the flag for the full text.
- Ran axe-core 4.14.1 with WCAG A and AA tags through WCAG 2.2. After correcting label mismatches, the tree, comparison list, active triple, route dialog, stats, line game, final unlock and goal picker returned no violations in those samples. This is not a conformance audit or screen-reader evaluation.
- Served the prior release locally, saved a 2/3 Ollie and installed the updated worker. The old cache and waiting release coexisted. After leaving the old client and going offline, the new app retained 2/3, awarded 25 XP for the next make and retired the old cache. Simulating a quota failure separately showed a warning and allowed export of the in-memory landing.

### Original design rationale

[Dialed Skate](https://play.google.com/store/apps/details?id=com.dialedskate.app) describes goal paths. [SkateLog](https://skatelog.io/skateboard-log-app) describes stance-aware attempt history. SkateTree keeps the exact component graph central and stores a small current-state map. A [meta-analysis of progress monitoring](https://pubmed.ncbi.nlm.nih.gov/26479070/) supports making goal progress visible in general. It does not validate these XP thresholds or demonstrate improvements in skateboarding.

Long-term retention, difficulty balance, Safari and Firefox remain unverified.
