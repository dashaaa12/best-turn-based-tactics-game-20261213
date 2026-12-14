// Ember Banner — battlefield maps and terrain rules.
// The board is a 10x8 grid. Each character in a level's rows is one tile:
//   '.' grass   open ground, no bonus
//   'F' forest  costs 2 movement, +2 defence (cover)
//   'H' hill    costs 2 movement, +1 defence, +1 attack for the unit standing on it
//   '~' water   impassable
//   '#' fort    +3 defence, heals its occupant for 3 HP at the start of their phase

export const COLS = 10;
export const ROWS = 8;

export const TERRAIN = {
  grass:  { name: 'Grassland', moveCost: 1, defense: 0, attackBonus: 0, passable: true,
            blurb: 'Open ground. No bonus.' },
  forest: { name: 'Forest',    moveCost: 2, defense: 2, attackBonus: 0, passable: true,
            blurb: 'Cover: +2 defence. Costs 2 movement.' },
  hill:   { name: 'Hill',      moveCost: 2, defense: 1, attackBonus: 1, passable: true,
            blurb: 'High ground: +1 attack, +1 defence. Costs 2 movement.' },
  water:  { name: 'River',     moveCost: 99, defense: 0, attackBonus: 0, passable: false,
            blurb: 'Impassable. Archers can shoot across it.' },
  fort:   { name: 'Fort',      moveCost: 1, defense: 3, attackBonus: 0, passable: true,
            blurb: '+3 defence and heals 3 HP each phase.' },
};

const CHAR_TO_TERRAIN = { '.': 'grass', F: 'forest', H: 'hill', '~': 'water', '#': 'fort' };

// Two hand-built battlefields. Level 2 fields a sixth enemy, tougher stats,
// and a river that funnels everyone toward the two crossings.
export const LEVELS = [
  {
    name: 'Level 1 — Ashford Crossing',
    objective: 'Defeat all 5 enemies. Keep your banner standing!',
    enemyBonus: 0,
    rows: [
      '....FF....',
      '.F....H...',
      '..~~..F...',
      '.H.~~...#.',
      '....F..F..',
      '..F....~~.',
      '.H..F.....',
      '....FF..H.',
    ],
    players: [
      { kind: 'knight', x: 1, y: 3 },
      { kind: 'archer', x: 0, y: 2 },
      { kind: 'mage',   x: 0, y: 5 },
      { kind: 'healer', x: 1, y: 6 },
    ],
    enemies: [
      { kind: 'brute',   x: 8, y: 3 },
      { kind: 'spear',   x: 7, y: 2 },
      { kind: 'darkarcher', x: 9, y: 1 },
      { kind: 'warlock', x: 9, y: 5 },
      { kind: 'wolf',    x: 7, y: 6 },
    ],
  },
  {
    name: 'Level 2 — The Ember Ford',
    objective: 'Defeat all 6 enemies holding the ford.',
    enemyBonus: 2,
    rows: [
      '..F.~~.F..',
      '.H..~~..H.',
      '....~~.F..',
      '.F......#.',
      '....FF....',
      '.H..~~..F.',
      '....~~.H..',
      '..F.~~....',
    ],
    players: [
      { kind: 'knight', x: 1, y: 4 },
      { kind: 'archer', x: 0, y: 3 },
      { kind: 'mage',   x: 0, y: 5 },
      { kind: 'healer', x: 1, y: 6 },
    ],
    enemies: [
      { kind: 'brute',   x: 8, y: 3 },
      { kind: 'spear',   x: 7, y: 4 },
      { kind: 'raider',  x: 6, y: 3 },
      { kind: 'darkarcher', x: 9, y: 1 },
      { kind: 'warlock', x: 8, y: 6 },
      { kind: 'wolf',    x: 7, y: 2 },
    ],
  },
];

export function terrainAt(level, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return TERRAIN[CHAR_TO_TERRAIN[level.rows[y][x]]];
}

export function terrainKeyAt(level, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return CHAR_TO_TERRAIN[level.rows[y][x]];
}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/** Deterministic per-tile hash so decoration is stable between frames and shots. */
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
