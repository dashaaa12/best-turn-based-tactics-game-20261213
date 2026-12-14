// Ember Banner — all drawing. A 1280x800 logical canvas scaled to fit the
// window: initiative bar on top, the 10x8 battlefield left, command panel
// right, controls strip below. Units are little hand-drawn figures per class.
import { COLS, ROWS, terrainKeyAt, tileHash } from './map.js';
import { initiativeOrder } from './units.js';

export const VIEW = { width: 1280, height: 800 };
export const GRID = { x: 36, y: 104, tile: 70 };
export const PANEL = { x: 756, y: 104, w: 488, h: 560 };

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

const INK = '#f3e9d2';
const MUTED = '#b8a888';
const GOLD = '#e8b64c';
const HERO_BLUE = '#3f8fd2';
const FOE_RED = '#d24a3f';

const CLASS_STYLE = {
  knight:     { cloth: '#2e5f8a', trim: '#c9d6e2', skin: '#e8b88a', hair: '#5a3a22', accent: GOLD },
  archer:     { cloth: '#2f6b3c', trim: '#8a5a33', skin: '#d99e6a', hair: '#2e1c10', accent: '#a8d46a' },
  mage:       { cloth: '#5b3a8a', trim: '#2e1c4d', skin: '#eec39a', hair: '#d8d3c8', accent: '#ff9a3c' },
  healer:     { cloth: '#e8e2d2', trim: '#b03a3a', skin: '#8a5a3c', hair: '#1c1410', accent: '#e85a5a' },
  brute:      { cloth: '#6b2e24', trim: '#3a3a40', skin: '#7a9a5a', hair: '#141414', accent: '#c94a3a' },
  spear:      { cloth: '#5a3a3a', trim: '#8a8f96', skin: '#d99e6a', hair: '#241812', accent: '#c94a3a' },
  raider:     { cloth: '#3a3f4a', trim: '#14161c', skin: '#c98a5a', hair: '#0e0e12', accent: '#e8b64c' },
  darkarcher: { cloth: '#33243f', trim: '#14101c', skin: '#cbb8d8', hair: '#e8e4f0', accent: '#9a6ad4' },
  warlock:    { cloth: '#4a1e2e', trim: '#1c0a12', skin: '#d8b89a', hair: '#8a8a92', accent: '#ff5a3c' },
  wolf:       { cloth: '#4a4a52', trim: '#2a2a30', skin: '#6a6a72', hair: '#2a2a30', accent: '#d24a3f' },
};

