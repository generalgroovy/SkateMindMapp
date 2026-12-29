import {
  stances, families, tricks, GOAL, mastered, missing, matchesSearch, status, attempt,
  practiceOrder, practiceSteps, followUps, groups, allTricks,
} from './game.js';
import { parkNames, parkTricks } from './park.js';
import { readProfile, encodeProfile, decodeProfile, emptyProfile, PROFILE_KEY, sourceKeys } from './profile.js';
import { deckOptions, availableDeck, paintDeck } from './decks.js';
import { recordAttempt, endSession, statsFor } from './sessions.js';
import { showJournal } from './journal.js';
import { showSkate } from './skate.js';
import { routeTo, nextStep, suggestGoal, resumeTrick } from './routes.js';
import { rewards, xpFor } from './rewards.js';
import { lineLength, poolFor, drawLine, lineAttempt } from './lines.js';

const $ = id => document.getElementById(id);
const icon = id => `<svg class="icon" aria-hidden="true"><use href="icons.svg#${id}"/></svg>`;
const levels = ['Foundation', 'Single move', 'Double combo', 'Triple combo'];
const nativeApp = location.origin === 'https://appassets.androidplatform.net';
const groupOptions = Object.entries(groups).map(([stance, name]) =>
  `<option value="${stance}">${name}</option>`).join('');
const labels = { locked: 'Locked', ready: 'Ready', unlocked: 'Unlocked' };
const branches = Object.keys(stances).map(stance => ({
  stance, tricks: tricks.filter(t => t.stance === stance),
}));

function notice(message = '') {
  $('notice').textContent = message;
  $('notice').hidden = !message;
}

// A damaged or newer local save must survive an accidental tap. In that case
// keep the current run in memory until a confirmed import or reset.
let protectedSave = false;
let unsaved = false;
function load() {
  try {
    const data = readProfile(localStorage);
    protectedSave = false;
    notice();
    return data;
  } catch {
    protectedSave = true;
    notice('Unreadable save preserved. Export this session before closing or import a backup.');
    return null;
  }
}

let { progress, goal, sessions, deck } = load() ?? emptyProfile();
let selected = resumeTrick(goal, progress);
let lastAttempt = null;
let stats = rewards(progress);
let reviewing = false;
let parkSection = selected.terrain ? selected.stance : 'manuals';
const lastSelection = new Map();
const snapshot = () => encodeProfile({ progress, goal, sessions, deck });

function save(replace = false) {
  unsaved = true;
  if (protectedSave && !replace) return;
  try {
    localStorage.setItem(PROFILE_KEY, snapshot());
    protectedSave = unsaved = false;
    notice();
  } catch {
    notice('Storage unavailable. Export progress from the menu to keep it.');
  }
}

function fullName(trick) {
  return `${groups[trick.stance]} · ${trick.name}`;
}

function summary(trick) {
  const count = progress[trick.id];
  return count > 0 && count < GOAL ? `${count}/${GOAL} in a row` : labels[status(trick, progress)];
}

function select(trick, prefix = '', review = false) {
  const fromOption = $('options').contains(document.activeElement);
  $('sheet').close();
  selected = trick;
  reviewing = review && mastered(trick, progress);
  revealSelection();
  render();
  revealParkRow();
  if (fromOption && status(trick, progress) === 'ready') $('land').focus({ preventScroll: true });
  $('announcement').textContent = `${prefix}${fullName(trick)}, ${summary(trick)}`;
}

// Build the tree once, retaining focus and touch targets as progress changes.
const nodes = [];
const edges = [];
const columns = [1, 0, 1, 2, 0, 1, 2, 1];

function wire(svg, from, to) {
  const x = 100 + 200 * columns[families.indexOf(from.family)];
  const y = 100 + 200 * from.tricks[0].level;
  const end = 100 + 200 * columns[families.indexOf(to.family)];
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', `M${x},${y} C${x},${y + 146} ${end},${y + 76} ${end},${y + 200}`);
  svg.append(path);
  edges.push({ from, to, path });
}

for (const branch of branches) {
  const { stance } = branch;
  const section = document.createElement('section');
  section.className = 'branch';
  section.dataset.stance = stance;
  section.innerHTML = `
    <h2><span class="swipe">${stances[stance]}</span><output></output></h2>
    <div class="nodes">
      <svg class="wires" viewBox="0 0 600 800" preserveAspectRatio="none" aria-hidden="true"></svg>
    </div>`;
  $('tree').append(section);
  branch.counter = section.querySelector('output');

  for (const family of families) {
    const group = branch.tricks.filter(t => t.family === family);
    const button = document.createElement('button');
    const label = family.mask ? family.label : group[0].name;
    button.dataset.family = family.id;
    button.dataset.level = group[0].level;
    button.innerHTML = `
      <span class="disc">${icon(family.id)}<span class="badge"></span></span>
      <span class="caption">${label}</span>`;
    button.onclick = () => group.length === 1
      ? select(group[0]) : showOptions(`${stances[stance]} · ${label}`, group);
    section.querySelector('.nodes').append(button);

    const node = { family, tricks: group, button, label, badge: '' };
    for (const parent of nodes) {
      if (group[0].requires.some(t => parent.tricks.includes(t))) {
        wire(section.querySelector('.wires'), parent, node);
      }
    }
    nodes.push(node);
  }

  const th = document.createElement('th');
  th.scope = 'col';
  th.dataset.stance = stance;
  th.innerHTML = `<span class="swipe">${stances[stance]}</span><small></small>`;
  $('columns').append(th);
  branch.listCounter = th.querySelector('small');
}

