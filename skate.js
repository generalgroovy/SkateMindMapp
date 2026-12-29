import { allTricks, groups, matchesSearch } from './game.js';

const word = 'SKATE';
const freestyle = 'Freestyle';

export function newMatch(names) {
  if (!Array.isArray(names) || names.length < 2 || names.length > 5) {
    throw new RangeError('Choose two to five skaters');
  }
  const roster = names.map((value, i) => value.trim() || `Player ${i + 1}`);
  const reserved = new Set(roster);
  const labels = roster.map((name, i) => {
    if (roster.indexOf(name) === roster.lastIndexOf(name)) return name;
    let number = i + 1;
    while (reserved.has(`${name} #${number}`)) number++;
    const label = `${name} #${number}`;
    reserved.add(label);
    return label;
  });
  return {
    names: labels,
    letters: names.map(() => 0), setter: 0, turn: 0, trick: freestyle,
    retry: false, winner: null, previous: null,
  };
}

// A full lap returns to the setter. Only a missed set passes the lead.
// Snapshots share the roster and unchanged scores, even across a final retry.
export function skateAttempt(match, landed) {
  const { turn, setter, letters } = match;
  if (match.winner !== null) return match;

  const next = { ...match, previous: match, retry: false };
  if (turn !== setter && !landed) {
    if (letters[turn] === word.length - 1 && !match.retry) {
      next.retry = true;
      return next;
    }
    next.letters = [...letters];
    next.letters[turn]++;
  }

  // The setter always survives their own round, so this loop terminates.
  do {
    next.turn = (next.turn + 1) % letters.length;
  } while (next.letters[next.turn] === word.length);
  if (turn === setter && !landed) next.setter = next.turn;
  if (next.letters.filter(n => n < word.length).length === 1) next.winner = setter;
  else if (next.turn === next.setter) next.trick = freestyle;
  return next;
}

export const undoTurn = match => match.previous ?? match;

// Keep the game only in this page. Closing the sheet pauses the match.
// User-entered names and freestyle calls always go through textContent.
let match = null;

const rules = `
  <details>
    <summary>House rules</summary>
    <p>Player 1 sets first. Call any trick or pick one from the list. A missed set passes the lead without a letter.</p>
    <p>Land the set and everyone else must match it in order. The setter keeps the lead. A missed match adds a letter, with two tries on the final E.</p>
    <p>Spell SKATE and you’re out. The last skater wins. Your group decides what counts and whether to repeat tricks.</p>
  </details>`;

