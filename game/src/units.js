// Ember Banner — unit classes, names and rosters.
// Four heroes face five (later six) enemies. Every class has a distinct job:
// the knight tanks, the archer snipes from range 2-3 but cannot fight adjacent,
// the mage splashes groups, and the healer keeps everyone alive.
// Heroes are individually stronger; enemies win by numbers and focus fire.

export const CLASSES = {
  knight: {
    title: 'Knight', hp: 42, atk: 13, def: 4, move: 4, rangeMin: 1, rangeMax: 1, speed: 5,
    weapon: 'sword', blurb: 'Armoured front line. Sword & shield.',
  },
  archer: {
    title: 'Archer', hp: 28, atk: 12, def: 1, move: 4, rangeMin: 2, rangeMax: 3, speed: 8,
    weapon: 'bow', blurb: 'Range 2-3. Helpless up close — keep distance!',
  },
  mage: {
    title: 'Mage', hp: 26, atk: 14, def: 1, move: 3, rangeMin: 1, rangeMax: 2, speed: 6,
    weapon: 'staff', aoe: true, blurb: 'Fireball splashes enemies beside the target.',
  },
  healer: {
    title: 'Healer', hp: 28, atk: 7, def: 1, move: 4, rangeMin: 1, rangeMax: 2, speed: 7,
    weapon: 'mace', heal: 15, blurb: 'Heals an ally for 15 HP (range 1-2).',
  },
  brute: {
    title: 'Brute', hp: 32, atk: 11, def: 2, move: 3, rangeMin: 1, rangeMax: 1, speed: 3,
    weapon: 'axe', blurb: 'Slow, huge, hits like a falling gate.',
  },
  spear: {
    title: 'Spearman', hp: 26, atk: 9, def: 2, move: 4, rangeMin: 1, rangeMax: 1, speed: 6,
    weapon: 'spear', blurb: 'Steady line infantry.',
  },
  raider: {
    title: 'Raider', hp: 24, atk: 10, def: 1, move: 5, rangeMin: 1, rangeMax: 1, speed: 9,
    weapon: 'dagger', blurb: 'Fast flanker. Hunts your back line.',
  },
  darkarcher: {
    title: 'Dark Archer', hp: 21, atk: 9, def: 1, move: 4, rangeMin: 2, rangeMax: 3, speed: 8,
    weapon: 'bow', blurb: 'Enemy bow, range 2-3.',
  },
  warlock: {
    title: 'Warlock', hp: 21, atk: 11, def: 0, move: 3, rangeMin: 1, rangeMax: 2, speed: 6,
    weapon: 'staff', aoe: true, blurb: 'Enemy fireball — do not bunch up.',
  },
  wolf: {
    title: 'War Wolf', hp: 19, atk: 9, def: 0, move: 6, rangeMin: 1, rangeMax: 1, speed: 10,
    weapon: 'fangs', blurb: 'Very fast. Finishes wounded heroes.',
  },
};

const HERO_NAMES = { knight: 'Ser Branna', archer: 'Wren', mage: 'Odo', healer: 'Sister Pell' };
const ENEMY_NAMES = {
  brute: 'Ghor the Brute', spear: 'Spearman Vex', raider: 'Raider Skarr',
  darkarcher: 'Dark Archer Nyx', warlock: 'Warlock Malach', wolf: 'War Wolf',
};

let nextId = 1;

export function makeUnit(kind, side, x, y, bonus = 0) {
  const c = CLASSES[kind];
  const hp = c.hp + (side === 'enemy' ? bonus * 2 : 0);
  return {
    id: nextId++,
    kind,
    side, // 'player' | 'enemy'
    name: side === 'player' ? HERO_NAMES[kind] : ENEMY_NAMES[kind],
    title: c.title,
    x, y,
    // Render position in tile units; animates toward x,y while moving.
    px: x, py: y,
    hp, maxHp: hp,
    atk: c.atk + (side === 'enemy' ? bonus : 0),
    def: c.def,
    move: c.move,
    rangeMin: c.rangeMin,
    rangeMax: c.rangeMax,
    speed: c.speed,
    weapon: c.weapon,
    aoe: !!c.aoe,
    healPower: c.heal || 0,
    blurb: c.blurb,
    acted: false,
    alive: true,
    facing: side === 'player' ? 1 : -1,
    flash: 0, // red hit-flash timer, seconds
    deathT: 0, // death fade progress 0..1
    bobSeed: (nextId * 1.618) % (Math.PI * 2),
  };
}

export function createRoster(level) {
  nextId = 1;
  const units = [];
  for (const p of level.players) units.push(makeUnit(p.kind, 'player', p.x, p.y));
  for (const e of level.enemies) units.push(makeUnit(e.kind, 'enemy', e.x, e.y, level.enemyBonus));
  return units;
}

/** Initiative order for the top panel: fastest first, heroes win ties. */
export function initiativeOrder(units) {
  return [...units].sort((a, b) =>
    b.speed - a.speed ||
    (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1));
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}