function renderTree(streakOnly = false) {
  const route = goal ? routeTo(goal, progress) : [];
  for (const node of nodes) {
    const { tricks: group, button, label } = node;
    if (streakOnly && !group.includes(selected)) continue;
    const done = group.filter(t => mastered(t, progress)).length;
    const ready = practiceOrder(group, progress);
    const active = group.includes(selected);
    const related = group.some(t => selected.requires.includes(t) || selected.next.includes(t));
    const step = route.find(t => group.includes(t));
    const state = done === group.length ? 'unlocked' : ready.length || done ? 'ready' : 'locked';
    const current = active ? selected : ready[0];
    const streak = progress[current?.id];
    button.className = `node ${state}${related ? ' related' : ''}`;
    button.classList.toggle('on-route', !!step);
    button.classList.toggle('finish', !!step && step === goal);
    button.setAttribute('aria-pressed', active);
    const detail = `${done}/${group.length} unlocked, ${ready.length} ready`;
    button.title = `${stances[group[0].stance]} · ${label} · ${group.length === 1 ? summary(group[0]) : detail}`;
    if (step) button.title += ` · ${step === goal ? 'Goal' : 'On route'} · ${step.name}`;
    let badge = '';
    if (state === 'unlocked') badge = icon('check');
    else if (state === 'locked') badge = icon('lock');
    else if (streak && streak < GOAL) badge = `${streak}/3`;
    else if (done) badge = `${done}/${group.length}`;
    const fraction = state === 'ready' && !!badge;
    button.setAttribute('aria-label', fraction ? `${badge} ${label} · ${button.title}` : button.title);
    if (node.badge !== badge) {
      node.badge = badge;
      button.querySelector('.badge').innerHTML = badge;
    }
  }
  if (streakOnly) return;
  for (const { from, to, path } of edges) {
    path.classList.toggle('on-route', route.some(t =>
      to.tricks.includes(t) && t.requires.some(p => route.includes(p) && from.tricks.includes(p))));
    const related = from.tricks.includes(selected) || to.tricks.includes(selected);
    path.classList.toggle('related', related);
    path.classList.toggle('open', to.tricks.some(t =>
      status(t, progress) !== 'locked' &&
      t.requires.some(p => from.tricks.includes(p) && mastered(p, progress))));
  }
}

// A row represents the same movement in each stance. The list keeps every
// variation one tap away, including ones hidden in a multi-trick circle.
const rows = branches[0].tricks.map((regular, index) => {
  const row = document.createElement('tr');
  const label = regular.level === 0 ? 'Ollie / Nollie' : regular.name;
  row.innerHTML = `<th scope="row">${label}</th>`;
  const cells = branches.map(branch => {
    const trick = branch.tricks[index];
    const button = document.createElement('button');
    button.onclick = () => select(trick);
    row.insertCell().append(button);
    return { trick, button };
  });
  $('rows').append(row);
  return { row, cells };
});

function renderList() {
  const query = $('search').value;
  const filter = $('filter').value;
  let visible = 0;
  for (const { row, cells } of rows) {
    const match = cells.some(({ trick }) => {
      const state = status(trick, progress);
      const practicing = state === 'ready' && Object.hasOwn(progress, trick.id);
      return (!query || matchesSearch(trick, query)) && (filter === 'all' || filter === state ||
        (filter === 'practicing' && practicing));
    });
    row.hidden = !match;
    if (!match) continue;
    visible++;
    for (const { trick, button } of cells) {
      const state = status(trick, progress);
      const previousState = button.className;
      button.className = state;
      button.classList.toggle('finish', trick === goal);
      button.dataset.stance = trick.stance;
      button.setAttribute('aria-pressed', trick === selected);
      const detail = state === 'ready' && !progress[trick.id] ? '0/3 · Ready' : summary(trick);
      button.title = `${fullName(trick)} · ${detail}${trick === goal ? ' · Goal' : ''}`;
      button.setAttribute('aria-label', button.title);
      if (state === 'ready') button.textContent = `${progress[trick.id] || 0}/3`;
      else if (previousState !== state) button.innerHTML = icon(state === 'locked' ? 'lock' : 'check');
    }
  }
  $('empty').hidden = visible > 0;
}

// Park tracks have independent starts. Flatground remains a four-column
// comparison, with no bogus stance variants for the park movements.
const parkTabs = Object.entries(parkNames).map(([id, name]) => {
  const tab = document.createElement('button');
  tab.dataset.stance = id;
  tab.innerHTML = `${icon(id)}<span>${name}</span><small></small>`;
  tab.onclick = () => openTrack(id);
  $('parkTabs').append(tab);
  return { tab, id, moves: parkTricks.filter(t => t.stance === id) };
});

