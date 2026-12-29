import { allTricks, byId, groups, mastered } from './game.js';
import { IDLE_MS, MAX_SESSIONS, statsFor, recommend } from './sessions.js';
import { nextStep } from './routes.js';

const $ = id => document.getElementById(id);
const stamp = new Intl.DateTimeFormat(undefined, {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});
const label = t => !t.terrain && !t.level && t.stance !== 'regular'
  ? t.name : groups[t.stance] + ' · ' + t.name;
const rate = ({ attempts, lands }) => attempts ? Math.round(100 * lands / attempts) + '%' : '—';
const fraction = ({ attempts, lands }) => `${lands}/${attempts} landed`;

export function showJournal({ sessions, progress, goal, selected, showSheet, icon, practice, finish }) {
  const latest = sessions.at(-1);
  const age = latest ? Date.now() - latest.last : Infinity;
  const active = age >= 0 && age < IDLE_MS && !latest.ended;
  const current = statsFor(latest ? [latest] : []);
  const overall = statsFor(sessions);
  const personal = statsFor(sessions, selected);
  const focus = goal && nextStep(goal, progress);
  const tips = recommend(allTricks, progress, sessions);
  if (focus) {
    const position = tips.findIndex(t => t.trick === focus);
    if (position >= 0) tips.splice(position, 1);
    tips.unshift({ trick: focus, reason: 'Next for ' + goal.name });
  }
  showSheet('Sessions', `
    <div class="stat-summary journal-score">
      <strong>${rate(current)}</strong><b>${latest ? fraction(current) : 'No attempts yet'}</b>
      <small>${latest ? (active ? 'Current' : 'Last') + ' session · ' + stamp.format(latest.start)
        : 'Tap Landed or Bail to start tracking.'}</small>
    </div>
    <div id="logControls">
      <button id="history">${icon('session')} History (${sessions.length})</button>
      ${active ? '<button id="finishSession">End session</button>' : ''}
    </div>
    <h3 class="log-title">What to practice</h3>
    <div id="recommendations"></div>
    <div class="journal-foot">
      ${personal.attempts ? `<b>${label(selected)}</b><small>${fraction(personal)} · ${rate(personal)} across saved sessions</small>` : ''}
      <small>Solo practice saves automatically. A new session starts after 30 minutes idle. Games stay separate.</small>
    </div>`);
  if (active) $('finishSession').onclick = finish;
  for (const { trick, reason } of tips.slice(0, 3)) {
    const row = document.createElement('button');
    row.className = 'log-row';
    row.dataset.stance = trick.stance;
    row.dataset.id = trick.id;
    row.innerHTML = `<i>${icon(trick === focus ? 'flag' : trick.family.id)}</i>
      <span>${label(trick)}<small>${reason}</small></span>${icon('arrow')}`;
    row.onclick = () => practice(trick);
    $('recommendations').append(row);
  }

  $('history').onclick = () => {
    showSheet('Session history', `
      <button id="backJournal">← Suggestions</button>
      <p>${sessions.length ? `<b>${fraction(overall)} · ${rate(overall)}</b>` : 'No sessions yet.'}
        <small>Last ${MAX_SESSIONS} sessions at most. Open a session for individual tricks.</small></p>
      <div id="sessionRows"></div>`);
    $('backJournal').onclick = () => showJournal({ sessions, progress, goal, selected, showSheet, icon, practice, finish });
    for (const session of [...sessions].reverse()) {
      const counts = statsFor([session]);
      const block = document.createElement('details');
      block.innerHTML = `<summary>${stamp.format(session.start)}${active && session === latest ? ' · Now' : ''}
        <small>${fraction(counts)} · ${rate(counts)}</small>
        <span class="meter"><i style="width:${rate(counts)}"></i></span></summary>`;
      // Only construct the per-trick list when expanded, even for long logs.
      block.ontoggle = () => {
        if (!block.open || block.childElementCount > 1) return;
        for (const [id, entry] of Object.entries(session.tricks)) {
          const trick = byId.get(id);
          const row = document.createElement('button');
          row.className = 'log-row';
          row.innerHTML = `<span>${label(trick)}<small>${fraction(entry)} · ${rate(entry)} ·
            ${mastered(trick, progress) ? 'Practice again' : 'Practice'}</small></span>${icon('arrow')}`;
          row.onclick = () => practice(trick);
          block.append(row);
        }
      };
      $('sessionRows').append(block);
    }
  };
}
