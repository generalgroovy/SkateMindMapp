# SkateTree

[Play SkateTree](https://generalgroovy.github.io/SkateMindMapp/) · [Learn how it works](LEARNING.md) · [Verification notes](VERIFICATION.md)

Pick a trick, follow the route and record each landing or bail in one tap. The skill tree covers 108 flatground variations across Regular, Fakie, Switch and Nollie. **Park** adds 24 moves. The [Android app](android/README.md) includes the game offline. The browser works offline after setup. Neither needs an account.

**Upgrading Android 1.3?** Export a backup from the old app first. Open the signed 2.0 APK and choose **Update**. Keep the existing installation and its storage. [See the update checks](android/README.md#update-with-progress-intact).

## Your first goal

1. Tap **Start goal** for a Regular varial kickflip. The pencil opens other goals by stance and name. You can also explore a locked trick before committing.
2. Start with Ollie. Tap **Landed** after each clean make. Three in a row unlock the trick. **Bail** resets only its current streak. The undo arrow reverses the last practice attempt, including any rewards.
3. Follow the highlighted route through BS shove-it and Kickflip to Varial kickflip. Either single can come first. Tap the flag to see the checklist, change goals or clear the pin. The goal survives a reload.
4. You can practice any ready move along the way. **Next trick** returns to the route. **Trick list** lets you search and compare the same movement in all stances.

Grey circles are locked. Colour means a family is open. A check marks a completed family. FS and BS mean frontside and backside. A double needs its two exact singles in the same stance. A triple needs all three matching doubles. The tree is a game rule for exploring combinations, and skaters can learn in other orders.

## Practice and games

- **Park** opens three independent tracks of eight tricks each. Tap Manuals, Grinds or Transition. Tap a locked move to find its prerequisites. Changing tracks also changes the trick under the Landed and Bail buttons.
- **Menu → Sessions & suggestions** shows the current landing rate and up to three ideas. A pinned route comes first. The other suggestions use streaks, recent misses and time away. Open **History** to expand a session and practice any trick from it.
- **Practice again** on an unlocked trick records attempts while keeping its unlock and XP. Counts cover up to 30 saved sessions. The first solo attempt starts a session. Tap **End session** or let 30 minutes pass between attempts to start a new one.
- **Menu → Play S.K.A.T.E.** starts a local game for two to five people. Call a trick or pick one from the catalog. A missed set passes the lead. A missed match adds a letter, with two tries on the final E. Close to pause and reopen to resume. Reloading clears names and scores.
- **Menu → Line challenge** draws three unlocked tricks. Land them in order or start the line again after a bail. Shuffle draws another sequence. Choose a section when it has three unlocks. Closing ends the round. Both games have their own undo and leave solo practice untouched.

## XP, badges and decks

| Unlock | XP |
| --- | ---: |
| Foundation | 25 |
| Single | 50 |
| Double | 75 |
| Triple | 100 |

Tap your **level** to track ten badges. Each unlock counts once, including earlier progress. The original flatground tree still earns 8,100 XP, level 10 and eight badges. Park awards 25–100 XP per move based on route depth. Completing all 132 tricks brings the total to 9,450 XP and level 12.

Tap the board by the SkateTree name or **Menu → Choose a deck**. Bolt is available from the start. See the unlock condition under each of the five other designs. Your choice changes the artwork and stays in your backup.

## Offline use and backups

- Open the [live site](https://generalgroovy.github.io/SkateMindMapp/) online once and let it finish loading before heading out. An installed shortcut and browser can share progress within one site and browser profile.
- For an update, visit online, close all SkateTree tabs and installed windows, then reopen. The previous version can stay active while a tab is open.
- **Menu → Export** saves a JSON file with unlocks, goal, streaks, session history and deck. **Import** validates it and asks before replacing the active profile. Keep backups private. Browser and Android storage are separate. Use the export to transfer between them.
- Solid becomes unlocked and Wonky stays playable with a fresh streak. Version 2 streaks and goals carry over. Original v1 and v2 records stay untouched. Earlier saves have no recorded attempts, so landing rates begin with the first new attempt.
- If the app warns that saving failed, export your current session before closing. A damaged local save is protected from routine writes. Confirmed import or reset can replace it.

## Develop locally

From the repository root, run `python -m http.server 8000 --bind 127.0.0.1` and open [localhost:8000](http://127.0.0.1:8000/). The app has no build step or runtime package dependencies.

Run `npm test` with Node.js 20+ for the model and service-worker checks. For the optional browser workflow, install Chrome and run the following with Node.js 24.

```sh
npm install --no-save --ignore-scripts --no-package-lock playwright-core@1.62.1
npm run test:browser
```

The browser test starts its own loopback server and uses a fresh profile. Set `CHROME` to an executable path if needed. See [Android builds](android/README.md#build-from-the-repository-root) and [LEARNING.md](LEARNING.md) for debugging, release checks and exercises.

Barlow Condensed and Archivo are bundled under the [Barlow](fonts/OFL-Barlow.txt) and [Archivo](fonts/OFL-Archivo.txt) SIL Open Font Licenses.