const parkRows = parkTricks.map(trick => {
  const row = document.createElement('button');
  row.dataset.stance = trick.stance;
  row.dataset.id = trick.id;
  row.onclick = () => select(trick);
  $('parkMoves').append(row);
  return { trick, row };
});

function renderPark() {
  const route = goal ? routeTo(goal, progress) : [];
  for (const { tab, id, moves } of parkTabs) {
    tab.setAttribute('aria-pressed', id === parkSection);
    tab.querySelector('small').textContent = moves.filter(t => mastered(t, progress)).length + '/' + moves.length;
  }
  for (const { trick, row } of parkRows) {
    row.hidden = trick.stance !== parkSection;
    if (row.hidden) continue;
    const state = status(trick, progress);
    const tag = trick === goal ? 'Goal' : route.includes(trick) ? 'On route' : '';
    const info = state === 'locked' ? requirements(trick) : xpFor(trick) + ' XP';
    row.className = state;
    row.setAttribute('aria-pressed', trick === selected);
    row.innerHTML = `<i>${icon(state === 'locked' ? 'lock' : state === 'ready' ? trick.stance : 'check')}</i>
      <span>${trick.name}<small>${[tag, info].filter(Boolean).join(' · ')}</small></span><b>${summary(trick)}</b>`;
  }
}

function view(name) {
  for (const id of ['tree', 'list', 'park']) {
    $(id + 'View').setAttribute('aria-pressed', id === name);
    $(id).hidden = id !== name;
  }
}

function revealSelection() {
  lastSelection.set(selected.terrain ? selected.stance : 'flat', selected);
  if (selected.terrain) {
    parkSection = selected.stance;
    view('park');
  } else if (!$('park').hidden) view('tree');
}

function revealParkRow() {
  if (selected.terrain) {
    $('parkMoves').querySelector('[aria-pressed=true]:not([hidden])')?.scrollIntoView({ block: 'nearest' });
  }
}

// Keep the dock on a visible trick. Returning to a track restores the
// previous selection without editing a goal, streak or practice session.
function openTrack(id) {
  if (selected.stance === id) return;
  const { moves } = parkTabs.find(tab => tab.id === id);
  $('parkMoves').scrollTop = 0;
  select(lastSelection.get(id) ?? practiceOrder(moves, progress)[0] ?? moves[0]);
}

for (const name of ['tree', 'list', 'park']) {
  $(name + 'View').onclick = () => {
    if (name === 'park') return openTrack(parkSection);
    view(name);
    if (selected.terrain) return select(lastSelection.get('flat') ?? practiceOrder(tricks, progress)[0] ?? tricks[0]);
    render();
  };
}
$('search').oninput = renderList;
$('filter').onchange = renderList;

function startGoal(target) {
  goal = target;
  save();
  select(resumeTrick(goal, progress), `Goal set. ${fullName(goal)}. Practice `);
}

let displayedGoal;
function renderGoal(streakOnly) {
  const target = goal ?? suggestGoal(selected, progress);
  const next = target && nextStep(target, progress);
  if (streakOnly && target === displayedGoal?.target && next === displayedGoal?.next) return;
  displayedGoal = { target, next };
  $('mission').hidden = !target;
  $('pin').hidden = true;
  if (!target) return;

  const route = routeTo(target, progress);
  const done = route.filter(t => mastered(t, progress)).length;
  const title = !goal ? 'Suggested goal' : next ? 'Goal' : 'Goal complete';
  $('mission').dataset.stance = target.stance;
  $('goalLabel').textContent = `${title} · ${groups[target.stance]}${goal ? ' · ' + done + '/' + route.length : ''}`;
  $('goalName').textContent = target.name;
  $('goalInfo').title = `View route to ${fullName(target)} · ${done}/${route.length} unlocked`;
  $('goalInfo').onclick = () => showRoute(target);
  $('trail').classList.toggle('compact', route.length > 4);
  $('trail').innerHTML = route.map((t, i) => {
    const complete = mastered(t, progress);
    const state = complete ? 'done' : t === next ? 'current' : '';
    return `<span class="${state}" title="${t.name}"><i>${complete ? icon('check') : i + 1}</i><span>${t.name}</span></span>`;
  }).join('');

  const label = !goal ? 'Start goal' : !next ? (allDone() ? 'View badges' : 'New goal') :
    selected === next ? 'View route' : 'Next trick';
  $('goalAction').innerHTML = label + icon('arrow');
  $('goalAction').title = next ? `${label} · ${next.name}` : label;
  $('goalAction').onclick = () => {
    if (!goal) startGoal(target);
    else if (!next) allDone() ? showStats() : chooseGoal();
    else if (next === selected) showRoute(target);
    else select(next);
  };
  $('changeGoal').hidden = !next;
  $('pin').hidden = !goal || route.includes(selected) || mastered(selected, progress);
  $('pin').title = 'Switch goal to ' + fullName(selected);
}

$('pin').onclick = () => startGoal(selected);
$('changeGoal').onclick = () => chooseGoal();

