// Ember Banner — game flow: screens, input, animation queue, phases.
// Rules live in combat.js / ai.js / map.js / units.js; drawing in render.js.
// ?shot=start|play|enemy|end&seed=1 stages a fixed scene for screenshots.
import { LEVELS, terrainAt } from './map.js';
import { createRoster, initiativeOrder, unitAt } from './units.js';
import {
  applyHeal, attackTargets, fortHealing, healTargets, key as tileKey,
  pathTo, previewAttack, reachableTiles, resolveAttack, sideAlive,
} from './combat.js';
import { chooseEnemyAction } from './ai.js';
import { createAudio } from './audio.js';
import { GRID, PANEL, createRenderer, tileCenter } from './render.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const state = {
  screen: 'title', // title | play | victory | defeat
  levelIndex: 0,
  levelCount: LEVELS.length,
  level: LEVELS[0],
  units: [],
  turn: 1,
  phase: 'player', // player | enemy
  selected: null,
  mode: 'select', // select (can move) | moved (must act or wait)
  preMove: null,
  reachable: null,
  targets: [],
  heals: [],
  hoverUnit: null,
  hoverPath: null,
  cursor: { x: 1, y: 3 },
  cursorTerrain: null,
  preview: null,
  message: '',
  log: [],
  floaters: [],
  particles: [],
  banner: null,
  anim: null,
  activeUnit: null,
  enemyQueue: [],
  pending: null,
  stats: { kills: 0, damageDealt: 0, damageTaken: 0, healing: 0 },
  time: 0,
  muted: false,
  buttons: [],
  endButtons: [],
};

function log(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
  statusEl.textContent = line;
}

function setMessage(line) {
  state.message = line;
  statusEl.textContent = line;
}

function showBanner(text, sub, color) {
  state.banner = { text, sub, color, t: 1.5, max: 1.5 };
}

function floater(unit, text, color, size = 24) {
  const c = tileCenter(unit.x, unit.y);
  state.floaters.push({
    x: c.x, y: c.y - 52, text, color, size, life: 1.15, vy: -42,
  });
}

function burst(unit, colors, count = 16, speed = 130) {
  const c = tileCenter(unit.x, unit.y);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x: c.x, y: c.y - 26,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 60,
      size: 2 + Math.random() * 3.6,
      color: colors[i % colors.length],
      life: 0.55 + Math.random() * 0.45,
      maxLife: 1,
    });
  }
}

// ---- setup -------------------------------------------------------------------

function newGame(levelIndex, screen = 'play') {
  state.levelIndex = levelIndex;
  state.level = LEVELS[levelIndex];
  state.units = createRoster(state.level);
  state.turn = 1;
  state.phase = 'player';
  state.screen = screen;
  state.selected = null;
  state.mode = 'select';
  state.preMove = null;
  state.reachable = null;
  state.targets = [];
  state.heals = [];
  state.preview = null;
  state.anim = null;
  state.activeUnit = null;
  state.enemyQueue = [];
  state.pending = null;
  state.floaters = [];
  state.particles = [];
  state.banner = null;
  state.stats = { kills: 0, damageDealt: 0, damageTaken: 0, healing: 0 };
  state.log = [];
  const first = state.units.find((u) => u.side === 'player');
  state.cursor = { x: first.x, y: first.y };
  updateHover(state.cursor.x, state.cursor.y);
  log(state.level.name + ' — battle joined!');
  setMessage('Click a hero to give orders.');
  refreshButtons();
}

