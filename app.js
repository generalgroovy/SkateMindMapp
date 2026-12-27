import {
  stances, families, tricks, GOAL, mastered, missing, matchesSearch, status, attempt,
  practiceOrder, practiceSteps, followUps, STORAGE_KEY, LEGACY_KEY, backup, readProgress,
} from './game.js';

const $ = id => document.getElementById(id);
const icon = id => `<svg class="icon" aria-hidden="true"><use href="icons.svg#${id}"/></svg>`;
const levels = ['Foundation', 'Single move', 'Double combo', 'Triple combo'];
const labels = { locked: 'Locked', ready: 'Ready', unlocked: 'Unlocked' };
const branches = Object.keys(stances).map(stance => ({
  stance, tricks: tricks.filter(t => t.stance === stance),
}));

function notice(message = '') {
  $('notice').textContent = message;
  $('notice').hidden = !message;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_KEY);
    if (raw !== null) return readProgress(JSON.parse(raw));
  } catch {
    notice('Could not read your save. Check your backup before logging tricks.');
  }
  return {};
}

let progress = load();
let selected = practiceOrder(tricks, progress)[0] || tricks[0];
let lastAttempt = null;

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(backup(progress)));
    notice();
  } catch {
    notice('Storage unavailable. Export progress from the menu to keep it.');
  }
}

function fullName(trick) {
  return `${stances[trick.stance]} · ${trick.name}`;
}

function summary(trick) {
  const count = progress[trick.id];
  return count > 0 && count < GOAL ? `${count}/${GOAL} in a row` : labels[status(trick, progress)];
}

function select(trick) {
  $('sheet').close();
  selected = trick;
  render();
  $('announcement').textContent = `${fullName(trick)}, ${summary(trick)}`;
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

function renderTree() {
  for (const node of nodes) {
    const { tricks: group, button, label } = node;
    const done = group.filter(t => mastered(t, progress)).length;
    const ready = practiceOrder(group, progress);
    const active = group.includes(selected);
    const related = group.some(t => selected.requires.includes(t) || selected.next.includes(t));
    const state = done === group.length ? 'unlocked' : ready.length || done ? 'ready' : 'locked';
    const current = active ? selected : ready[0];
    const streak = progress[current?.id];
    button.className = `node ${state}${related ? ' related' : ''}`;
    button.setAttribute('aria-pressed', active);
    const detail = `${done}/${group.length} unlocked, ${ready.length} ready`;
    button.title = `${stances[group[0].stance]} · ${label} · ${group.length === 1 ? summary(group[0]) : detail}`;
    button.setAttribute('aria-label', button.title);
    let badge = '';
    if (state === 'unlocked') badge = icon('check');
    else if (state === 'locked') badge = icon('lock');
    else if (streak && streak < GOAL) badge = `${streak}/3`;
    else if (done) badge = `${done}/${group.length}`;
    if (node.badge !== badge) {
      node.badge = badge;
      button.querySelector('.badge').innerHTML = badge;
    }
  }
  for (const { from, to, path } of edges) {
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
      return matchesSearch(trick, query) && (filter === 'all' || filter === state ||
        (filter === 'practicing' && practicing));
    });
    row.hidden = !match;
    if (!match) continue;
    visible++;
    for (const { trick, button } of cells) {
      const state = status(trick, progress);
      const previousState = button.className;
      button.className = state;
      button.dataset.stance = trick.stance;
      button.setAttribute('aria-pressed', trick === selected);
      button.title = `${fullName(trick)} · ${summary(trick)}`;
      button.setAttribute('aria-label', button.title);
      if (state === 'ready') button.textContent = `${progress[trick.id] || 0}/3`;
      else if (previousState !== state) button.innerHTML = icon(state === 'locked' ? 'lock' : 'check');
    }
  }
  $('empty').hidden = visible > 0;
}

function changeView(list) {
  $('treeView').setAttribute('aria-pressed', !list);
  $('listView').setAttribute('aria-pressed', list);
  $('tree').hidden = list;
  $('list').hidden = !list;
  if (list) renderList();
  else renderTree();
}

$('treeView').onclick = () => changeView(false);
$('listView').onclick = () => changeView(true);
$('search').oninput = renderList;
$('filter').onchange = renderList;

function renderPaths(locked) {
  const required = locked ? missing(selected, progress) : [];
  const nested = required.some(t => status(t, progress) === 'locked');
  const options = locked ? practiceSteps(selected, progress) : followUps(selected, progress);
  const title = nested ? 'Practice first' : locked ? 'Unlock first' : !options.length ? 'All 108 unlocked!'
    : selected.next.includes(options[0]) ? 'New tricks to try' : 'Try next';
  $('cue').innerHTML = icon(locked ? 'lock' : 'star') + title;
  $('options').replaceChildren();
  const long = options.slice(0, 2).some(t => t.name.length > 17);
  const count = nested || long ? 1 : 2;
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
    more.setAttribute('aria-label', `See all ${options.length} options`);
    more.onclick = () => showOptions(title, options, true);
    $('options').append(more);
  }
}