function renderStats() {
  const { level, xp, floor, next, badges } = stats;
  const count = badges.filter(b => b.earned).length;
  $('rank').textContent = 'Lv ' + level;
  $('xp').textContent = xp + ' XP';
  $('stats').style.setProperty('--fill', (next ? (xp - floor) / (next - floor) * 100 : 100) + '%');
  $('badgeSummary').textContent = `View level and badges, ${count} of ${badges.length} earned`;
  const brand = $('brandDeck').querySelector('svg');
  brand.querySelector('use').setAttribute('href', deck === 'bolt' ? 'icons.svg#brand' : 'deck.svg#deck');
  paintDeck(brand, deck);
  paintDeck($('deckButton').querySelector('svg'), deck);
}

function showDecks() {
  showSheet('Choose a deck', '<div id="decks"></div>');
  for (const { id, name, earned, condition } of deckOptions(stats)) {
    const button = document.createElement('button');
    button.dataset.id = id;
    button.disabled = !earned;
    button.setAttribute('aria-pressed', id === deck);
    const label = id === deck ? 'Equipped' : earned ? 'Equip' : condition;
    button.innerHTML = `<svg aria-hidden="true"><use href="deck.svg#deck"/></svg>
      <span>${name}<small>${label}</small></span>${icon(!earned ? 'lock' : id === deck ? 'check' : 'arrow')}`;
    paintDeck(button.querySelector('svg'), id);
    button.onclick = () => {
      deck = id;
      save();
      renderStats();
      $('sheet').close();
      $('announcement').textContent = name + ' equipped.';
    };
    $('decks').append(button);
  }
}
$('deckButton').onclick = $('brandDeck').onclick = showDecks;

function showStats() {
  const { xp, level, next, badges } = stats;
  const count = badges.filter(b => b.earned).length;
  showSheet('Skater stats', `
    <div class="stat-summary">
      <strong>Level ${level}</strong><b>${xp} XP</b>
      <small>${next ? (next - xp) + ' XP to level ' + (level + 1) : 'Max level'} · ${stats.total}/${allTricks.length} unlocked</small>
      <small>Flatground ${stats.flat}/${tricks.length} · Park ${stats.park}/${parkTricks.length}</small>
    </div>
    <div class="stats-tools">
      <button id="statsSession">${icon('session')} Sessions</button>
      <button id="statsDeck">${icon('ollie')} Decks</button>
      <button id="statsLine">${icon('bolt')} Lines</button>
    </div>
    <h3 class="badges-title">${icon('trophy')} Badges · ${count}/${badges.length}</h3>
    <ul class="badges">${badges.map(b => `
      <li class="${b.earned ? 'earned' : ''}">
        <span class="stamp">${icon(b.icon)}</span>
        <span><b>${b.name}</b><small>${b.description}</small></span>
        <b>${b.earned ? 'Earned' : b.count + '/' + b.goal}</b>
      </li>`).join('')}</ul>
    <p>Unlock a trick to earn 25–100 XP once. Each step up the tree adds 25 XP to the reward. A bail resets only that trick’s streak.</p>`);
  $('statsLine').onclick = showLine;
  $('statsDeck').onclick = showDecks;
  $('statsSession').onclick = journal;
}
$('stats').onclick = showStats;

// Keep a round in this dialog only. Its Landed/Bail/Undo controls never
// touch the practice save or the undo snapshot in the dock.
function showLine() {
  const pool = poolFor(progress);
  if (pool.length < lineLength) {
    showSheet('Line challenge', `
      <p><b>${pool.length}/${lineLength} tricks unlocked</b></p>
      <p>Unlock three tricks in any stance to play. Then try landing them in order without a bail.</p>
      <button id="linePractice">${icon('arrow')} Back to practice</button>`);
    $('linePractice').onclick = () => $('sheet').close();
    return;
  }
  const options = Object.keys(groups).filter(key => poolFor(progress, key).length >= lineLength);
  showSheet('Line challenge', `
    <div class="line-tools">
      <select id="lineStance" aria-label="Line stance">
        <option value="">All tricks</option>
        ${options.map(key => `<option value="${key}">${groups[key]}</option>`).join('')}
      </select>
      <button id="shuffle">${icon('reset')} Shuffle</button>
    </div>
    <ol id="lineMoves"></ol>
    <div id="lineStatus" role="status"></div>
    <div class="line-controls">
      <button id="lineUndo" title="Undo line attempt" aria-label="Undo line attempt">${icon('undo')}</button>
      <button id="lineBail">Bail</button>
      <button id="lineLand">Landed</button>
    </div>
    <small>Land all three in order. A bail restarts the line. Closing ends the round. Your XP and trick streaks stay intact.</small>`);
  if (options.includes(selected.stance)) $('lineStance').value = selected.stance;
  let round, previous;
  function update() {
    const won = round.count === round.moves.length;
    $('lineMoves').innerHTML = round.moves.map((t, i) => `
      <li data-stance="${t.stance}" class="${i === round.count ? 'now' : ''}">
        <i>${i < round.count ? icon('check') : i + 1}</i>
        <span><small>${groups[t.stance]}</small>${t.name}</span>
      </li>`).join('');
    const lead = round.bailed ? 'Bail · Start again' : round.count + '/3';
    $('lineStatus').textContent = won ? '3/3 · Line complete!' : lead + ' · ' + fullName(round.moves[round.count]);
    $('lineUndo').disabled = !previous;
    $('lineBail').hidden = won;
    $('lineLand').textContent = won ? 'New line' : 'Landed';
  }
  function shuffle() {
    round = drawLine(poolFor(progress, $('lineStance').value), round?.moves);
    previous = null;
    update();
  }
  function mark(landed) {
    previous = round;
    round = lineAttempt(round, landed);
    update();
  }
  $('shuffle').onclick = $('lineStance').onchange = shuffle;
  $('lineBail').onclick = () => mark(false);
  $('lineLand').onclick = () => round.count === round.moves.length ? shuffle() : mark(true);
  $('lineUndo').onclick = () => {
    round = previous;
    previous = null;
    update();
    $('lineLand').focus();
  };
  shuffle();
}

