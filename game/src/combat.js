// Ember Banner — movement reachability, targeting and damage maths.
// Pure logic with no DOM, so the headless autopilot test can import it directly.
import { COLS, ROWS, inBounds, manhattan, terrainAt } from './map.js';
import { unitAt } from './units.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const key = (x, y) => x + ',' + y;

/**
 * Dijkstra flood from a unit's tile within its movement points.
 * Enemy-occupied tiles block passage; ally tiles can be passed through but
 * not stopped on; water is impassable; forest/hill cost 2.
 * Returns a Map key -> {x, y, cost, parent} including the start tile.
 */
export function reachableTiles(level, units, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, parent: null };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = terrainAt(level, nx, ny);
      if (!terrain.passable) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // enemies block
      const cost = cur.cost + terrain.moveCost;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x: nx, y: ny, cost, parent: cur };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // Tiles occupied by anyone else are not legal stopping tiles.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(units, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

/** Reconstruct the tile-by-tile path to a reachable node (start..destination). */
export function pathTo(node) {
  const path = [];
  let cur = node;
  while (cur) {
    path.unshift({ x: cur.x, y: cur.y });
    cur = cur.parent;
  }
  return path;
}

/** Is `target` inside `unit`'s weapon range, measured from (fromX, fromY)? */
export function inWeaponRange(unit, fromX, fromY, target) {
  const d = manhattan(fromX, fromY, target.x, target.y);
  return d >= unit.rangeMin && d <= unit.rangeMax;
}

/** Enemies `unit` could attack standing on (fromX, fromY). */
export function attackTargets(units, unit, fromX = unit.x, fromY = unit.y) {
  return units.filter((u) =>
    u.alive && u.side !== unit.side && inWeaponRange(unit, fromX, fromY, u));
}

/** Allies a healer could mend from (fromX, fromY), including itself. */
export function healTargets(units, unit, fromX = unit.x, fromY = unit.y) {
  if (!unit.healPower) return [];
  return units.filter((u) => {
    if (!u.alive || u.side !== unit.side || u.hp >= u.maxHp) return false;
    if (u === unit) return true;
    const d = manhattan(fromX, fromY, u.x, u.y);
    return d >= 1 && d <= 2;
  });
}

/**
 * Damage one strike deals. Attacker power plus hill bonus, minus the
 * defender's armour and terrain defence. Minimum 1 — armour never fully
 * negates a hit, so no fight can stall forever.
 */
export function strikeDamage(level, attacker, ax, ay, defender) {
  const atkBonus = terrainAt(level, ax, ay).attackBonus;
  const defBonus = terrainAt(level, defender.x, defender.y).defense;
  return Math.max(1, attacker.atk + atkBonus - defender.def - defBonus);
}

/** Splash victims of an AoE strike on `target`: other foes beside the target. */
export function splashTargets(units, attacker, target) {
  if (!attacker.aoe) return [];
  return units.filter((u) =>
    u.alive && u.side !== attacker.side && u !== target &&
    manhattan(u.x, u.y, target.x, target.y) === 1);
}

/**
 * Full preview of attacker (standing on ax,ay) striking defender:
 * damage dealt, splash damage, whether the defender dies, and the
 * counterattack the defender would make if it survives and can reach back.
 */
export function previewAttack(level, units, attacker, ax, ay, defender) {
  const damage = strikeDamage(level, attacker, ax, ay, defender);
  const splash = splashTargets(units, attacker, defender).map((u) => ({
    unit: u,
    damage: Math.max(1, Math.floor(strikeDamage(level, attacker, ax, ay, u) / 2)),
  }));
  const kills = damage >= defender.hp;
  let counter = null;
  if (!kills && inWeaponRange(defender, defender.x, defender.y, { x: ax, y: ay })) {
    const counterDamage = strikeDamage(level, defender, defender.x, defender.y,
      { ...attacker, x: ax, y: ay });
    counter = { damage: counterDamage, kills: counterDamage >= attacker.hp };
  }
  return { damage, splash, kills, counter };
}

/**
 * Resolve an attack for real, mutating HP. Returns a list of hit events
 * {unit, damage, died, kind: 'hit'|'splash'|'counter'} in the order they land,
 * so the caller can animate and narrate them.
 */
export function resolveAttack(level, units, attacker, defender) {
  const events = [];
  const preview = previewAttack(level, units, attacker, attacker.x, attacker.y, defender);
  applyHit(defender, preview.damage);
  events.push({ unit: defender, damage: preview.damage, died: !defender.alive, kind: 'hit' });
  for (const s of preview.splash) {
    applyHit(s.unit, s.damage);
    events.push({ unit: s.unit, damage: s.damage, died: !s.unit.alive, kind: 'splash' });
  }
  if (preview.counter && defender.alive) {
    applyHit(attacker, preview.counter.damage);
    events.push({ unit: attacker, damage: preview.counter.damage, died: !attacker.alive, kind: 'counter' });
  }
  return events;
}

export function applyHit(unit, damage) {
  unit.hp = Math.max(0, unit.hp - damage);
  unit.flash = 0.35;
  if (unit.hp <= 0) {
    unit.alive = false;
    unit.deathT = 0;
  }
}

export function applyHeal(unit, amount) {
  const healed = Math.min(amount, unit.maxHp - unit.hp);
  unit.hp += healed;
  return healed;
}

/** Fort occupants recover at the start of their own side's phase. */
export function fortHealing(level, units, side) {
  const healed = [];
  for (const u of units) {
    if (!u.alive || u.side !== side) continue;
    if (terrainAt(level, u.x, u.y).name === 'Fort' && u.hp < u.maxHp) {
      healed.push({ unit: u, amount: applyHeal(u, 3) });
    }
  }
  return healed;
}

export function sideAlive(units, side) {
  return units.some((u) => u.alive && u.side === side);
}

export { COLS, ROWS };
