# SkateTree

[Play SkateTree](https://generalgroovy.github.io/SkateMindMapp/) to track 108 flatground tricks across Regular, Fakie, Switch and Nollie. Each stance has its own branch and 27 variations.

## How to play

1. Pick a board at the top of a branch. Tap **Landed** after each clean make. Three in a row unlocks the trick. **Bail** resets that trick's streak. The undo arrow takes back the most recent attempt.
2. Follow a suggested move or tap a circle to see its variations. For example, unlock a BS shove-it and a kickflip in the same stance to open a varial kickflip. A triple needs all three matching two-move combinations.
3. Tap a locked variation to see which tricks you still need. **Trick list** lets you search and compare the same move across all four stances.

Grey circles are locked. A coloured circle leads to available moves. A check means every variation in that family is unlocked. FS means frontside and BS means backside.

## On your phone

Open the game online once to cache it for offline use. The home-screen shortcut and browser can share progress when they use the same site and browser profile. Progress stays on your device. Use **Menu → Export progress** to keep a JSON backup and **Import progress** to move it to another browser.

Existing saves and version 1 backups still work. Solid tricks stay unlocked. Wonky tricks stay available with a fresh streak because the previous version did not record consecutive landings. The original local save remains untouched.

## Run and test

Serve the repository directory with `python -m http.server 8000 --bind 127.0.0.1` and open [localhost:8000](http://localhost:8000/). The app runs without a build step or a backend.

Run `npm test` with Node.js 20 or newer. The tests use the built-in Node test runner and need no package install.

- [game.js](game.js) generates the original stance, family and component IDs. Each prerequisite removes one component and keeps all other directions. The module handles streaks, suggestions, save validation and migration.
- [app.js](app.js) renders the same progress in the tree, comparison list and practice controls. [style.css](style.css) fits the branches into four columns or a two-by-two phone layout.
- [sw.js](sw.js) keeps local copies of the game files for offline play and checks the published site for updates on reload.

Barlow Condensed and Archivo are bundled under the [Barlow](fonts/OFL-Barlow.txt) and [Archivo](fonts/OFL-Archivo.txt) SIL Open Font Licenses.