function renderPaths(locked) {
  const required = locked ? missing(selected, progress) : [];
  const nested = required.some(t => status(t, progress) === 'locked');
  const options = locked ? practiceSteps(selected, progress) : followUps(selected, progress);
  if (!locked && !options.length) options.push(...practiceOrder(allTricks, progress));
  const next = goal && !locked && routeTo(goal, progress).includes(selected) && nextStep(goal, progress);
  if (next) {
    const i = options.indexOf(next);
    if (i !== -1) options.splice(i, 1);
    options.unshift(next);
  }
  const title = nested ? 'Practice first' : locked ? 'Unlock first' : !options.length ? 'All tricks unlocked!'
    : next ? 'Next on your route'
    : selected.next.includes(options[0]) ? 'New tricks to try' : 'Try next';
  const reward = lastAttempt?.trick === selected && lastAttempt.reward;
  $('cue').innerHTML = icon(locked ? 'lock' : 'star') + (reward || title);
  $('options').replaceChildren();
  if (!options.length && allDone()) {
    const play = document.createElement('button');
    play.innerHTML = 'Line challenge' + icon('arrow');
    play.onclick = showLine;
    $('options').append(play);
  }
  const long = options.slice(0, 2).some(t => t.name.length > 17);
  const count = nested || long || next ? 1 : 2;
  for (const trick of options.slice(0, count)) {
    const button = document.createElement('button');
    const label = trick.stance === selected.stance ? trick.name : fullName(trick);
    button.innerHTML = `${label} ${icon('arrow')}`;
    button.onclick = () => select(trick);
    $('options').append(button);
  }
  if (nested) {
    const needs = document.createElement('button');
    needs.textContent = 'Requirements';
    needs.onclick = () => showOptions('Unlock first', required, true);
    $('options').append(needs);
  } else if (options.length > count) {
    const more = document.createElement('button');
    more.className = 'more';
    more.textContent = '+' + (options.length - count);
    more.setAttribute('aria-label', `${more.textContent} · See all ${options.length} options`);
    more.onclick = () => showOptions(next ? 'Try next' : title, options, true);
    $('options').append(more);
  }
}

function renderPractice() {
  const state = status(selected, progress);
  const ready = state === 'ready' || reviewing;
  const unlocked = state === 'unlocked';
  const count = progress[selected.id] || 0;
  const totals = statsFor(sessions, selected);
  $('review').hidden = !unlocked || reviewing;
  $('consistency').hidden = !totals.attempts || reviewing;
  $('consistency').innerHTML = icon('session') + `${totals.lands}/${totals.attempts}`;
  $('consistency').setAttribute('aria-label', `${totals.lands}/${totals.attempts} landed · Sessions and suggestions`);
  $('practice').dataset.stance = selected.stance;
  $('stance').textContent = groups[selected.stance];
  const justWon = lastAttempt?.trick === selected && lastAttempt.reward;
  const tier = selected.terrain ? 'Park' : levels[selected.level];
  $('level').textContent = reviewing ? 'Practice' : justWon ? '3/3 · Unlocked!' : ready ? tier : labels[state];
  $('name').textContent = selected.name;
  $('choose').disabled = !selected.terrain && selected.level === 0;
  $('choose').title = $('choose').disabled ? '' : selected.terrain ? 'Choose a trick' : 'Choose a variation';
  $('choose').classList.toggle('long', selected.name.length > 9);
  $('choose').classList.toggle('longer', selected.name.length > 17);
  $('parts').textContent = selected.level > 1 ? selected.moves.join(' + ') : '';
  $('undo').disabled = !lastAttempt;
  $('undo').title = lastAttempt ? 'Undo · ' + fullName(lastAttempt.trick) : 'Undo last attempt';
  $('undo').setAttribute('aria-label', $('undo').title);
  $('undo').hidden = !ready && !lastAttempt;
  $('actions').hidden = $('undo').hidden;
  $('streak').hidden = $('land').hidden = $('bail').hidden = !ready;
  $('paths').hidden = ready;
  $('steps').hidden = reviewing;
  $('endReview').hidden = !reviewing;
  if (reviewing) {
    $('message').textContent = totals.attempts ? `${totals.lands}/${totals.attempts} landed` : 'Already unlocked';
    return;
  }
  if (!ready) {
    renderPaths(!unlocked);
    return;
  }
  [...$('steps').children].forEach((step, index) => {
    step.classList.toggle('filled', index < count);
    step.innerHTML = index < count ? icon('check') : index + 1;
  });
  const missed = lastAttempt?.trick === selected && !lastAttempt.landed;
  $('message').textContent = missed ? 'Bail! Back to 0/3'
    : ['Land 3 in a row', '1/3 · Two to go', '2/3 · One more!'][count];
}