function renderPractice() {
  const state = status(selected, progress);
  const ready = state === 'ready';
  const unlocked = state === 'unlocked';
  const count = progress[selected.id] || 0;
  $('practice').dataset.stance = selected.stance;
  $('stance').textContent = stances[selected.stance];
  const justWon = unlocked && lastAttempt?.trick === selected;
  $('level').textContent = justWon ? '3/3 · Unlocked!' : ready ? levels[selected.level] : labels[state];
  $('name').textContent = selected.name;
  $('choose').disabled = selected.level === 0;
  $('choose').title = selected.level ? 'Choose a variation' : '';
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

function render() {
  let total = 0;
  for (const branch of branches) {
    const done = branch.tricks.filter(t => mastered(t, progress)).length;
    branch.counter.value = branch.listCounter.textContent = `${done}/${branch.tricks.length}`;
    total += done;
  }
  $('total').textContent = total;
  if (!$('tree').hidden) renderTree();
  if (!$('list').hidden) renderList();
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
  const next = attempt(selected, progress, landed);
  if (next === progress) return;
  lastAttempt = { trick: selected, progress, landed };
  progress = next;
  save();
  render();
  const won = mastered(selected, progress);
  if (won) celebrate();
  $('announcement').textContent = `${fullName(selected)}. ${won ? 'Unlocked! ' + $('cue').textContent : $('message').textContent}`;
}

$('land').onclick = () => record(true);
$('bail').onclick = () => record(false);
$('undo').onclick = () => {
  if (!lastAttempt) return;
  progress = lastAttempt.progress;
  selected = lastAttempt.trick;
  lastAttempt = null;
  save();
  render();
  $('announcement').textContent = `Undone. ${fullName(selected)}, ${summary(selected)}`;
};

function showSheet(title, html = '') {
  $('sheetTitle').textContent = title;
  $('content').innerHTML = html;
  if (!$('sheet').open) $('sheet').showModal();
  $('sheet').scrollTop = 0;
}

$('close').onclick = () => $('sheet').close();
$('sheet').onclick = event => {
  if (event.target !== $('sheet')) return;
  const rect = $('sheet').getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) $('sheet').close();
};

function showOptions(title, group, suggestions = false) {
  showSheet(title);
  const showStance = suggestions && group.some(t => t.stance !== selected.stance);
  const order = { ready: 0, unlocked: 1, locked: 2 };
  const sorted = [...group].sort((a, b) => order[status(a, progress)] - order[status(b, progress)]);
  for (const trick of sorted) {
    const state = status(trick, progress);
    const button = document.createElement('button');
    button.className = `option ${state}`;
    button.dataset.stance = trick.stance;
    const detail = state === 'locked'
      ? 'Needs ' + missing(trick, progress).map(t => t.name).join(' + ')
      : trick.level > 1 ? trick.moves.join(' + ') : '';
    button.innerHTML = `
      ${icon({ ready: trick.family.id, unlocked: 'check', locked: 'lock' }[state])}
      <span>${showStance ? fullName(trick) : trick.name}<small>${detail}</small></span>
      <span class="pill">${summary(trick)}</span>`;
    button.onclick = () => select(trick);
    $('content').append(button);
  }
}

$('choose').onclick = () => showOptions(
  `${stances[selected.stance]} · ${selected.family.label}`,
  tricks.filter(t => t.family === selected.family && t.stance === selected.stance)
);

function help() {
  showSheet('How to play', `
    <p><b>Pick a stance.</b> Start with its top board. Tap any circle to see its tricks. The list compares all four stances side by side.</p>
    <p><b>Land three in a row.</b> Tap Landed after each make. Bail resets only that trick’s streak. The undo arrow takes back your last attempt.</p>
    <p><b>Build a combo.</b> Learn a BS shove-it and a kickflip in the same stance to open a varial kickflip. Tap a locked trick to see what’s missing.</p>
    <p><b>Read the tree.</b> Grey means locked, colour means ready and a check marks a completed family. FS is frontside and BS is backside.</p>
    <p>Progress saves in this browser. Export a backup from the menu before switching devices.</p>`);
}
$('help').onclick = help;

function exportProgress() {
  const blob = new Blob([JSON.stringify(backup(progress), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'skatetree-progress.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function replaceProgress(next) {
  progress = next;
  lastAttempt = null;
  selected = practiceOrder(tricks, progress)[0] || tricks[0];
  $('sheet').close();
  $('search').value = '';
  $('filter').value = 'all';
  save();
  render();
}

$('menu').onclick = () => {
  showSheet('SkateTree', `
    <button id="instructions">${icon('help')} How to play</button>
    <button id="export">${icon('download')} Export progress</button>
    <button id="import">${icon('upload')} Import progress</button>
    <button id="reset" class="danger">${icon('reset')} Reset progress</button>`);
  $('instructions').onclick = help;
  $('export').onclick = exportProgress;
  $('import').onclick = () => $('file').click();
  $('reset').onclick = () => {
    if (confirm('Reset all 108 tricks? This clears every unlock and streak.')) replaceProgress({});
  };
};

$('file').onchange = async () => {
  try {
    const file = $('file').files[0];
    if (!file) return;
    const next = readProgress(JSON.parse(await file.text()));
    if (confirm('Replace all current progress with this backup?')) replaceProgress(next);
  } catch {
    alert('Invalid SkateTree backup. Your progress is unchanged.');
  } finally {
    $('file').value = '';
  }
};

// An installed window and a browser tab can share the same progress store.
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY) return;
  progress = load();
  lastAttempt = null;
  $('sheet').close();
  render();
});

render();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // The game still works online if the browser blocks offline storage.
    console.warn('SkateTree could not enable offline play.');
  });
}