export function showSkate({ showSheet, icon }) {
  const $ = id => document.getElementById(id);
  const open = html => showSheet('S.K.A.T.E.', `<div id="skate">${html}</div>`);

  function setup() {
    open(`
      <form id="skateSetup" autocomplete="off">
        <label class="skate-count">Pass &amp; play
          <select id="skateCount" aria-label="Player count">
            ${[2, 3, 4, 5].map(n => `<option value="${n}">${n} players</option>`).join('')}
          </select>
        </label>
        <small>Names are optional. Player 1 sets first.</small>
        <div id="skateRoster">
          ${[1, 2, 3, 4, 5].map(n => `
            <label><b>${n}</b>
              <input id="skateName${n}" aria-label="Player ${n} name" placeholder="Player ${n}" maxlength="18">
            </label>`).join('')}
        </div>
        <button id="skateStart" class="skate-primary">Start game ${icon('arrow')}</button>
      </form>
      <small>Close to pause. Reloading clears names and scores. Solo progress stays separate.</small>
      ${rules}`);
    const count = $('skateCount');
    function updateRoster() {
      [...$('skateRoster').children].forEach((label, i) => { label.hidden = i >= Number(count.value); });
    }
    count.onchange = updateRoster;
    updateRoster();
    $('skateSetup').onsubmit = event => {
      event.preventDefault();
      match = newMatch(Array.from({ length: Number(count.value) }, (_, i) => $('skateName' + (i + 1)).value));
      play();
    };
  }

  function choose() {
    open(`
      <div class="goal-search">
        <label class="search">${icon('search')}<input type="search" id="skateSearch" aria-label="Find or name a trick" placeholder="Find or name" maxlength="48" autocomplete="off"></label>
        <select id="skateGroup" aria-label="Stance or terrain">
          <option value="">All tricks</option>
          ${Object.entries(groups).map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}
        </select>
      </div>
      <div class="skate-tools">
        <button id="skateBack">Back</button>
        <button id="skateFree"></button>
      </div>
      <div id="skateChoices"></div>`);
    const search = $('skateSearch');
    const group = $('skateGroup');
    const pick = label => {
      match = { ...match, trick: label };
      play();
    };
    function filter() {
      const query = search.value.trim();
      $('skateFree').textContent = query ? `Call “${query}”` : freestyle;
      const choices = allTricks.filter(t => (!group.value || t.stance === group.value) && matchesSearch(t, query));
      const list = $('skateChoices');
      list.replaceChildren();
      for (const trick of choices) {
        const button = document.createElement('button');
        const label = groups[trick.stance];
        button.dataset.id = trick.id;
        button.textContent = trick.name;
        const tag = document.createElement('small');
        tag.textContent = label;
        button.append(tag);
        button.onclick = () => pick(`${label} · ${trick.name}`);
        list.append(button);
      }
      if (!choices.length) list.textContent = 'No matches. Call your own trick or change the search.';
    }
    $('skateFree').onclick = () => pick(search.value.trim() || freestyle);
    $('skateBack').onclick = play;
    search.oninput = group.onchange = filter;
    filter();
    search.focus({ preventScroll: true });
  }

  function play() {
    open(`
      <div class="skate-board" role="status" aria-atomic="true">
        <small id="skateHint"></small>
        <h3 id="skateTurn"></h3>
        <h3 id="skateWinner"></h3>
        <div id="skateTrick"></div>
        <button id="skateChoose">${icon('edit')} Pick trick</button>
      </div>
      <div id="skateActions">
        <button id="skateUndo" aria-label="Undo last turn" title="Undo last turn">${icon('undo')}</button>
        <button id="skateBail">${icon('x')} Bail</button>
        <button id="skateLand">${icon('check')} Landed</button>
        <button id="skateRematch" class="skate-primary">Rematch ${icon('arrow')}</button>
      </div>
      <ol id="skateScores" aria-label="Scoreboard"></ol>
      ${rules}
      <button id="skateReset">${icon('reset')} New game</button>`);
    function refresh() {
      const { names, letters, turn, setter, retry, trick, winner } = match;
      const won = winner !== null;
      const setting = turn === setter;
      $('skateWinner').hidden = $('skateRematch').hidden = !won;
      $('skateBail').hidden = $('skateLand').hidden = $('skateTurn').hidden = won;
      $('skateChoose').hidden = won || !setting;
      $('skateUndo').disabled = !match.previous;
      $('skateHint').textContent = won ? 'Last skater standing' : setting ? 'Set a trick' :
        retry ? 'Final try to avoid E' : letters[turn] === 4 ? 'Two tries to avoid E' : `Match to avoid ${word[letters[turn]]}`;
      $('skateTurn').textContent = `${names[turn]} ${setting ? 'sets' : 'matches'}`;
      $('skateWinner').textContent = won ? `${names[winner]} wins!` : '';
      $('skateTrick').textContent = trick;
      $('skateScores').replaceChildren();
      names.forEach((name, i) => {
        const score = letters[i];
        const player = document.createElement('li');
        player.classList.toggle('skate-current', i === turn);
        const role = i === winner ? 'Winner' : score === word.length ? 'Out' : i === setter ? 'Setter' : '';
        player.innerHTML = `<div><b></b><small>${role}</small></div>
          <span aria-hidden="true">${[...word].map((c, j) => `<i class="${j < score ? 'marked' : ''}">${c}</i>`).join('')}</span>
          <span class="sr-only">${score} of 5 letters</span>`;
        player.querySelector('b').textContent = name;
        $('skateScores').append(player);
      });
    }
    function record(landed) {
      match = skateAttempt(match, landed);
      refresh();
      if (match.winner !== null) $('skateRematch').focus({ preventScroll: true });
    }
    $('skateLand').onclick = () => record(true);
    $('skateBail').onclick = () => record(false);
    $('skateChoose').onclick = choose;
    $('skateUndo').onclick = () => {
      match = undoTurn(match);
      refresh();
      if (!match.previous) $('skateLand').focus({ preventScroll: true });
    };
    $('skateRematch').onclick = () => {
      match = newMatch(match.names);
      play();
    };
    $('skateReset').onclick = () => {
      if (!confirm('Clear this game’s scores and names to set up a new game?')) return;
      match = null;
      setup();
    };
    refresh();
  }

  if (match) play();
  else setup();
}