function allDone() {
  return stats.total === allTricks.length;
}

// A make or bail short of an unlock only changes one family and possibly
// the next goal step. Preserve the rest of the tree and its focus targets.
function render(streakOnly = false) {
  if (!streakOnly) {
    for (const branch of branches) {
      const done = branch.tricks.filter(t => mastered(t, progress)).length;
      branch.counter.value = branch.listCounter.textContent = `${done}/${branch.tricks.length}`;
    }
    $('total').textContent = stats.total;
    renderStats();
  }
  renderGoal(streakOnly);
  if (!$('tree').hidden) renderTree(streakOnly);
  if (!$('list').hidden) renderList();
  if (!$('park').hidden) renderPark();
  renderPractice();
}

function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 32; i++) {
    const piece = document.createElement('i');
    piece.style.setProperty('--x', (Math.random() - .5) * 90 + 'vw');
    piece.style.setProperty('--y', -30 - Math.random() * 155 + 'px');
    piece.style.backgroundColor = ['#c0f861', '#ffac76', '#c5acff', '#82d8fa'][i % 4];
    piece.onanimationend = () => piece.remove();
    $('burst').append(piece);
  }
}

function record(landed) {
  const next = reviewing ? progress : attempt(selected, progress, landed);
  if (!reviewing && next === progress) return;
  lastAttempt = { trick: selected, progress, landed, sessions, reviewing };
  sessions = recordAttempt(sessions, selected, landed);
  progress = next;
  const won = !reviewing && mastered(selected, progress);
  if (won) {
    const before = stats;
    stats = rewards(progress);
    const news = stats.badges.filter((b, i) => b.earned && !before.badges[i].earned);
    lastAttempt.reward = [`+${xpFor(selected)} XP`,
      stats.level > before.level && 'Level ' + stats.level,
      ...news.map(b => b.name),
      ...deckOptions(stats).filter(d => news.some(b => b.id === d.badge)).map(d => d.name + ' deck'),
      poolFor(progress).length === lineLength && 'Line challenge in Menu',
    ].filter(Boolean).join(' · ');
  }
  save();
  render(!won);
  if (won) {
    celebrate();
    if (document.activeElement === document.body || document.activeElement === $('land')) {
      ($('options').firstElementChild ?? $('stats')).focus({ preventScroll: true });
    }
  }
  const feedback = won ? (selected === goal ? 'Goal complete! ' : 'Unlocked! ') + lastAttempt.reward : $('message').textContent;
  $('announcement').textContent = `${fullName(selected)}. ${feedback}`;
}

$('land').onclick = () => record(true);
$('bail').onclick = () => record(false);
$('review').onclick = () => select(selected, 'Practice again. ', true);
$('endReview').onclick = () => select(selected);
$('consistency').onclick = journal;
$('undo').onclick = () => {
  if (!lastAttempt) return;
  const streakOnly = selected === lastAttempt.trick && !lastAttempt.reward && reviewing === lastAttempt.reviewing;
  progress = lastAttempt.progress;
  sessions = lastAttempt.sessions;
  reviewing = lastAttempt.reviewing;
  if (lastAttempt.reward) {
    stats = rewards(progress);
    deck = availableDeck(deck, stats);
  }
  selected = lastAttempt.trick;
  revealSelection();
  lastAttempt = null;
  save();
  render(streakOnly);
  revealParkRow();
  $('announcement').textContent = `Undone. ${fullName(selected)}, ${summary(selected)}`;
};

function journal() {
  showJournal({
    sessions, progress, goal, selected, showSheet, icon,
    practice: trick => select(trick, 'Practice. ', mastered(trick, progress)),
    finish: () => {
      sessions = endSession(sessions);
      if (lastAttempt) lastAttempt.sessions = endSession(lastAttempt.sessions);
      save();
      journal();
    },
  });
}

function showSheet(title, html = '') {
  $('sheetTitle').textContent = title;
  $('content').innerHTML = html;
  if (!$('sheet').open) $('sheet').showModal();
  else $('close').focus();
  $('sheet').scrollTop = 0;
}

$('close').onclick = () => $('sheet').close();
$('sheet').onclick = event => {
  if (event.target !== $('sheet')) return;
  const rect = $('sheet').getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) $('sheet').close();
};

