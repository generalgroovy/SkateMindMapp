import { parkNames, parkTricks } from './park.js';

// IDs must remain compatible with the original 108 SkateTree variations.
export const stances = {
  regular: 'Regular',
  fakie: 'Fakie',
  switch: 'Switch',
  nollie: 'Nollie',
};

export const families = [
  { id: 'ollie', mask: 0, label: 'Ollie' },
  { id: 'shove', mask: 1, label: 'Shove-it' },
  { id: 'bodyvarial', mask: 2, label: 'Body varial' },
  { id: 'flip', mask: 4, label: 'Flip' },
  { id: 'shove_bodyvarial', mask: 3, label: 'Shove + body' },
  { id: 'shove_flip', mask: 5, label: 'Shove + flip' },
  { id: 'bodyvarial_flip', mask: 6, label: 'Body + flip' },
  { id: 'shove_bodyvarial_flip', mask: 7, label: 'Triple combo' },
];

const components = [
  ['sh', { bs: 'BS shove-it', fs: 'FS shove-it' }],
  ['bv', { bs: 'BS body varial', fs: 'FS body varial' }],
  ['fl', { kick: 'Kickflip', heel: 'Heelflip' }],
];

function makeVariants(mask) {
  let variants = [{}];
  components.forEach(([key, choices], bit) => {
    if (mask & (1 << bit)) {
      variants = variants.flatMap(parts =>
        Object.keys(choices).map(value => ({ ...parts, [key]: value })));
    }
  });
  return variants;
}

function trickName(stance, { sh, bv, fl }, moves) {
  if (!sh && !bv && !fl) {
    return { regular: 'Ollie', fakie: 'Fakie ollie', switch: 'Switch ollie', nollie: 'Nollie' }[stance];
  }
  const side = sh?.toUpperCase();
  const flip = fl === 'kick' ? 'kickflip' : 'heelflip';
  if (sh && bv && sh === bv) return side + (fl ? ' ' + flip : ' 180');
  if (sh && fl) {
    const name = sh === 'bs'
      ? (fl === 'kick' ? 'Varial kickflip' : 'Inward heelflip')
      : (fl === 'heel' ? 'Varial heelflip' : 'Hardflip');
    return bv ? name + ' + ' + bv.toUpperCase() + ' body varial' : name;
  }
  return moves.join(' + ');
}

export const tricks = [];
export const byId = new Map();
for (const stance of Object.keys(stances)) {
  const branch = [];
  for (const family of families) {
    for (const parts of makeVariants(family.mask)) {
      const id = [stance, family.id, Object.values(parts).join('_') || 'base'].join('|');
      const moves = components.flatMap(([key, names]) => parts[key] ? [names[parts[key]]] : []);
      const trick = {
        id, stance, family, parts, moves, level: moves.length,
        name: trickName(stance, parts, moves), next: [],
      };
      // Each prerequisite removes just one component, preserving every other direction.
      trick.requires = branch.filter(other => other.level === trick.level - 1 &&
        Object.entries(other.parts).every(([key, value]) => parts[key] === value));
      for (const parent of trick.requires) parent.next.push(trick);
      branch.push(trick);
      tricks.push(trick);
      byId.set(id, trick);
    }
  }
}

export const groups = { ...stances, ...parkNames };
export const allTricks = [...tricks, ...parkTricks];
for (const trick of parkTricks) byId.set(trick.id, trick);

export const GOAL = 3;
export const mastered = (trick, progress) => progress[trick.id] === GOAL;
export const missing = (trick, progress) => trick.requires.filter(p => !mastered(p, progress));

function searchKey(text) {
  return text.toLowerCase().replace(/[\s+.-]+/g, '')
    .replaceAll('backside', 'bs').replaceAll('frontside', 'fs').replaceAll('shuv', 'shove');
}

export function matchesSearch(trick, query) {
  const key = searchKey(query);
  return searchKey(trick.name).includes(key) || searchKey(trick.moves.join(' ')).includes(key);
}