function refreshButtons() {
  const y = PANEL.y + PANEL.h - 58;
  const inPlay = state.screen === 'play' && state.phase === 'player' && !state.anim;
  state.buttons = [
    { id: 'wait', label: '⏸ Wait', x: 778, y, w: 104, h: 44, enabled: inPlay && !!state.selected },
    { id: 'undo', label: '↩ Undo', x: 890, y, w: 104, h: 44, enabled: inPlay && state.mode === 'moved' },
    { id: 'end', label: 'End Turn ▶', x: 1002, y, w: 150, h: 44, primary: true, enabled: inPlay },
    { id: 'mute', label: state.muted ? '🔇' : '🔊', x: 1160, y, w: 62, h: 44, enabled: true },
  ];
  const hasNext = state.screen === 'victory' && state.levelIndex + 1 < LEVELS.length;
  state.endButtons = hasNext
    ? [
        { id: 'next', label: 'Next Level ▶', x: 470, y: 606, w: 210, h: 46, primary: true, enabled: true, fontSize: 18 },
        { id: 'again', label: 'Replay Level', x: 696, y: 606, w: 190, h: 46, enabled: true, fontSize: 18 },
      ]
    : [
        { id: 'again', label: state.screen === 'defeat' ? '↻ Try Again' : '↻ Play Again',
          x: 545, y: 606, w: 210, h: 46, primary: true, enabled: true, fontSize: 18 },
      ];
}

// ---- selection ---------------------------------------------------------------

function select(unit) {
  state.selected = unit;
  state.mode = 'select';
  state.preMove = null;
  refreshSelection();
  audio.select();
  setMessage(`${unit.name}: click a blue tile to move` +
    (state.targets.length ? ', or a red foe to attack now.' : '.'));
}

function clearSelection() {
  state.selected = null;
  state.mode = 'select';
  state.preMove = null;
  state.reachable = null;
  state.targets = [];
  state.heals = [];
  state.preview = null;
  state.hoverPath = null;
}

function refreshSelection() {
  const unit = state.selected;
  if (!unit) return;
  state.reachable = state.mode === 'select'
    ? reachableTiles(state.level, state.units, unit) : null;
  state.targets = attackTargets(state.units, unit);
  state.heals = healTargets(state.units, unit);
  updatePreview();
}

function updatePreview() {
  const unit = state.selected;
  const hover = state.hoverUnit;
  if (unit && hover && state.targets.includes(hover)) {
    state.preview = {
      attacker: unit, defender: hover,
      ...previewAttack(state.level, state.units, unit, unit.x, unit.y, hover),
    };
  } else {
    state.preview = null;
  }
}

function updateHover(x, y) {
  state.cursor = { x, y };
  state.cursorTerrain = terrainAt(state.level, x, y);
  state.hoverUnit = unitAt(state.units, x, y);
  state.hoverPath = null;
  if (state.selected && state.reachable) {
    const node = state.reachable.get(tileKey(x, y));
    if (node && node.cost > 0) state.hoverPath = pathTo(node);
  }
  updatePreview();
}

// ---- actions -------------------------------------------------------------------

function startMove(unit, node, onDone) {
  const path = pathTo(node);
  unit.x = node.x;
  unit.y = node.y;
  if (path.length > 1) {
    const last = path[path.length - 1];
    const prev = path[path.length - 2];
    if (last.x !== prev.x) unit.facing = last.x > prev.x ? 1 : -1;
  }
  audio.move();
  state.anim = {
    type: 'move', unit, path, seg: 0, t: 0,
    dur: Math.max(0.18, (path.length - 1) * 0.17),
    progress: 0, onDone,
  };
  refreshButtons();
}

