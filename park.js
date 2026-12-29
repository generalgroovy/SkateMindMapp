// Separate tracks keep the four original stance graphs and IDs stable.
// Each list is topologically ordered. These are game paths, not instruction.
const tracks = {
  manuals: [
    ['manual', 'Manual'],
    ['nose', 'Nose manual'],
    ['ollie', 'Ollie to manual', 'manual'],
    ['ollie-nose', 'Ollie to nose manual', 'nose'],
    ['shove-out', 'Manual shove-it out', 'manual'],
    ['nollie-out', 'Nose manual nollie out', 'nose'],
    ['flip', 'Kickflip to manual', 'ollie'],
    ['pad', 'Ollie to manual shove-it out', 'ollie', 'shove-out'],
  ],
  grinds: [
    ['fs-50', 'FS 50-50'],
    ['bs-50', 'BS 50-50'],
    ['fs-5', 'FS 5-0', 'fs-50'],
    ['bs-5', 'BS 5-0', 'bs-50'],
    ['fs-nose', 'FS nosegrind', 'fs-50'],
    ['bs-nose', 'BS nosegrind', 'bs-50'],
    ['fs-smith', 'FS Smith grind', 'fs-5'],
    ['bs-crook', 'BS crooked grind', 'bs-nose'],
  ],
  transition: [
    ['pump', 'Pump to fakie'],
    ['turn', 'Kickturn', 'pump'],
    ['rock', 'Rock to fakie', 'pump'],
    ['axle', 'Axle stall', 'turn'],
    ['tail', 'Tail stall', 'rock'],
    ['roll', 'Rock and roll', 'rock', 'turn'],
    ['pivot', 'Pivot to fakie', 'axle'],
    ['fakie-rock', 'Fakie rock', 'rock', 'tail'],
  ],
};

export const parkNames = { manuals: 'Manuals', grinds: 'Grinds', transition: 'Transition' };

export const parkTricks = Object.entries(tracks).flatMap(([stance, entries]) => {
  const family = { id: stance, label: parkNames[stance] };
  const branch = new Map();
  for (const [key, name, ...parents] of entries) {
    const requires = parents.map(id => branch.get(id));
    const trick = {
      id: 'park|' + stance + '|' + key, name, stance, terrain: true, family,
      requires, next: [], parts: {}, moves: [], level: Math.max(-1, ...requires.map(t => t.level)) + 1,
    };
    for (const parent of requires) parent.next.push(trick);
    branch.set(key, trick);
  }
  return [...branch.values()];
});