export function status(trick, progress) {
  if (mastered(trick, progress)) return 'unlocked';
  // Existing practice, including a v1 Wonky trick, stays available even if
  // an older save hasn't recorded all of its prerequisites.
  if (Object.hasOwn(progress, trick.id) || !missing(trick, progress).length) return 'ready';
  return 'locked';
}

export function attempt(trick, progress, landed) {
  if (status(trick, progress) !== 'ready') return progress;
  return { ...progress, [trick.id]: landed ? (progress[trick.id] || 0) + 1 : 0 };
}

export function practiceOrder(list, progress) {
  // Prefer finishing a streak, then tried moves, with tree order as a tie-break.
  return list.filter(t => status(t, progress) === 'ready')
    .sort((a, b) => (progress[b.id] ?? -1) - (progress[a.id] ?? -1));
}

// Shared prerequisites can appear on several paths to the same combo.
// Stop at ready moves so a legacy streak never requires relearning its parents.
export function practiceSteps(trick, progress) {
  const ready = new Set();
  function visit(target) {
    for (const step of missing(target, progress)) {
      if (status(step, progress) === 'ready') ready.add(step);
      else visit(step);
    }
  }
  visit(trick);
  return practiceOrder([...ready], progress);
}

// The practice bar has room for two shortcuts. Offer different families
// when possible so that either move can lead into a combination.
function suggestions(list, progress) {
  const options = practiceOrder(list, progress);
  if (options.length > 2 && options[0].family === options[1].family && !progress[options[1].id]) {
    const other = options.findIndex(t => t.family !== options[0].family);
    if (other > 1) options.splice(1, 0, ...options.splice(other, 1));
  }
  return options;
}

export function followUps(trick, progress) {
  const direct = suggestions(trick.next, progress);
  if (direct.length) return direct;

  // If a combo still needs another move, point the skater to that move first.
  // A matching shove and body rotation lead to a 180 before the more
  // complex counter-rotation. Always keep an existing streak first.
  const helpers = new Set();
  const is180 = ({ parts, level }) => level === 2 && !parts.fl && parts.sh === parts.bv;
  const children = [...trick.next].sort((a, b) => Number(is180(b)) - Number(is180(a)));
  for (const child of children) {
    if (!mastered(child, progress)) {
      for (const sibling of missing(child, progress)) helpers.add(sibling);
    }
  }
  const related = suggestions([...helpers], progress);
  if (related.length) return related;
  const catalog = trick.terrain ? parkTricks : tricks;
  const branch = practiceOrder(catalog.filter(t => t.stance === trick.stance), progress);
  return branch.length ? branch : practiceOrder(catalog, progress);
}

export const STORAGE_KEY = 'skatetree-progress-v2';
export const LEGACY_KEY = 'skatetree-progress-v1';
// An optional goal keeps old v2 readers compatible. It never grants access.
export const backup = (progress, goal = null) =>
  goal ? { version: 2, progress, goal: goal.id } : { version: 2, progress };

export function readSave(data) {
  const progress = readProgress(data);
  if (Object.hasOwn(data, 'goal') && (data.version !== 2 || !byId.has(data.goal))) {
    throw new Error('Invalid goal');
  }
  return { progress, goal: byId.get(data.goal) ?? null };
}

export function readProgress(data) {
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!isRecord(data)) throw new Error('Invalid backup');
  // Only 1.3's raw ID map was unversioned. A damaged wrapper is ambiguous
  // because 2 means Solid in v1 but an unfinished streak in later saves.
  if (Object.hasOwn(data, 'progress') !== Object.hasOwn(data, 'version')) throw new Error('Incomplete backup');
  const { version = 1, progress = data } = data;
  if (![1, 2].includes(version) || !isRecord(progress)) throw new Error('Unsupported backup');
  const result = {};
  for (const [id, value] of Object.entries(progress)) {
    if (!byId.has(id) || !Number.isInteger(value) || value < 0 || value > (version === 1 ? 2 : GOAL)) {
      throw new Error('Invalid trick progress');
    }
    if (version === 2) result[id] = value;
    else if (value === 2) result[id] = GOAL; // Solid
    else if (value === 1) result[id] = 0;    // Wonky, no known consecutive lands
  }
  return result;
}