function applyAttackEvents(attacker, defender) {
  const events = resolveAttack(state.level, state.units, attacker, defender);
  for (const ev of events) {
    if (ev.unit.side === 'enemy') {
      state.stats.damageDealt += ev.damage;
      if (ev.died) state.stats.kills += 1;
    } else {
      state.stats.damageTaken += ev.damage;
    }
    const label = ev.kind === 'counter' ? `↩ -${ev.damage}` : `-${ev.damage}`;
    floater(ev.unit, ev.died ? `${label} 💀` : label,
      ev.kind === 'counter' ? '#ffb09a' : ev.unit.side === 'enemy' ? '#ffe28a' : '#ff8a7a',
      ev.died ? 27 : 24);
    burst(ev.unit, attacker.aoe && ev.kind !== 'counter'
      ? ['#ff9a3c', '#ff5a3c', '#ffe28a'] : ['#e84a3a', '#ffb09a', '#f3e9d2'],
      ev.died ? 26 : 14);
    if (ev.died) {
      audio.death();
      log(`${ev.unit.name} has fallen!`);
    }
  }
  const main = events[0];
  log(`${attacker.name} hits ${defender.name} for ${main.damage}.` +
    (events.some((e) => e.kind === 'counter')
      ? ` Counterattack ${events.find((e) => e.kind === 'counter').damage}!` : ''));
  if (events.some((e) => e.kind === 'counter')) audio.counter();
  else audio.hurt();
}

function startAttack(attacker, defender, onDone) {
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  if (attacker.weapon === 'bow') audio.bow();
  else if (attacker.aoe) audio.magic();
  else audio.sword();
  const dx = Math.sign(defender.x - attacker.x);
  const dy = Math.sign(defender.y - attacker.y);
  state.anim = {
    type: 'attack', unit: attacker, target: defender,
    t: 0, dur: 0.68, progress: 0, applied: false,
    dirX: dx, dirY: dy,
    apply: () => applyAttackEvents(attacker, defender),
    onDone,
  };
  refreshButtons();
}

function startHeal(healer, ally, onDone) {
  healer.facing = ally.x >= healer.x ? 1 : -1;
  audio.heal();
  state.anim = {
    type: 'heal', unit: healer, target: ally,
    t: 0, dur: 0.62, progress: 0, applied: false,
    apply: () => {
      const healed = applyHeal(ally, healer.healPower);
      state.stats.healing += healed;
      floater(ally, `+${healed} ✚`, '#7ae89a', 25);
      burst(ally, ['#7ae89a', '#eaffef', '#57c84e'], 18, 90);
      log(`${healer.name} heals ${ally.name} for ${healed}.`);
    },
    onDone,
  };
  refreshButtons();
}

function checkEnd() {
  if (state.screen !== 'play') return true;
  if (!sideAlive(state.units, 'enemy')) {
    state.pending = {
      t: 0.85,
      fn: () => {
        state.screen = 'victory';
        clearSelection();
        audio.victory();
        log('Victory! All enemies defeated.');
        refreshButtons();
      },
    };
    return true;
  }
  if (!sideAlive(state.units, 'player')) {
    state.pending = {
      t: 0.85,
      fn: () => {
        state.screen = 'defeat';
        clearSelection();
        audio.defeat();
        log('Defeat — all heroes have fallen.');
        refreshButtons();
      },
    };
    return true;
  }
  return false;
}

function finishHero(unit) {
  unit.acted = true;
  clearSelection();
  if (checkEnd()) return;
  const remaining = state.units.filter(
    (u) => u.alive && u.side === 'player' && !u.acted);
  if (remaining.length === 0) {
    state.pending = { t: 0.55, fn: startEnemyPhase };
    setMessage('All heroes have acted — enemy phase…');
  } else {
    setMessage(`${remaining.length} hero${remaining.length > 1 ? 'es' : ''} still to act. Click one.`);
  }
  refreshButtons();
}

// ---- phases ----------------------------------------------------------------------

function applyFortHealing(side) {
  for (const { unit, amount } of fortHealing(state.level, state.units, side)) {
    floater(unit, `+${amount} 🏰`, '#7ae89a', 20);
    log(`${unit.name} recovers ${amount} HP in the fort.`);
  }
}

function startEnemyPhase() {
  if (state.screen !== 'play') return;
  clearSelection();
  state.phase = 'enemy';
  for (const u of state.units) if (u.side === 'enemy') u.acted = false;
  applyFortHealing('enemy');
  showBanner('ENEMY PHASE', 'The raiders strike back!', '#ff8a7a');
  audio.enemyPhase();
  log(`— Enemy phase, turn ${state.turn} —`);
  state.enemyQueue = initiativeOrder(state.units)
    .filter((u) => u.alive && u.side === 'enemy');
  state.pending = { t: 0.9, fn: nextEnemy };
  refreshButtons();
}