export function tileCenter(x, y) {
  return { x: GRID.x + (x + 0.5) * GRID.tile, y: GRID.y + (y + 0.5) * GRID.tile };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  /** Convert a pointer event to logical 1280x800 coordinates. */
  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function text(str, x, y, size, color = INK, align = 'left', weight = 600, font = FONT) {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function panelBox(x, y, w, h, fill = 'rgba(32,24,18,0.92)', stroke = '#6b5233') {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    roundRect(x, y, w, h, 12);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
    roundRect(x, y, w, h, 12);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
    roundRect(x + 5, y + 5, w - 10, h - 10, 9);
    ctx.strokeStyle = 'rgba(232,182,76,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // ---- terrain -----------------------------------------------------------

  function drawTile(state, x, y) {
    const t = GRID.tile;
    const px = GRID.x + x * t;
    const py = GRID.y + y * t;
    const kind = terrainKeyAt(state.level, x, y);
    const checker = (x + y) % 2 === 0;

    if (kind === 'water') {
      const grad = ctx.createLinearGradient(px, py, px, py + t);
      grad.addColorStop(0, '#2a6a9a');
      grad.addColorStop(1, '#1c4a72');
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, t, t);
      ctx.strokeStyle = 'rgba(180,225,255,0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const wy = py + 14 + i * 20 + Math.sin(state.time * 2 + x * 1.7 + i * 2.1) * 3;
        ctx.beginPath();
        for (let s = 0; s <= 4; s++) {
          const wx = px + 6 + s * 15;
          const yy = wy + Math.sin(state.time * 3 + s * 1.6 + y) * 2.5;
          if (s === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
        }
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = checker ? '#5d7d3a' : '#547236';
      if (kind === 'hill') ctx.fillStyle = checker ? '#7d7a45' : '#716e3e';
      if (kind === 'fort') ctx.fillStyle = '#8a7a5e';
      ctx.fillRect(px, py, t, t);
      ctx.strokeStyle = 'rgba(38,58,24,0.5)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) {
        const gx = px + 6 + tileHash(x, y, i) * (t - 12);
        const gy = py + 10 + tileHash(x, y, i + 20) * (t - 16);
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx - 2, gy - 6);
        ctx.moveTo(gx + 3, gy);
        ctx.lineTo(gx + 5, gy - 7);
        ctx.stroke();
      }
      if (tileHash(x, y, 77) > 0.72 && kind === 'grass') {
        ctx.fillStyle = '#e8d46a';
        const fx = px + 12 + tileHash(x, y, 78) * 44;
        const fy = py + 12 + tileHash(x, y, 79) * 44;
        for (let p = 0; p < 5; p++) {
          ctx.beginPath();
          ctx.arc(fx + Math.cos(p * 1.256) * 3.4, fy + Math.sin(p * 1.256) * 3.4, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#c97a2e';
        ctx.beginPath(); ctx.arc(fx, fy, 2, 0, Math.PI * 2); ctx.fill();
      }
    }

    if (kind === 'forest') {
      const trees = [[20, 44, 17], [46, 38, 20], [34, 56, 14]];
      for (const [ox, oy, r] of trees) {
        ctx.fillStyle = '#5a3d22';
        ctx.fillRect(px + ox - 2.5, py + oy - 4, 5, 12);
        ctx.fillStyle = '#2c5426';
        ctx.beginPath(); ctx.arc(px + ox, py + oy - r * 0.55, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#38682f';
        ctx.beginPath(); ctx.arc(px + ox - r * 0.35, py + oy - r * 0.85, r * 0.68, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(140,200,100,0.5)';
        ctx.beginPath(); ctx.arc(px + ox - r * 0.4, py + oy - r * 1.05, r * 0.3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (kind === 'hill') {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath(); ctx.ellipse(px + t / 2, py + t - 12, 27, 8, 0, 0, Math.PI * 2); ctx.fill();
      const grad = ctx.createLinearGradient(px, py + 8, px, py + t);
      grad.addColorStop(0, '#a39a63');
      grad.addColorStop(1, '#6e683c');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(px + 7, py + t - 10);
      ctx.quadraticCurveTo(px + t / 2, py - 6, px + t - 7, py + t - 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,64,34,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + 22, py + 38); ctx.lineTo(px + 34, py + 24); ctx.lineTo(px + 46, py + 36);
      ctx.stroke();
      ctx.strokeStyle = '#4a3520';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(px + t / 2, py + 20); ctx.lineTo(px + t / 2, py + 4); ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(px + t / 2, py + 4); ctx.lineTo(px + t / 2 + 12, py + 8); ctx.lineTo(px + t / 2, py + 12);
      ctx.closePath(); ctx.fill();
    } else if (kind === 'fort') {
      ctx.fillStyle = '#9a8a6e';
      ctx.fillRect(px + 4, py + 4, t - 8, t - 8);
      ctx.strokeStyle = 'rgba(80,66,46,0.8)';
      ctx.lineWidth = 1.6;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(px + 4, py + 4 + i * 15.5); ctx.lineTo(px + t - 4, py + 4 + i * 15.5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px + 4 + i * 15.5, py + 4); ctx.lineTo(px + 4 + i * 15.5, py + t - 4); ctx.stroke();
      }
      ctx.fillStyle = '#7a6a52';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(px + 4 + i * 16.5, py + 1, 10, 8);
        ctx.fillRect(px + 4 + i * 16.5, py + t - 9, 10, 8);
      }
      ctx.fillStyle = '#6b5a42';
      ctx.fillRect(px + 1, py + 12, 8, t - 24);
      ctx.fillRect(px + t - 9, py + 12, 8, t - 24);
      ctx.strokeStyle = '#3d2c18';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(px + t / 2, py + 30); ctx.lineTo(px + t / 2, py + 6); ctx.stroke();
      ctx.fillStyle = '#b03a2e';
      ctx.beginPath();
      ctx.moveTo(px + t / 2, py + 6); ctx.lineTo(px + t / 2 + 16, py + 11);
      ctx.lineTo(px + t / 2, py + 17); ctx.closePath(); ctx.fill();
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.arc(px + t / 2 + 5, py + 11.5, 2.6, 0, Math.PI * 2); ctx.fill();
    }

    ctx.strokeStyle = 'rgba(20,26,14,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
  }

  function drawHighlights(state) {
    const t = GRID.tile;
    const pulse = 0.55 + Math.sin(state.time * 5) * 0.16;
    if (state.reachable && state.selected) {
      for (const node of state.reachable.values()) {
        if (node.x === state.selected.x && node.y === state.selected.y) continue;
        const px = GRID.x + node.x * t;
        const py = GRID.y + node.y * t;
        ctx.fillStyle = `rgba(70,150,255,${pulse * 0.55})`;
        ctx.fillRect(px + 2, py + 2, t - 4, t - 4);
        ctx.strokeStyle = 'rgba(160,205,255,0.9)';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 3, py + 3, t - 6, t - 6);
        ctx.fillStyle = 'rgba(220,240,255,0.95)';
        ctx.beginPath();
        ctx.arc(px + t / 2, py + t / 2, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (state.hoverPath && state.hoverPath.length > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 3.4;
      ctx.setLineDash([2, 7]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      state.hoverPath.forEach((p, i) => {
        const c = tileCenter(p.x, p.y);
        if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const target of state.targets || []) {
      const px = GRID.x + target.x * t;
      const py = GRID.y + target.y * t;
      ctx.fillStyle = `rgba(230,50,40,${pulse * 0.5})`;
      ctx.fillRect(px + 2, py + 2, t - 4, t - 4);
      ctx.strokeStyle = '#ff6a5a';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 3, py + 3, t - 6, t - 6);
      ctx.strokeStyle = '#ffd8d2';
      ctx.lineWidth = 3;
      const c = 13;
      for (const [cx, cy, sx, sy] of [[px + 5, py + 5, 1, 1], [px + t - 5, py + 5, -1, 1],
                                      [px + 5, py + t - 5, 1, -1], [px + t - 5, py + t - 5, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * c);
        ctx.stroke();
      }
    }
    for (const target of state.heals || []) {
      const px = GRID.x + target.x * t;
      const py = GRID.y + target.y * t;
      ctx.fillStyle = `rgba(70,210,110,${pulse * 0.45})`;
      ctx.fillRect(px + 2, py + 2, t - 4, t - 4);
      ctx.strokeStyle = '#7ae89a';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 3, py + 3, t - 6, t - 6);
      ctx.fillStyle = '#eaffef';
      const cx = px + t / 2;
      const cy = py + 13;
      ctx.fillRect(cx - 2.5, cy - 7, 5, 14);
      ctx.fillRect(cx - 7, cy - 2.5, 14, 5);
    }
    if (state.cursor && state.screen === 'play') {
      const px = GRID.x + state.cursor.x * t;
      const py = GRID.y + state.cursor.y * t;
      ctx.strokeStyle = 'rgba(255,240,200,0.95)';
      ctx.lineWidth = 2.6;
      const c = 15;
      for (const [cx, cy, sx, sy] of [[px + 1, py + 1, 1, 1], [px + t - 1, py + 1, -1, 1],
                                      [px + 1, py + t - 1, 1, -1], [px + t - 1, py + t - 1, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * c);
        ctx.stroke();
      }
    }
  }

  // ---- unit figures --------------------------------------------------------

  function drawFigure(unit, cx, cy, s, opts = {}) {
    const st = CLASS_STYLE[unit.kind];
    const f = unit.facing || 1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s * f, s);
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    const bob = opts.still ? 0 : Math.sin((opts.time || 0) * 3 + unit.bobSeed) * 1.1;
    ctx.translate(0, bob);

    if (unit.kind === 'wolf') {
      ctx.fillStyle = st.cloth;
      ctx.beginPath(); ctx.ellipse(-1, -13, 17, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = st.trim;
      ctx.beginPath(); ctx.ellipse(-3, -17, 13, 6, -0.15, 0, Math.PI * 2); ctx.fill();
      for (const lx of [-13, -7, 8, 14]) {
        ctx.fillStyle = st.trim;
        ctx.fillRect(lx - 2.2, -11, 4.4, 11);
      }
      ctx.fillStyle = st.cloth;
      ctx.beginPath(); ctx.ellipse(16, -18, 8.5, 6.5, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(20, -16); ctx.lineTo(29, -13); ctx.lineTo(20, -11); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(25, -13.4); ctx.lineTo(27, -13.2); ctx.lineTo(25.6, -10.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = st.cloth;
      ctx.beginPath(); ctx.moveTo(11, -23); ctx.lineTo(13, -29); ctx.lineTo(16, -23); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = st.cloth; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-17, -16); ctx.quadraticCurveTo(-25, -22, -23, -30); ctx.stroke();
      ctx.fillStyle = '#e84a3a';
      ctx.beginPath(); ctx.arc(18.5, -19.5, 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a2e24'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(9, -23); ctx.lineTo(12, -12); ctx.stroke();
      ctx.restore();
      return;
    }

    const bulky = unit.kind === 'brute' ? 1.22 : 1;
    ctx.fillStyle = st.trim;
    ctx.beginPath();
    ctx.moveTo(-11 * bulky, 0);
    ctx.quadraticCurveTo(-13 * bulky, -20, -8 * bulky, -30);
    ctx.lineTo(9 * bulky, -30);
    ctx.quadraticCurveTo(13 * bulky, -18, 11 * bulky, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = st.cloth;
    roundRect(-9.5 * bulky, -40, 19 * bulky, 22, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(-9.5 * bulky, -22, 19 * bulky, 3.4);
    ctx.fillStyle = st.accent;
    ctx.fillRect(-2.4, -22.4, 4.8, 4.2);
    if (unit.kind === 'knight' || unit.kind === 'spear' || unit.kind === 'brute') {
      ctx.fillStyle = 'rgba(220,230,240,0.85)';
      roundRect(-7 * bulky, -39, 14 * bulky, 9, 4);
      ctx.fill();
      ctx.fillStyle = st.accent;
      ctx.beginPath(); ctx.arc(0, -34.5, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    if (unit.kind === 'healer') {
      ctx.fillStyle = '#c03a3a';
      ctx.fillRect(-1.8, -38, 3.6, 11);
      ctx.fillRect(-5.5, -34.4, 11, 3.6);
    }
    ctx.strokeStyle = st.cloth;
    ctx.lineWidth = 6.4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8 * bulky, -36); ctx.lineTo(-13 * bulky, -24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8 * bulky, -36); ctx.lineTo(13 * bulky, -26); ctx.stroke();
    ctx.fillStyle = st.skin;
    ctx.beginPath(); ctx.arc(-13 * bulky, -23, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(13 * bulky, -25, 3.4, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = st.skin;
    ctx.beginPath(); ctx.arc(0, -47, 8.6 * bulky, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#241812';
    ctx.beginPath(); ctx.arc(3.4, -47.6, 1.25, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(7.2, -47.6, 1.1, 0, Math.PI * 2); ctx.fill();

    if (unit.kind === 'knight') {
      ctx.fillStyle = '#b9c7d4';
      ctx.beginPath(); ctx.arc(0, -48.5, 9.4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.fillRect(-9.4, -49, 18.8, 3);
      ctx.fillStyle = '#3f8fd2';
      ctx.beginPath();
      ctx.moveTo(-2, -57); ctx.quadraticCurveTo(-13, -60, -15, -50);
      ctx.quadraticCurveTo(-8, -53, -2, -52); ctx.closePath(); ctx.fill();
    } else if (unit.kind === 'archer' || unit.kind === 'darkarcher') {
      ctx.fillStyle = st.trim;
      ctx.beginPath(); ctx.arc(-0.6, -47.5, 10.2, Math.PI * 0.8, Math.PI * 2.12); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-10.5, -46); ctx.lineTo(-13, -32); ctx.lineTo(-5, -36); ctx.closePath(); ctx.fill();
      ctx.fillStyle = st.hair;
      ctx.beginPath(); ctx.arc(2.5, -53, 5.4, Math.PI, Math.PI * 2); ctx.fill();
    } else if (unit.kind === 'mage' || unit.kind === 'warlock') {
      ctx.fillStyle = st.trim;
      ctx.beginPath();
      ctx.moveTo(-10, -52); ctx.quadraticCurveTo(0, -58, 4, -74);
      ctx.quadraticCurveTo(9, -60, 11, -52); ctx.closePath(); ctx.fill();
      ctx.fillRect(-12, -53.5, 24, 3.6);
      ctx.fillStyle = st.accent;
      ctx.beginPath(); ctx.arc(4, -74, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = st.hair;
      ctx.beginPath();
      ctx.moveTo(-4, -43); ctx.quadraticCurveTo(2, -34, 7, -43);
      ctx.quadraticCurveTo(2, -39, -4, -43); ctx.fill();
    } else if (unit.kind === 'healer') {
      ctx.fillStyle = '#f2ecdc';
      ctx.beginPath(); ctx.arc(-0.5, -47.5, 10.4, Math.PI * 0.75, Math.PI * 2.1); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-10, -46); ctx.lineTo(-12, -30); ctx.lineTo(-4, -34); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c03a3a';
      ctx.fillRect(-1.4, -58.5, 2.8, 7);
      ctx.fillRect(-3.5, -56.4, 7, 2.8);
    } else if (unit.kind === 'brute') {
      ctx.fillStyle = st.hair;
      ctx.beginPath();
      ctx.moveTo(-7, -54); ctx.lineTo(-3, -64); ctx.lineTo(1, -55); ctx.lineTo(5, -63); ctx.lineTo(8, -53);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(4, -41); ctx.lineTo(6, -45); ctx.lineTo(7.4, -41); ctx.closePath(); ctx.fill();
    } else if (unit.kind === 'raider') {
      ctx.fillStyle = st.trim;
      ctx.fillRect(-8.6, -51, 17.2, 5.4);
      ctx.fillStyle = '#e8e2d2';
      ctx.beginPath(); ctx.arc(3.4, -48.4, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(7.2, -48.4, 1.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = st.hair;
      ctx.beginPath(); ctx.arc(0, -52, 8.4, Math.PI, Math.PI * 2); ctx.fill();
    } else if (unit.kind === 'spear') {
      ctx.fillStyle = '#8a8f96';
      ctx.beginPath(); ctx.arc(0, -49, 9.2, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillRect(-11.5, -50, 23, 3);
      ctx.fillStyle = '#b03a2e';
      ctx.fillRect(-1.6, -60, 3.2, 5);
    }

    const hx = 13 * bulky;
    const hy = -25;
    ctx.save();
    ctx.translate(hx, hy);
    if (opts.swing) ctx.rotate(opts.swing);
    if (unit.weapon === 'sword') {
      ctx.strokeStyle = '#dfe7ee'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(13, -17); ctx.stroke();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-3, -4); ctx.lineTo(4, 2); ctx.stroke();
      ctx.fillStyle = '#2e5f8a';
      ctx.beginPath();
      ctx.moveTo(-26, -36); ctx.lineTo(-15, -36); ctx.lineTo(-15, -22);
      ctx.quadraticCurveTo(-20.5, -15, -26, -22); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.arc(-20.5, -28, 3, 0, Math.PI * 2); ctx.fill();
    } else if (unit.weapon === 'bow') {
      ctx.strokeStyle = '#7a4a24'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(4, -8, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1.2;
      const bx = 4 + Math.cos(1.25) * 17;
      const by = Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(bx, -8 - by); ctx.lineTo(bx - 3, -8); ctx.lineTo(bx, -8 + by); ctx.stroke();
      ctx.strokeStyle = '#d8c8a8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(bx - 3, -8); ctx.lineTo(bx + 13, -8); ctx.stroke();
      ctx.fillStyle = '#dfe7ee';
      ctx.beginPath();
      ctx.moveTo(bx + 18, -8); ctx.lineTo(bx + 12, -11); ctx.lineTo(bx + 12, -5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = st.trim;
      ctx.save(); ctx.translate(-24, -30); ctx.rotate(0.5); ctx.fillRect(-3, -8, 6.5, 17); ctx.restore();
    } else if (unit.weapon === 'staff') {
      ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-2, 8); ctx.lineTo(6, -34); ctx.stroke();
      const glow = 0.75 + Math.sin((opts.time || 0) * 4 + unit.bobSeed) * 0.25;
      ctx.save();
      ctx.globalAlpha *= glow;
      ctx.fillStyle = st.accent;
      ctx.beginPath(); ctx.arc(6.6, -38, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,240,210,0.95)';
      ctx.beginPath(); ctx.arc(4.8, -40, 2.2, 0, Math.PI * 2); ctx.fill();
    } else if (unit.weapon === 'mace') {
      ctx.strokeStyle = '#7a6a52'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-1, 4); ctx.lineTo(7, -16); ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.arc(8.4, -19, 5.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3d0';
      ctx.beginPath(); ctx.arc(6.6, -21, 1.9, 0, Math.PI * 2); ctx.fill();
    } else if (unit.weapon === 'axe') {
      ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 3.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-3, 6); ctx.lineTo(8, -24); ctx.stroke();
      ctx.fillStyle = '#c8ccd2';
      ctx.beginPath();
      ctx.moveTo(8, -28); ctx.quadraticCurveTo(24, -24, 21, -10);
      ctx.quadraticCurveTo(14, -14, 8, -14); ctx.closePath(); ctx.fill();
    } else if (unit.weapon === 'spear') {
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-4, 10); ctx.lineTo(10, -38); ctx.stroke();
      ctx.fillStyle = '#dfe7ee';
      ctx.beginPath();
      ctx.moveTo(10, -38); ctx.lineTo(16, -48); ctx.lineTo(14.5, -35); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b03a2e';
      ctx.beginPath();
      ctx.moveTo(9, -33); ctx.lineTo(18, -30); ctx.lineTo(9, -27); ctx.closePath(); ctx.fill();
    } else if (unit.weapon === 'dagger') {
      ctx.strokeStyle = '#dfe7ee'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(11, -9); ctx.stroke();
      ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(-3, 2.4); ctx.lineTo(1, -1); ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }

  function drawUnit(state, unit) {
    const t = GRID.tile;
    let cx = GRID.x + (unit.px + 0.5) * t;
    let cy = GRID.y + (unit.py + 0.92) * t;
    let swing = 0;
    const anim = state.anim;
    if (anim && anim.type === 'attack' && anim.unit === unit) {
      const p = anim.progress;
      const lunge = Math.sin(Math.min(1, p * 1.15) * Math.PI);
      if (unit.rangeMax === 1) {
        cx += (anim.dirX || 0) * lunge * 20;
        cy += (anim.dirY || 0) * lunge * 14;
      }
      swing = -lunge * 1.5;
    }
    if (anim && anim.type === 'heal' && anim.unit === unit) {
      swing = Math.sin(anim.progress * Math.PI) * -0.7;
    }

    const alpha = unit.alive ? 1 : Math.max(0, 1 - unit.deathT * 1.4);
    if (alpha <= 0) return;
    const sink = unit.alive ? 0 : unit.deathT * 16;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 2, 21, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    const isSelected = state.selected === unit;
    const isActive = state.activeUnit === unit;
    if (isSelected) {
      const r = 25 + Math.sin(state.time * 6) * 2.4;
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.ellipse(cx, cy + 1, r, r * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.strokeStyle = unit.side === 'player' ? HERO_BLUE : FOE_RED;
      ctx.lineWidth = isActive ? 3.6 : 2.2;
      ctx.beginPath(); ctx.ellipse(cx, cy + 1, 22, 7.5, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    drawFigure(unit, cx, cy + sink, 0.92, {
      time: state.time, swing, alpha, still: !unit.alive,
    });

    if (unit.flash > 0 && unit.alive) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.65, unit.flash * 1.8);
      ctx.fillStyle = '#ff3a2a';
      ctx.beginPath(); ctx.ellipse(cx, cy - 26, 17, 27, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (unit.acted && unit.alive && state.screen === 'play') {
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = '#20242c';
      ctx.beginPath(); ctx.ellipse(cx, cy - 25, 19, 29, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      text('✓', cx + 17, cy - 52, 17, '#cfd8e2', 'center', 800);
    }

    if (unit.alive) {
      const w = 46;
      const bx = cx - w / 2;
      const by = cy + 8;
      ctx.fillStyle = 'rgba(12,10,8,0.78)';
      roundRect(bx - 1.5, by - 1.5, w + 3, 11, 4);
      ctx.fill();
      const frac = unit.hp / unit.maxHp;
      ctx.fillStyle = frac > 0.55 ? '#57c84e' : frac > 0.28 ? '#e8b64c' : '#e84a3a';
      if (frac > 0) {
        roundRect(bx, by, Math.max(5, w * frac), 8, 3);
        ctx.fill();
      }
      text(`${unit.hp}`, cx, by + 4.2, 9.5, '#ffffff', 'center', 800);
    }
  }

  function drawProjectile(state) {
    const anim = state.anim;
    if (!anim || anim.type !== 'attack' || anim.unit.rangeMax === 1) return;
    const p = anim.progress;
    if (p < 0.12 || p > 0.72) return;
    const q = (p - 0.12) / 0.6;
    const from = tileCenter(anim.unit.x, anim.unit.y);
    const to = tileCenter(anim.target.x, anim.target.y);
    const x = from.x + (to.x - from.x) * q;
    const y = from.y - 30 + (to.y - from.y) * q - Math.sin(q * Math.PI) * 34;
    if (anim.unit.aoe) {
      const grad = ctx.createRadialGradient(x, y, 2, x, y, 17);
      grad.addColorStop(0, '#fff3c8');
      grad.addColorStop(0.45, '#ff9a3c');
      grad.addColorStop(1, 'rgba(230,60,30,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill();
    } else {
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = '#e8d8b0';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(10, 0); ctx.stroke();
      ctx.fillStyle = '#dfe7ee';
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(8, -4); ctx.lineTo(8, 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c94a3a';
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-19, -5); ctx.lineTo(-17, 0); ctx.lineTo(-19, 5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (const f of state.floaters) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.5));
      ctx.font = `800 ${f.size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(20,12,6,0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  // ---- top initiative bar ----------------------------------------------------

  function drawTopBar(state) {
    panelBox(16, 12, VIEW.width - 32, 80, 'rgba(28,21,16,0.94)');
    text('⚑ EMBER BANNER', 38, 38, 25, GOLD, 'left', 800, SERIF);
    text(state.level.name, 38, 68, 14.5, MUTED, 'left', 600);
    const phaseLabel = state.screen !== 'play' ? '' :
      state.phase === 'player' ? 'YOUR PHASE' : 'ENEMY PHASE';
    const phaseColor = state.phase === 'player' ? '#7ac8ff' : '#ff8a7a';
    text(`Turn ${state.turn}`, 320, 38, 21, INK, 'left', 800);
    if (phaseLabel) text(phaseLabel, 320, 67, 15, phaseColor, 'left', 800);

    text('INITIATIVE — FASTEST FIRST', 500, 27, 11.5, MUTED, 'left', 800);
    const order = initiativeOrder(state.units);
    const chipW = 74;
    let cx = 500;
    for (const unit of order) {
      const active = state.activeUnit === unit || state.selected === unit;
      ctx.save();
      if (!unit.alive) ctx.globalAlpha = 0.38;
      else if (unit.acted) ctx.globalAlpha = 0.62;
      roundRect(cx, 36, chipW - 6, 50, 9);
      ctx.fillStyle = unit.side === 'player' ? 'rgba(38,74,110,0.95)' : 'rgba(104,40,34,0.95)';
      ctx.fill();
      ctx.strokeStyle = active ? GOLD : unit.side === 'player' ? HERO_BLUE : FOE_RED;
      ctx.lineWidth = active ? 3 : 1.6;
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      roundRect(cx, 36, chipW - 6, 50, 9);
      ctx.clip();
      if (!unit.alive) ctx.globalAlpha = 0.4;
      drawFigure(unit, cx + 17, 84, 0.52, { time: state.time, still: true });
      ctx.restore();
      const short = unit.name.split(' ').pop();
      text(short, cx + 45, 50, 12.5, INK, 'center', 800);
      text(unit.alive ? `${unit.hp} HP` : 'FALLEN', cx + 45, 68, 11,
        unit.alive ? MUTED : '#ff8a7a', 'center', 700);
      if (!unit.alive) {
        ctx.strokeStyle = '#ff5a4a';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cx + 4, 40); ctx.lineTo(cx + chipW - 10, 82);
        ctx.moveTo(cx + chipW - 10, 40); ctx.lineTo(cx + 4, 82);
        ctx.stroke();
      }
      cx += chipW;
    }
  }

  // ---- right command panel ---------------------------------------------------

  function statRow(label, value, x, y, w) {
    text(label, x, y, 14, MUTED, 'left', 700);
    text(String(value), x + w, y, 15, INK, 'right', 800);
  }

  function drawButtons(buttons) {
    for (const b of buttons) {
      ctx.save();
      if (!b.enabled) ctx.globalAlpha = 0.4;
      roundRect(b.x, b.y, b.w, b.h, 10);
      const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      if (b.primary) { grad.addColorStop(0, '#c9543f'); grad.addColorStop(1, '#96392a'); }
      else { grad.addColorStop(0, '#4a3a28'); grad.addColorStop(1, '#33271a'); }
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = b.primary ? '#e88a6a' : '#8a6f45';
      ctx.lineWidth = 2;
      ctx.stroke();
      text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.fontSize || 16.5, '#fff6e2', 'center', 800);
      ctx.restore();
    }
  }

  function drawPanel(state) {
    panelBox(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    const x = PANEL.x + 22;
    const w = PANEL.w - 44;
    let y = PANEL.y + 30;

    const focus = state.hoverUnit || state.selected || state.activeUnit;
    if (focus) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + 42, y + 34, 42, 0, Math.PI * 2);
      ctx.clip();
      const grad = ctx.createLinearGradient(x, y - 8, x, y + 76);
      grad.addColorStop(0, focus.side === 'player' ? '#33526e' : '#5e2e28');
      grad.addColorStop(1, '#1c150f');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y - 8, 84, 84);
      drawFigure(focus, x + 40, y + 72, 1.05, { time: state.time });
      ctx.restore();
      ctx.strokeStyle = focus.side === 'player' ? HERO_BLUE : FOE_RED;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x + 42, y + 34, 42, 0, Math.PI * 2); ctx.stroke();

      text(focus.name, x + 100, y + 8, 24, INK, 'left', 800, SERIF);
      text(`${focus.title} · ${focus.side === 'player' ? 'Hero' : 'Enemy'}` +
        (focus.acted && focus.alive ? ' · acted' : ''),
        x + 100, y + 34, 14.5, focus.side === 'player' ? '#8ac8f0' : '#f0a08a', 'left', 700);
      const bw = w - 100;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(x + 100, y + 48, bw, 17, 6); ctx.fill();
      const frac = Math.max(0, focus.hp / focus.maxHp);
      ctx.fillStyle = frac > 0.55 ? '#57c84e' : frac > 0.28 ? '#e8b64c' : '#e84a3a';
      if (frac > 0) { roundRect(x + 102, y + 50, (bw - 4) * frac, 13, 5); ctx.fill(); }
      text(`${focus.hp} / ${focus.maxHp} HP`, x + 100 + bw / 2, y + 56.5, 13, '#fff', 'center', 800);
      y += 92;
      text(focus.blurb, x, y, 14.5, MUTED, 'left', 600);
      y += 26;
      const colW = (w - 24) / 2;
      statRow('⚔ Attack', focus.atk, x, y, colW);
      statRow('🛡 Armour', focus.def, x + colW + 24, y, colW);
      y += 24;
      statRow('👣 Move', focus.move, x, y, colW);
      statRow('🎯 Range', focus.rangeMin === focus.rangeMax
        ? focus.rangeMax : `${focus.rangeMin}-${focus.rangeMax}`, x + colW + 24, y, colW);
      y += 24;
      statRow('⚡ Speed', focus.speed, x, y, colW);
      if (focus.healPower) statRow('✚ Heal', focus.healPower, x + colW + 24, y, colW);
      else if (focus.aoe) statRow('💥 Splash', 'yes', x + colW + 24, y, colW);
      y += 34;
    } else {
      text('Command', x, y + 6, 24, INK, 'left', 800, SERIF);
      y += 40;
      text('Click a hero to give orders.', x, y, 15, MUTED);
      y += 34;
    }

    if (state.cursorTerrain) {
      const terr = state.cursorTerrain;
      roundRect(x, y - 14, w, 52, 9);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,182,76,0.3)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      text(`Tile: ${terr.name}`, x + 14, y + 1, 15, GOLD, 'left', 800);
      text(terr.blurb, x + 14, y + 23, 13.5, MUTED, 'left', 600);
      y += 54;
    }

    if (state.preview) {
      const p = state.preview;
      const lines = 2 + (p.splash.length ? 1 : 0);
      const boxH = 34 + lines * 23;
      roundRect(x, y - 14, w, boxH, 9);
      ctx.fillStyle = 'rgba(120,34,26,0.4)';
      ctx.fill();
      ctx.strokeStyle = '#c9543f';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      text('⚔ ATTACK PREVIEW — click to strike', x + 14, y + 2, 14.5, '#ffb09a', 'left', 800);
      let ly = y + 28;
      text(`${p.attacker.name} hits ${p.defender.name} for ${p.damage}` +
        (p.kills ? ' — KILL!' : `  (${p.defender.hp} → ${p.defender.hp - p.damage} HP)`),
        x + 14, ly, 15, INK, 'left', 700);
      ly += 23;
      if (p.splash.length) {
        text(`💥 Splash: ${p.splash.map((s) => `${s.unit.name} -${s.damage}`).join(', ')}`,
          x + 14, ly, 14, '#ffc48a', 'left', 700);
        ly += 23;
      }
      if (p.counter) {
        text(`↩ Counterattack: ${p.counter.damage} damage` + (p.counter.kills ? ' — FATAL!' : ''),
          x + 14, ly, 14.5, '#ff9a8a', 'left', 700);
      } else if (!p.kills) {
        text('↩ No counterattack (out of their range)', x + 14, ly, 14.5, '#9ad48a', 'left', 700);
      }
      y += boxH + 8;
    } else if (state.message) {
      text(state.message, x, y + 4, 15.5, '#ffe2a8', 'left', 700);
      y += 34;
    }

    const logTop = PANEL.y + PANEL.h - 148;
    text('BATTLE LOG', x, logTop, 11.5, MUTED, 'left', 800);
    const shown = state.log.slice(-4);
    shown.forEach((line, i) => {
      text(line, x, logTop + 22 + i * 20, 13.5,
        i === shown.length - 1 ? INK : MUTED, 'left', 600);
    });

    drawButtons(state.buttons);
  }

  // ---- bottom strip ------------------------------------------------------------

  function drawBottom(state) {
    panelBox(16, 680, 720, 106, 'rgba(28,21,16,0.92)');
    text('🎯 ' + state.level.objective, 38, 706, 16, '#ffe2a8', 'left', 800);
    const heroes = state.units.filter((u) => u.alive && u.side === 'player').length;
    const foes = state.units.filter((u) => u.alive && u.side === 'enemy').length;
    text(`Heroes ${heroes}/4 · Foes ${foes} · Kills ${state.stats.kills}` +
      (state.muted ? ' · 🔇' : ''), 714, 706, 14, INK, 'right', 700);
    text('Click hero → blue tile moves · red enemy attacks · green ally heals.  Forest = cover, hill = +attack, fort heals.',
      38, 734, 13.8, MUTED, 'left', 600);
    text('Keys: arrows/WASD cursor · Enter confirm · Tab next hero · E end turn · Esc cancel/undo · M mute',
      38, 758, 13.8, MUTED, 'left', 600);
  }

  // ---- overlays ------------------------------------------------------------------

  function drawBanner(state) {
    if (!state.banner || state.banner.t <= 0) return;
    const a = Math.min(1, state.banner.t / 0.3, (state.banner.max - state.banner.t) / 0.35 + 0.25);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    const cx = GRID.x + (COLS * GRID.tile) / 2;
    const cy = GRID.y + 64;
    roundRect(cx - 250, cy - 52, 500, 104, 14);
    ctx.fillStyle = 'rgba(18,13,10,0.88)';
    ctx.fill();
    ctx.strokeStyle = state.banner.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    text(state.banner.text, cx, cy - 14, 42, state.banner.color, 'center', 800, SERIF);
    text(state.banner.sub, cx, cy + 26, 17, INK, 'center', 700);
    ctx.restore();
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(10,8,6,0.42)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panelBox(240, 138, 800, 524, 'rgba(30,22,16,0.96)', GOLD);
    for (let i = 0; i < 26; i++) {
      const ex = 270 + tileHash(i, 3, 5) * 740;
      const ey = 640 - ((state.time * 26 + tileHash(i, 7, 9) * 470) % 470);
      ctx.save();
      ctx.globalAlpha = 0.35 + tileHash(i, 1, 2) * 0.55;
      ctx.fillStyle = i % 3 ? '#ff9a3c' : GOLD;
      ctx.beginPath(); ctx.arc(ex, ey, 1.6 + tileHash(i, 4, 6) * 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    text('⚑', 640, 200, 42, GOLD, 'center', 800);
    text('EMBER BANNER', 640, 254, 64, GOLD, 'center', 800, SERIF);
    text('Turn-based tactics on a burning frontier', 640, 296, 19, MUTED, 'center', 600);
    const lines = [
      'Lead 4 heroes — Knight, Archer, Mage, Healer — against the raiders.',
      'Click a hero: blue tiles are movement, red foes are in weapon range.',
      'Forest gives cover, hills boost attacks, forts heal. Rivers block.',
      'Watch the counterattack in the preview — archers cannot fight adjacent!',
      'Defeat every enemy. If all heroes fall, the banner falls with them.',
    ];
    lines.forEach((line, i) => text(line, 640, 340 + i * 29, 17.5, INK, 'center', 600));
    const heroes = state.units.filter((u) => u.side === 'player');
    heroes.forEach((hero, i) => {
      const hx = 440 + i * 135;
      drawFigure(hero, hx, 568, 0.95, { time: state.time });
      text(hero.title, hx, 588, 14, MUTED, 'center', 800);
    });
    const pulse = 0.75 + Math.sin(state.time * 4) * 0.25;
    ctx.save();
    ctx.globalAlpha = pulse;
    text('▶  CLICK OR PRESS ENTER TO BEGIN', 640, 630, 20, '#ffe2a8', 'center', 800);
    ctx.restore();
  }

  function drawEnd(state) {
    const victory = state.screen === 'victory';
    ctx.fillStyle = victory ? 'rgba(20,16,6,0.5)' : 'rgba(16,6,6,0.58)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panelBox(340, 138, 600, 524, 'rgba(30,22,16,0.97)', victory ? GOLD : '#c9543f');
    text(victory ? '🏆' : '💀', 640, 204, 50, INK, 'center', 800);
    text(victory ? 'VICTORY!' : 'DEFEAT', 640, 264, 62,
      victory ? GOLD : '#ff8a7a', 'center', 800, SERIF);
    text(victory
      ? (state.levelIndex + 1 < state.levelCount
        ? 'The crossing is yours. The ford still burns ahead…'
        : 'The Ember Ford is free. The banner still flies!')
      : 'The banner has fallen… but embers can be rekindled.',
      640, 306, 17.5, MUTED, 'center', 600);

    const survivors = state.units.filter((u) => u.alive && u.side === 'player');
    if (victory) {
      const stars = survivors.length >= 4 && state.turn <= 7 ? 3
        : survivors.length >= 3 ? 2 : 1;
      for (let i = 0; i < 3; i++) {
        text(i < stars ? '★' : '☆', 580 + i * 60, 350, 44,
          i < stars ? GOLD : '#5a4a36', 'center', 800);
      }
    }
    const rows = [
      ['Turns taken', state.turn],
      ['Heroes standing', `${survivors.length} / 4`],
      ['Enemies defeated', state.stats.kills],
      ['Damage dealt', state.stats.damageDealt],
      ['Damage taken', state.stats.damageTaken],
      ['Healing done', state.stats.healing],
    ];
    rows.forEach(([label, value], i) => {
      const ry = 390 + i * 27;
      text(label, 480, ry, 17, MUTED, 'left', 700);
      text(String(value), 800, ry, 18, INK, 'right', 800);
    });
    if (survivors.length) {
      survivors.forEach((hero, i) => {
        const hx = 640 + (i - (survivors.length - 1) / 2) * 110;
        drawFigure(hero, hx, 592, 0.62, { time: state.time });
      });
    }
    drawButtons(state.endButtons);
  }

  // ---- frame -----------------------------------------------------------------------

  function draw(state) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#14100d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(view.x, view.y);
    ctx.scale(view.scale, view.scale);

    const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    bg.addColorStop(0, '#2b2018');
    bg.addColorStop(0.55, '#241a12');
    bg.addColorStop(1, '#181008');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.moveTo(0, 800);
    for (let x = 0; x <= 1280; x += 80) {
      ctx.lineTo(x, 760 - Math.sin(x * 0.008) * 26 - tileHash(x, 1, 3) * 18);
    }
    ctx.lineTo(1280, 800);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#3a2c1c';
    roundRect(GRID.x - 10, GRID.y - 10, COLS * GRID.tile + 20, ROWS * GRID.tile + 20, 14);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#6b5233';
    ctx.lineWidth = 2.4;
    roundRect(GRID.x - 10, GRID.y - 10, COLS * GRID.tile + 20, ROWS * GRID.tile + 20, 14);
    ctx.stroke();

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) drawTile(state, x, y);
    }
    drawHighlights(state);

    const sorted = [...state.units].sort((a, b) => a.py - b.py);
    for (const unit of sorted) drawUnit(state, unit);
    drawProjectile(state);
    drawParticles(state);

    drawTopBar(state);
    drawPanel(state);
    drawBottom(state);
    drawBanner(state);
    if (state.screen === 'title') drawTitle(state);
    if (state.screen === 'victory' || state.screen === 'defeat') drawEnd(state);
  }

  return { draw, toLogical, resize };
}
