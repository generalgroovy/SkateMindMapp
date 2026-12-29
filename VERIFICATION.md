# SkateTree gamification checks

The comparison point is [e58d945](https://github.com/generalgroovy/SkateMindMapp/commit/e58d9456770184d0c3afd43810c88159abbbd758). The original already had 108 variations, a three-landing rule, undo, local progress and immediate suggestions. In the published app, selecting Varial kickflip and following the Ollie shortcut removed the destination from view.

## What changed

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

## Reproducible checks

Run the [test commands](README.md#develop-locally). The [workflow](.github/workflows/test.yml) runs both suites on pushes to main and pull requests.

- [Rules](tests/game.test.js) check catalog shape, exact parents, aliases, legal moves, follow-ups and progress migration.
- [Routes](tests/routes.test.js) check all 108 fresh goals, unique subsets, stable checklists, branching choices, completed-goal resume and legacy shortcuts.
- [Rewards](tests/rewards.test.js) cover prior unlocks, duplicate attempts, undo, badge boundaries, all 108 unlocks, level 10 and malformed goals.
- [Lines](tests/lines.test.js) check sampling without replacement, stance filters, fresh orders, bail, retry and completion.
- [Worker tests](tests/sw.test.js) simulate installation, failed updates, scoped cleanup, aliases and cache misses.
- [Chrome](tests/browser.cjs) uses a disposable browser profile. It exercises nine initial layouts, touch, keyboard, reduced motion, offline navigation, goal completion, line play, file export, cancelled and invalid imports, v1 conversion, cross-tab refresh, a long triple at 320 pixels, max level and corrupted-save protection.

## Additional release checks

- Measured initial and in-progress tree fit at 20 viewport sizes from 320 × 640 through 1920 × 1080, including 812 × 375 landscape. Also stressed 107/108 and 108/108 states. The smallest layouts can scroll vertically when space is limited. Long goal titles can truncate in the bar. Tap the flag for the full text.
- Ran axe-core 4.14.1 with WCAG A and AA tags through WCAG 2.2. After correcting label mismatches, the tree, comparison list, active triple, route dialog, stats, line game, final unlock and goal picker returned no violations in those samples. This is not a conformance audit or screen-reader evaluation.
- Served the prior release locally, saved a 2/3 Ollie and installed the updated worker. The old cache and waiting release coexisted. After leaving the old client and going offline, the new app retained 2/3, awarded 25 XP for the next make and retired the old cache. Simulating a quota failure separately showed a warning and allowed export of the in-memory landing.

## Design rationale and next evidence

[Dialed Skate](https://play.google.com/store/apps/details?id=com.dialedskate.app) describes goal paths. [SkateLog](https://skatelog.io/skateboard-log-app) describes stance-aware attempt history. SkateTree keeps the exact component graph central and stores a small current-state map. A [meta-analysis of progress monitoring](https://pubmed.ncbi.nlm.nih.gov/26479070/) supports making goal progress visible in general. It does not validate these XP thresholds or demonstrate improvements in skateboarding.

Before expanding the reward system, test a real phone outdoors, observe whether skaters follow a route without help, and ask experienced skaters whether the line generator suggests useful combinations. Physical-device behavior, long-term retention, difficulty balance, Safari and Firefox remain unverified.