function nextEnemy() {
  if (state.screen !== 'play' || checkEnd()) return;
  const enemy = state.enemyQueue.find((u) => u.alive && !u.acted);
  if (!enemy) {
    startPlayerPhase();
    return;
  }
  state.activeUnit = enemy;
  updateHover(enemy.x, enemy.y);
  const action = chooseEnemyAction(state.level, state.units, enemy);
  const afterMove = () => {
    if (!enemy.alive || checkEnd()) return;
    if (action.target && action.target.alive) {
      setMessage(`${enemy.name} attacks ${action.target.name}!`);
      startAttack(enemy, action.target, () => {
        enemy.acted = true;
        state.activeUnit = null;
        if (!checkEnd()) state.pending = { t: 0.38, fn: nextEnemy };
        refreshButtons();
      });
    } else {
      enemy.acted = true;
      state.activeUnit = null;
      log(`${enemy.name} advances.`);
      state.pending = { t: 0.3, fn: nextEnemy };
      refreshButtons();
    }
  };
  if (action.path.length > 1) {
    const node = { x: action.dest.x, y: action.dest.y, parent: null };
    // Rebuild a parent chain from the AI's path for startMove.
    let chain = null;
    for (const p of action.path) chain = { x: p.x, y: p.y, parent: chain };
    node.parent = chain.parent;
    startMove(enemy, node, afterMove);
  } else {
    state.pending = { t: 0.28, fn: afterMove };
  }
  refreshButtons();
}

function startPlayerPhase() {
  state.phase = 'player';
  state.turn += 1;
  state.activeUnit = null;
  for (const u of state.units) if (u.side === 'player') u.acted = false;
  applyFortHealing('player');
  showBanner(`TURN ${state.turn}`, 'Your phase — give your orders!', '#7ac8ff');
  audio.phase();
  log(`— Your phase, turn ${state.turn} —`);
  setMessage('Click a hero to give orders.');
  refreshButtons();
}

// ---- player input ------------------------------------------------------------------

function heroAttack(target) {
  const unit = state.selected;
  clearSelection();
  startAttack(unit, target, () => finishHero(unit));
}

function heroHeal(ally) {
  const unit = state.selected;
  clearSelection();
  startHeal(unit, ally, () => finishHero(unit));
}

function handleTileClick(x, y) {
  if (state.screen !== 'play' || state.phase !== 'player' || state.anim || state.pending) return;
  updateHover(x, y);
  const unit = unitAt(state.units, x, y);
  const selected = state.selected;

  if (selected) {
    if (unit && state.targets.includes(unit)) { heroAttack(unit); return; }
    if (unit && state.heals.includes(unit)) { heroHeal(unit); return; }
    if (unit === selected) {
      if (state.mode === 'moved') {
        log(`${selected.name} waits.`);
        finishHero(selected);
      } else {
        setMessage(`${selected.name} holds position — click a blue tile, red foe, or Wait.`);
      }
      return;
    }
    if (state.mode === 'select' && state.reachable) {
      const node = state.reachable.get(tileKey(x, y));
      if (node && node.cost > 0) {
        state.preMove = { x: selected.x, y: selected.y };
        state.reachable = null;
        state.hoverPath = null;
        startMove(selected, node, () => {
          state.mode = 'moved';
          refreshSelection();
          setMessage(state.targets.length
            ? `${selected.name} moved — click a red foe to attack, or Wait.`
            : state.heals.length
              ? `${selected.name} moved — click a green ally to heal, or Wait.`
              : `${selected.name} moved — no target in range. Wait, or Undo.`);
          refreshButtons();
        });
        return;
      }
    }
    if (unit && unit.side === 'player' && !unit.acted && state.mode === 'select') {
      select(unit);
      return;
    }
    audio.error();
    setMessage(unit
      ? `${unit.name} is out of reach. Blue = move, red = attack range.`
      : 'That tile is out of reach. Blue tiles are movement.');
    return;
  }

  if (unit && unit.side === 'player') {
    if (unit.acted) {
      audio.error();
      setMessage(`${unit.name} has already acted this turn.`);
    } else {
      select(unit);
    }
  } else if (unit) {
    setMessage(`${unit.name} — ${unit.hp}/${unit.maxHp} HP. Select a hero to fight back!`);
  } else {
    const terr = terrainAt(state.level, x, y);
    setMessage(`${terr.name}: ${terr.blurb}`);
  }
  refreshButtons();
}