function option(trick, title, detail, pill, action) {
  const state = status(trick, progress);
  const button = document.createElement('button');
  button.className = `option ${state}`;
  button.dataset.stance = trick.stance;
  button.innerHTML = `
    ${icon({ ready: trick.family.id, unlocked: 'check', locked: 'lock' }[state])}
    <span>${title}<small>${detail}</small></span>
    <span class="pill">${pill}</span>`;
  button.onclick = action;
  return button;
}

function requirements(trick) {
  return 'Needs ' + missing(trick, progress).map(t => t.name).join(' + ');
}

function showOptions(title, group, suggestions = false) {
  showSheet(title);
  const showStance = suggestions && group.some(t => t.stance !== selected.stance);
  const order = { ready: 0, unlocked: 1, locked: 2 };
  const route = goal ? routeTo(goal, progress) : [];
  const sorted = [...group].sort((a, b) => order[status(a, progress)] - order[status(b, progress)] ||
    Number(route.includes(b)) - Number(route.includes(a)));
  for (const trick of sorted) {
    const state = status(trick, progress);
    const detail = state === 'locked'
      ? requirements(trick)
      : trick.level > 1 ? trick.moves.join(' + ') : '';
    const tag = trick === goal ? 'Goal' : route.includes(trick) ? 'On route' : '';
    $('content').append(option(trick, showStance ? fullName(trick) : trick.name,
      [tag, detail].filter(Boolean).join(' · '), summary(trick), () => select(trick)));
  }
}

function showRoute(target) {
  const route = routeTo(target, progress);
  const next = nextStep(target, progress);
  const pinned = goal === target;
  const remaining = route.filter(t => !mastered(t, progress));
  const xp = remaining.reduce((sum, t) => sum + xpFor(t), 0);
  showSheet(next ? 'Your route' : 'Goal complete', `
    <p><b>${fullName(target)}</b><small>${route.length - remaining.length}/${route.length} unlocked · ${xp} XP left on this route</small></p>
    ${next ? `<button id="begin">${icon('flag')} ${pinned ? 'Practice ' + next.name : 'Start goal'}</button>` : ''}
    <div id="checklist"></div>
    <button id="pick">${icon('edit')} Choose another goal</button>
    ${pinned ? `<button id="unpin">${icon('x')} Clear goal</button>` : ''}`);
  if (next) $('begin').onclick = () => pinned ? select(next) : startGoal(target);
  for (const trick of route) {
    const detail = trick === next ? 'Practice next' :
      status(trick, progress) === 'locked' ? requirements(trick) : '';
    $('checklist').append(option(trick, trick.name, detail, summary(trick), () => select(trick)));
  }
  $('pick').hidden = allDone();
  $('pick').onclick = () => chooseGoal(target.stance);
  if (pinned) $('unpin').onclick = () => {
    goal = null;
    save();
    select(selected, 'Goal cleared. ');
  };
}

function chooseGoal(stance = goal?.stance ?? selected.stance) {
  const available = allTricks.filter(t => !mastered(t, progress));
  if (!available.length) return showStats();
  if (!available.some(t => t.stance === stance)) stance = available[0].stance;
  showSheet('Choose a goal', `
    <div class="goal-search">
      <label class="search">${icon('search')}<input id="findGoal" type="search" placeholder="Find a trick" aria-label="Find a goal" autocomplete="off"></label>
      <select id="goalStance" aria-label="Goal stance">
        ${groupOptions}
      </select>
    </div>
    <small>Pick an unearned trick to start its route. Your streaks stay intact.</small>
    <div id="goals"></div>`);
  $('goalStance').value = stance;
  function filterGoals() {
    const options = available.filter(t => t.stance === $('goalStance').value && matchesSearch(t, $('findGoal').value));
    $('goals').replaceChildren();
    if (!options.length) $('goals').textContent = 'No goals here. Try another stance or search.';
    for (const trick of options) {
      const count = routeTo(trick, progress).filter(t => !mastered(t, progress)).length;
      const detail = `${count} ${count === 1 ? 'step' : 'steps'} left · ${xpFor(trick)} XP for this trick`;
      $('goals').append(option(trick, trick.name, detail,
        trick === goal ? 'Current' : summary(trick), () => startGoal(trick)));
    }
  }
  $('goalStance').onchange = $('findGoal').oninput = filterGoals;
  filterGoals();
}

$('choose').onclick = () => showOptions(
  selected.terrain ? selected.family.label : `${stances[selected.stance]} · ${selected.family.label}`,
  allTricks.filter(t => t.family === selected.family && t.stance === selected.stance)
);

