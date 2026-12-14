// Ember Banner — enemy AI.
// Each enemy scores every (destination tile, target) pair it can reach this
// turn and picks the best: kills first, then damage into the weakest hero,
// preferring defensive terrain and avoiding suicidal counterattacks.
// With nothing in reach it advances toward the nearest hero.
import { manhattan, terrainAt } from './map.js';
import {
  attackTargets, key, pathTo, previewAttack, reachableTiles,
} from './combat.js';

/**
 * Decide one enemy's action.
 * Returns { dest:{x,y}, path:[{x,y}...], target: unit|null }.
 */
export function chooseEnemyAction(level, units, enemy) {
  const reach = reachableTiles(level, units, enemy);
  const heroes = units.filter((u) => u.alive && u.side === 'player');
  let best = null;

  for (const node of reach.values()) {
    const terrain = terrainAt(level, node.x, node.y);
    const targets = attackTargets(units, enemy, node.x, node.y);
    for (const target of targets) {
      const preview = previewAttack(level, units, enemy, node.x, node.y, target);
      let score = preview.damage * 10;
      // Finishing a hero off is worth far more than raw damage.
      if (preview.kills) score += 500 + target.maxHp;
      // Focus fire: prefer targets already wounded (lowest HP fraction).
      score += (1 - target.hp / target.maxHp) * 60;
      // Healers and mages are force multipliers — hunt them.
      if (target.kind === 'healer') score += 45;
      if (target.kind === 'mage') score += 30;
      if (target.kind === 'archer') score += 20;
      // Splash value for the warlock.
      for (const s of preview.splash) score += s.damage * 7 + (s.damage >= s.unit.hp ? 300 : 0);
      // Standing somewhere safe afterwards matters.
      score += terrain.defense * 9;
      // A counterattack that kills us is usually a bad trade...
      if (preview.counter) {
        score -= preview.counter.damage * 6;
        if (preview.counter.kills && !preview.kills) score -= 260;
      }
      // Slight preference for not wasting movement.
      score -= node.cost * 0.5;
      if (!best || score > best.score) {
        best = { score, dest: { x: node.x, y: node.y }, path: pathTo(node), target };
      }
    }
  }
  if (best) return best;

  // Nothing attackable: advance toward the nearest (then weakest) hero,
  // ending on the reachable tile that gets closest, favouring cover.
  let advance = null;
  for (const node of reach.values()) {
    let nearest = Infinity;
    for (const hero of heroes) {
      nearest = Math.min(nearest, manhattan(node.x, node.y, hero.x, hero.y));
    }
    const terrain = terrainAt(level, node.x, node.y);
    // Archers/warlocks stop at their preferred range instead of hugging.
    const idealGap = enemy.rangeMin > 1 ? enemy.rangeMax : 1;
    const gapPenalty = Math.abs(nearest - idealGap) * 10;
    const score = -gapPenalty + terrain.defense * 4 - node.cost * 0.4;
    if (!advance || score > advance.score) {
      advance = { score, dest: { x: node.x, y: node.y }, path: pathTo(node), target: null };
    }
  }
  return advance || { dest: { x: enemy.x, y: enemy.y }, path: [{ x: enemy.x, y: enemy.y }], target: null };
}

/**
 * A greedy hero autopilot, used by the headless balance test (and available
 * as a hint engine): heal if someone is badly hurt, else take the best
 * kill/damage trade, else advance. Returns the same shape as the AI above,
 * plus an optional healTarget.
 */
export function chooseHeroAction(level, units, hero) {
  const reach = reachableTiles(level, units, hero);
  const foes = units.filter((u) => u.alive && u.side === 'enemy');

  if (hero.healPower) {
    const wounded = units
      .filter((u) => u.alive && u.side === 'player' && u.hp <= u.maxHp - 7)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    for (const ally of wounded) {
      for (const node of reach.values()) {
        const d = ally === hero ? 0 : manhattan(node.x, node.y, ally.x, ally.y);
        if (d <= 2) {
          return { dest: { x: node.x, y: node.y }, path: pathTo(node), target: null, healTarget: ally };
        }
      }
    }
  }

  let best = null;
  for (const node of reach.values()) {
    const terrain = terrainAt(level, node.x, node.y);
    for (const target of attackTargets(units, hero, node.x, node.y)) {
      const preview = previewAttack(level, units, hero, node.x, node.y, target);
      let score = preview.damage * 10 + (preview.kills ? 500 : 0);
      score += (1 - target.hp / target.maxHp) * 60;
      for (const s of preview.splash) score += s.damage * 7 + (s.damage >= s.unit.hp ? 300 : 0);
      score += terrain.defense * 8;
      if (preview.counter) {
        score -= preview.counter.damage * 7;
        if (preview.counter.kills && !preview.kills) score -= 320;
      }
      // Archers strongly prefer to end far from melee enemies.
      if (hero.rangeMin > 1) {
        const nearestFoe = Math.min(...foes.map((f) => manhattan(node.x, node.y, f.x, f.y)));
        score += Math.min(nearestFoe, 4) * 6;
      }
      // Threat awareness: every foe that could reach this tile next phase
      // will focus-fire it. The knight shrugs it off; squishies must not.
      const threat = foes.filter((f) => f !== target || !preview.kills)
        .filter((f) => manhattan(node.x, node.y, f.x, f.y) <= f.move + f.rangeMax)
        .length;
      score -= threat * (hero.kind === 'knight' ? 5 : 15);
      if (!best || score > best.score) {
        best = { score, dest: { x: node.x, y: node.y }, path: pathTo(node), target, healTarget: null };
      }
    }
  }
  if (best) return best;

  let advance = null;
  for (const node of reach.values()) {
    const nearest = Math.min(...foes.map((f) => manhattan(node.x, node.y, f.x, f.y)));
    const idealGap = hero.rangeMin > 1 ? hero.rangeMax : 1;
    const score = -Math.abs(nearest - idealGap) * 10 +
      terrainAt(level, node.x, node.y).defense * 4;
    if (!advance || score > advance.score) {
      advance = { score, dest: { x: node.x, y: node.y }, path: pathTo(node), target: null, healTarget: null };
    }
  }
  return advance;
}

export { key };