function handleButton(id) {
  audio.unlock();
  if (id === 'mute') {
    state.muted = audio.toggleMute();
    refreshButtons();
    return;
  }
  if (state.screen === 'victory' || state.screen === 'defeat') {
    if (id === 'next') {
      newGame(state.levelIndex + 1);
      showBanner('YOUR PHASE', state.level.objective, '#7ac8ff');
      audio.phase();
    } else if (id === 'again') {
      newGame(state.levelIndex);
      showBanner('YOUR PHASE', state.level.objective, '#7ac8ff');
      audio.phase();
    }
    return;
  }
  if (state.screen !== 'play' || state.phase !== 'player' || state.anim) return;
  if (id === 'wait' && state.selected) {
    log(`${state.selected.name} waits.`);
    finishHero(state.selected);
  } else if (id === 'undo' && state.selected && state.mode === 'moved' && state.preMove) {
    const unit = state.selected;
    unit.x = state.preMove.x;
    unit.y = state.preMove.y;
    unit.px = unit.x;
    unit.py = unit.y;
    state.mode = 'select';
    state.preMove = null;
    refreshSelection();
    setMessage(`${unit.name} steps back. Choose again.`);
    audio.select();
    refreshButtons();
  } else if (id === 'end') {
    if (state.selected) state.selected.acted = true;
    clearSelection();
    log('You end your turn.');
    startEnemyPhase();
  }
}

function tileFromLogical(p) {
  const x = Math.floor((p.x - GRID.x) / GRID.tile);
  const y = Math.floor((p.y - GRID.y) / GRID.tile);
  if (x < 0 || y < 0 || x >= 10 || y >= 8) return null;
  return { x, y };
}

function buttonAt(buttons, p) {
  return buttons.find((b) => b.enabled &&
    p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) || null;
}

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  const p = renderer.toLogical(event);
  if (state.screen === 'title') {
    state.screen = 'play';
    showBanner('YOUR PHASE', state.level.objective, '#7ac8ff');
    audio.phase();
    refreshButtons();
    return;
  }
  if (state.screen === 'victory' || state.screen === 'defeat') {
    const b = buttonAt(state.endButtons, p);
    if (b) handleButton(b.id);
    return;
  }
  const b = buttonAt(state.buttons, p);
  if (b) { handleButton(b.id); return; }
  const tile = tileFromLogical(p);
  if (tile) handleTileClick(tile.x, tile.y);
});

canvas.addEventListener('pointermove', (event) => {
  if (state.screen !== 'play') return;
  const p = renderer.toLogical(event);
  const tile = tileFromLogical(p);
  if (tile && (tile.x !== state.cursor.x || tile.y !== state.cursor.y)) {
    updateHover(tile.x, tile.y);
  }
});