function help() {
  showSheet('How to play', `
    <p><b>Pick a trick.</b> Start at a board on the skill tree, compare four stances in the list or open Park for manuals, grinds and transition.</p>
    <p><b>Land three in a row.</b> Tap Landed after each make. Bail resets only that trick’s streak. The undo arrow takes back your last attempt.</p>
    <p><b>Build a combo.</b> Learn a BS shove-it and a kickflip in the same stance to open a varial kickflip. Tap a locked trick to see what’s missing.</p>
    <p><b>Choose a goal.</b> Start the suggestion or use the pencil to pick a trick. Tap the flag to see your route or clear the goal. You can still practice any ready trick.</p>
    <p><b>Track practice.</b> The session log starts on your first tap and splits after 30 minutes idle. Open Sessions for suggestions. Use Practice again on an unlock to track consistency.</p>
    <p><b>Earn XP and decks.</b> Every unlock counts, including old ones. Tap your level for badges and new boards.</p>
    <p><b>Play together.</b> Pick S.K.A.T.E. in the menu and pass the phone around. Multiplayer and lines stay separate from your practice record.</p>
    <p><b>Skate a line.</b> After three unlocks, open Line challenge in the menu to link three tricks in order.</p>
    <p><b>Read the tree.</b> Grey means locked, colour means ready and a check marks a completed family. FS is frontside and BS is backside.</p>
    <p>Progress saves in this browser. Export a backup from the menu before switching devices.</p>`);
}
$('help').onclick = help;

function exportProgress() {
  if (nativeApp) return prompt('skatetree:export', '');
  const blob = new Blob([snapshot()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'skatetree-progress.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function replaceProgress(next) {
  ({ progress, goal, sessions, deck } = next);
  stats = rewards(progress);
  lastAttempt = null;
  reviewing = false;
  selected = resumeTrick(goal, progress);
  lastSelection.clear();
  parkSection = 'manuals';
  revealSelection();
  $('sheet').close();
  $('search').value = '';
  $('filter').value = 'all';
  save(true);
  render();
  revealParkRow();
  $('announcement').textContent = `Progress replaced. ${stats.xp} XP. ${fullName(selected)}.`;
}

$('menu').onclick = () => {
  showSheet('SkateTree', `
    <button id="openSession">${icon('session')} Sessions &amp; suggestions</button>
    <button id="openSkate">${icon('players')} Play S.K.A.T.E.</button>
    <button id="openLine">${icon('bolt')} Line challenge</button>
    <button id="openDeck">${icon('ollie')} Choose a deck</button>
    <button id="instructions">${icon('help')} How to play</button>
    <div class="backup-tools">
      <button id="export">${icon('download')} Export</button>
      <button id="import">${icon('upload')} Import</button>
    </div>
    <button id="reset" class="danger">${icon('reset')} Reset progress</button>`);
  $('instructions').onclick = help;
  $('openSession').onclick = journal;
  $('openSkate').onclick = () => showSkate({ showSheet, icon });
  $('openLine').onclick = showLine;
  $('openDeck').onclick = showDecks;
  $('export').onclick = exportProgress;
  $('import').onclick = () => nativeApp ? prompt('skatetree:import', '') : $('file').click();
  $('reset').onclick = () => {
    if (confirm('Reset all 132 tricks? This replaces your unlocks, streaks, goal, sessions and deck.')) {
      replaceProgress(emptyProfile());
    }
  };
};

function importProgress(text) {
  try {
    const next = decodeProfile(JSON.parse(text));
    const unlocked = rewards(next.progress).total;
    const label = next.goal ? fullName(next.goal) : 'no goal';
    if (confirm(`Replace progress and sessions with this backup? ${unlocked}/${allTricks.length} unlocked, ${label}, ${next.sessions.length} sessions.`)) replaceProgress(next);
  } catch {
    alert('Invalid SkateTree backup. Your progress is unchanged.');
  }
}

$('file').onchange = async () => {
  try {
    const file = $('file').files[0];
    if (!file) return;
    if (file.size > 1024 * 1024) throw new Error('Backup too large');
    importProgress(await file.text());
  } catch {
    alert('Invalid SkateTree backup. Your progress is unchanged.');
  } finally {
    $('file').value = '';
  }
};

// An installed window and a browser tab can share the same progress store.
window.addEventListener('storage', event => {
  if (event.key !== null && !sourceKeys.includes(event.key)) return;
  if (unsaved) {
    protectedSave = true;
    notice('Another tab changed progress. Export this session before reloading.');
    return;
  }
  const data = load();
  if (!data || encodeProfile(data) === snapshot()) return;
  const changed = goal !== data.goal;
  ({ progress, goal, sessions, deck } = data);
  stats = rewards(progress);
  lastAttempt = null;
  reviewing = false;
  if (changed) {
    selected = resumeTrick(goal, progress);
    lastSelection.clear();
    revealSelection();
  }
  // Both games own an independent round. Preserve player input and scores
  // when another tab updates solo progress. Reopen other sheets for fresh data.
  if (!$('skate') && !$('lineMoves')) $('sheet').close();
  render();
  revealParkRow();
  $('announcement').textContent = 'Progress updated from another tab.';
});

revealSelection();
render();
revealParkRow();

if (nativeApp) {
  window.takeBackup = snapshot;
  window.receiveBackup = importProgress;
  window.goBack = () => {
    if ($('sheet').open) $('sheet').close();
    else if (reviewing) select(selected);
    else if ($('tree').hidden) $('treeView').click();
    else return false;
    return true;
  };
} else if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // The game still works online if the browser blocks offline storage.
    console.warn('SkateTree could not enable offline play.');
  });
}
