# SkateTree

[Play SkateTree](https://generalgroovy.github.io/SkateMindMapp/) · [Learn how it works](LEARNING.md) · [Verification notes](VERIFICATION.md)

Pick a flatground trick, see which moves lead to it and track your landings. The four branches cover 108 variations across Regular, Fakie, Switch and Nollie. SkateTree runs in your browser, works offline after setup and needs no account.

## Your first goal

1. Tap **Start goal** for a Regular varial kickflip. The pencil opens other goals by stance and name. You can also explore a locked trick before committing.
2. Start with Ollie. Tap **Landed** after each clean make. Three in a row unlock the trick. **Bail** resets only its current streak. The undo arrow reverses the last practice attempt, including any rewards.
3. Follow the highlighted route through BS shove-it and Kickflip to Varial kickflip. Either single can come first. Tap the flag to see the checklist, change goals or clear the pin. The goal survives a reload.
4. You can practice any ready move along the way. **Next trick** returns to the route. **Trick list** lets you search and compare the same movement in all stances.

Grey circles are locked. Colour means a family is open. A check marks a completed family. FS and BS mean frontside and backside. A double needs its two exact singles in the same stance. A triple needs all three matching doubles. The tree is a game rule for exploring combinations, and skaters can learn in other orders.

## XP, badges and lines

| Unlock | XP |
| --- | ---: |
| Foundation | 25 |
| Single | 50 |
| Double | 75 |
| Triple | 100 |

Tap your **level** to see how close you are to the next one and track eight badges. Each unlock counts once, including earlier progress. A full tree earns 8,100 XP and level 10. There is no daily deadline.

Once you have three unlocks, try **Menu → Line challenge**. Land the three displayed tricks in order. A bail restarts that line. Undo corrects one tap. Shuffle draws another sequence. Choose a single stance when it has at least three unlocked tricks. Closing the dialog ends the round. Practice streaks and XP stay intact.

## Offline use and backups

- Open the [live site](https://generalgroovy.github.io/SkateMindMapp/) online once and let it finish loading before heading out. An installed shortcut and browser can share progress within one site and browser profile.
- For an update, visit online, close all SkateTree tabs and installed windows, then reopen. The previous version can stay active while a tab is open.
- Progress lives on this device. **Menu → Export progress** saves a JSON file with your goal and streaks. Back up before clearing browser data or switching devices. **Import progress** validates the file and asks before replacing current progress. Keep backups private.
- Version 1 backups still work. Solid becomes unlocked and Wonky stays playable with a fresh streak. Version 2 saves with or without a goal are supported. The original v1 local save stays untouched.
- If the app warns that saving failed, export your current session before closing. A damaged local save is protected from routine writes. Confirmed import or reset can replace it.

## Develop locally

From the repository root, run `python -m http.server 8000 --bind 127.0.0.1` and open [localhost:8000](http://127.0.0.1:8000/). The app has no build step or runtime package dependencies.

Run `npm test` with Node.js 20+ for the model and service-worker checks. For the optional browser workflow, install Chrome and run the following with Node.js 24.

```sh
npm install --no-save --ignore-scripts --no-package-lock playwright-core@1.62.1
npm run test:browser
```

The browser test starts its own loopback server and uses a fresh profile. Set `CHROME` to an executable path if needed. [LEARNING.md](LEARNING.md) covers debugging, release checks and exercises.

Barlow Condensed and Archivo are bundled under the [Barlow](fonts/OFL-Barlow.txt) and [Archivo](fonts/OFL-Archivo.txt) SIL Open Font Licenses.