window.addEventListener('keydown', (event) => {
  const code = event.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
    event.preventDefault();
  }
  audio.unlock();
  if (code === 'KeyM') { handleButton('mute'); return; }
  if (state.screen === 'title') {
    if (code === 'Enter' || code === 'Space') {
      state.screen = 'play';
      showBanner('YOUR PHASE', state.level.objective, '#7ac8ff');
      audio.phase();
      refreshButtons();
    }
    return;
  }
  if (state.screen === 'victory' || state.screen === 'defeat') {
    if (code === 'KeyN' && state.screen === 'victory' &&
        state.levelIndex + 1 < LEVELS.length) handleButton('next');
    else if (code === 'Enter' || code === 'Space' || code === 'KeyR') handleButton('again');
    return;
  }
  const dirs = {
    ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
    ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  };
  if (dirs[code]) {
    const [dx, dy] = dirs[code];
    updateHover(
      Math.max(0, Math.min(9, state.cursor.x + dx)),
      Math.max(0, Math.min(7, state.cursor.y + dy)));
  } else if (code === 'Enter' || code === 'Space') {
    handleTileClick(state.cursor.x, state.cursor.y);
  } else if (code === 'Tab') {
    if (state.phase === 'player' && !state.anim && state.mode === 'select') {
      const ready = state.units.filter((u) => u.alive && u.side === 'player' && !u.acted);
      if (ready.length) {
        const idx = ready.indexOf(state.selected);
        const next = ready[(idx + 1) % ready.length];
        select(next);
        updateHover(next.x, next.y);
      }
    }
  } else if (code === 'KeyE') {
    handleButton('end');
  } else if (code === 'Escape') {
    if (state.mode === 'moved') handleButton('undo');
    else if (state.selected) {
      clearSelection();
      setMessage('Click a hero to give orders.');
      refreshButtons();
    }
  } else if (code === 'KeyR') {
    newGame(state.levelIndex);
    showBanner('YOUR PHASE', state.level.objective, '#7ac8ff');
  }
});

// ---- simulation tick -----------------------------------------------------------------

function tick(dt) {
  state.time += dt;

  if (state.banner) {
    state.banner.t -= dt;
    if (state.banner.t <= 0) state.banner = null;
  }
  for (const unit of state.units) {
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt);
    if (!unit.alive && unit.deathT < 1) unit.deathT = Math.min(1, unit.deathT + dt * 1.6);
  }
  state.floaters = state.floaters.filter((f) => {
    f.life -= dt;
    f.y += f.vy * dt;
    f.vy *= 0.92;
    return f.life > 0;
  });
  state.particles = state.particles.filter((p) => {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    return p.life > 0;
  });

  if (state.anim) {
    const anim = state.anim;
    anim.t += dt;
    anim.progress = Math.min(1, anim.t / anim.dur);
    if (anim.type === 'move') {
      const path = anim.path;
      const total = path.length - 1;
      const pos = anim.progress * total;
      const seg = Math.min(total - 1, Math.floor(pos));
      const frac = pos - seg;
      const a = path[seg];
      const b = path[seg + 1];
      anim.unit.px = a.x + (b.x - a.x) * frac;
      anim.unit.py = a.y + (b.y - a.y) * frac - Math.sin(frac * Math.PI) * 0.06;
      if (b.x !== a.x) anim.unit.facing = b.x > a.x ? 1 : -1;
      if (seg !== anim.seg) {
        anim.seg = seg;
        audio.step();
      }
    } else if ((anim.type === 'attack' || anim.type === 'heal') &&
               !anim.applied && anim.progress >= 0.55) {
      anim.applied = true;
      anim.apply();
    }
    if (anim.progress >= 1) {
      const done = anim.onDone;
      if (anim.type === 'move') {
        anim.unit.px = anim.unit.x;
        anim.unit.py = anim.unit.y;
      }
      state.anim = null;
      refreshButtons();
      if (done) done();
    }
  } else if (state.pending) {
    state.pending.t -= dt;
    if (state.pending.t <= 0) {
      const fn = state.pending.fn;
      state.pending = null;
      fn();
    }
  }
}

// ---- screenshot staging ------------------------------------------------------------------

function place(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp !== undefined) unit.hp = hp;
}
function byKind(kind) {
  return state.units.find((u) => u.kind === kind);
}

