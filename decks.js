// Existing badge rules are the unlock conditions. Save the choice only.
export const decks = [
  { id: 'bolt', name: 'Bolt', color: 'var(--accent, #c0f861)' },
  { id: 'race', name: 'Checkered', color: '#ffc873', badge: 'pop' },
  { id: 'solar', name: 'Sunset', color: '#ff9878', badge: 'pair' },
  { id: 'tide', name: 'High tide', color: '#86e4fa', badge: 'explorer' },
  { id: 'orbit', name: 'Orbit', color: '#bfacff', badge: 'triple' },
  { id: 'crown', name: 'Gold leaf', color: '#ffdc69', badge: 'tree' },
];

export function deckOptions(stats) {
  return decks.map(deck => {
    const badge = stats.badges.find(b => b.id === deck.badge);
    return { ...deck, earned: !deck.badge || !!badge?.earned, condition: badge?.description };
  });
}

export function availableDeck(id, stats) {
  return deckOptions(stats).find(deck => deck.id === id && deck.earned)?.id ?? 'bolt';
}

export function paintDeck(svg, id) {
  const deck = decks.find(d => d.id === id);
  svg.dataset.deck = id;
  svg.style.setProperty('--paint', deck.color);
  for (const design of decks) {
    svg.style.setProperty('--show-' + design.id, design.id === id ? 'inline' : 'none');
  }
}