function stageShot(name) {
  newGame(0, 'play');
  state.time = 2.4;
  if (name === 'start') {
    state.screen = 'title';
    state.time = 1.3;
  } else if (name === 'play') {
    state.turn = 3;
    place(byKind('knight'), 3, 3, 30);
    byKind('knight').acted = true;
    place(byKind('archer'), 4, 2, 25);
    place(byKind('mage'), 2, 5, 19);
    place(byKind('healer'), 2, 6, 25);
    place(byKind('spear'), 7, 2, 17);
    place(byKind('brute'), 8, 3, 29);
    place(byKind('darkarcher'), 9, 1, 21);
    place(byKind('warlock'), 9, 5, 15);
    place(byKind('wolf'), 6, 6, 12);
    state.log = [
      'Ser Branna hits Spearman Vex for 9.',
      'War Wolf bites Odo for 10.',
      'Sister Pell heals Ser Branna for 6.',
      '— Your phase, turn 3 —',
    ];
    state.selected = byKind('archer');
    state.mode = 'select';
    refreshSelection();
    updateHover(7, 2);
    setMessage('Wren the Archer: blue = move, red = in range 2-3.');
  } else if (name === 'enemy') {
    state.turn = 3;
    state.phase = 'enemy';
    place(byKind('knight'), 5, 3, 21);
    place(byKind('archer'), 0, 2, 18);
    place(byKind('mage'), 3, 5, 19);
    place(byKind('healer'), 3, 6, 25);
    place(byKind('brute'), 6, 3, 27);
    place(byKind('spear'), 7, 4, 17);
    place(byKind('darkarcher'), 9, 1, 20);
    place(byKind('warlock'), 8, 5, 15);
    place(byKind('wolf'), 6, 6, 12);
    for (const u of state.units) if (u.side === 'player') u.acted = true;
    const brute = byKind('brute');
    const knight = byKind('knight');
    knight.flash = 0.3;
    state.activeUnit = brute;
    state.anim = {
      type: 'attack', unit: brute, target: knight,
      t: 0.3, dur: 0.68, progress: 0.44, applied: false, dirX: -1, dirY: 0,
    };
    state.banner = { text: 'ENEMY PHASE', sub: 'The raiders strike back!', color: '#ff8a7a', t: 1.1, max: 1.5 };
    state.log = [
      'Wren hits Spearman Vex for 8.',
      'Odo\'s fireball splashes War Wolf for 6.',
      '— Enemy phase, turn 3 —',
      'Ghor the Brute attacks Ser Branna!',
    ];
    floater(knight, '-7', '#ff8a7a', 27);
    burst(knight, ['#e84a3a', '#ffb09a', '#f3e9d2'], 12);
    updateHover(6, 3);
    setMessage('Ghor the Brute attacks Ser Branna!');
  } else if (name === 'end') {
    state.screen = 'victory';
    state.turn = 6;
    place(byKind('knight'), 7, 3, 24);
    place(byKind('archer'), 6, 2, 18);
    place(byKind('mage'), 5, 5, 15);
    place(byKind('healer'), 5, 6, 25);
    for (const u of state.units) {
      if (u.side === 'enemy') {
        u.hp = 0;
        u.alive = false;
        u.deathT = 1;
        u.acted = true;
      }
    }
    state.stats = { kills: 5, damageDealt: 118, damageTaken: 43, healing: 19 };
    state.log = [
      'Wren hits Warlock Malach for 10.',
      'Warlock Malach has fallen!',
      'Victory! All enemies defeated.',
    ];
    updateHover(7, 3);
    setMessage('Victory!');
  }
  refreshButtons();
}

// ---- boot ----------------------------------------------------------------------------------

newGame(0, 'title');
window.__ember = { state, newGame, handleTileClick, handleButton, tick };

if (shot) {
  stageShot(shot);
  let painted = 0;
  const paint = () => {
    renderer.draw(state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tick(dt);
    renderer.draw(state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
