import { MAP_CODE_X, MAP_CODE_Y } from "./map.js";
import { formatCompact } from "./utils.js";

// Twenty quarter-second bins bound both storage and lookup time per instance.
const BINS = 20;
export class DamageWindow {
  constructor() { this.history = new WeakMap(); }
  add(tower, time, amount) {
    if (!tower || !(amount > 0)) return;
    let bins = this.history.get(tower);
    if (!bins) {
      bins = { times: new Float64Array(BINS).fill(-1), damage: new Float64Array(BINS) };
      this.history.set(tower, bins);
    }
    const tick = Math.floor(time * 4), i = tick % BINS;
    if (bins.times[i] !== tick) { bins.times[i] = tick; bins.damage[i] = 0; }
    bins.damage[i] += amount;
  }
  dps(tower, time) {
    const bins = this.history.get(tower);
    if (!bins) return 0;
    const tick = Math.floor(time * 4);
    let damage = 0;
    for (let i = 0; i < BINS; i++) {
      if (bins.times[i] > tick - BINS && bins.times[i] <= tick) damage += bins.damage[i];
    }
    return damage / 5;
  }
}

const towerColors = { archer: "#e6a554", mage: "#a998ff", breaker: "#f48774", blizzard: "#81d7f6", poison: "#7cdba1", sniper: "#e7bfce", peel: "#a0bdd7" };
const clamp = (x, max) => Math.max(0, Math.min(x, max));
export function mountCombatTools(game) {
  const panel = document.getElementById("damageMeter");
  const toggle = document.getElementById("meterToggle");
  const shots = document.getElementById("projectileToggle");
  if (!panel || !toggle || !shots) return;
  const arena = document.documentElement, handle = panel.querySelector("header");
  document.body.appendChild(panel);
  const rows = panel.querySelector(".meterRows"), fold = panel.querySelector("[data-fold]");
  let saved = {};
  const key = "armtd.combatTools.v1";
  try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  const save = () => { try { localStorage.setItem(key, JSON.stringify(saved)); } catch {} };
  game.showProjectiles = saved.projectiles !== false;
  game.damageWindow = new DamageWindow();
  let lastUpdate = -Infinity, lastContent = "", displayed = [];
  function render(force = false) {
    const visible = game.projectilesVisible();
    if (shots.getAttribute("aria-pressed") !== String(visible)) {
      shots.textContent = visible ? "Projectiles · On" : "Projectiles · Off";
      shots.setAttribute("aria-pressed", String(visible));
    }
    if (panel.hidden || panel.classList.contains("folded")) return;
    const now = performance.now();
    if (!force && now - lastUpdate < 250) return;
    lastUpdate = now;
    const ranked = game.towers.map(t => ({ t, value: game.damageWindow.dps(t, game.simTime) }))
      .sort((a, b) => b.value - a.value || a.t.gy - b.t.gy || a.t.gx - b.t.gx);
    const maximum = ranked[0]?.value || 1;
    const html = ranked.map(({t, value}, i) => {
      const location = (MAP_CODE_X[t.gx] ?? t.gx) + (MAP_CODE_Y[t.gy] ?? ("," + t.gy));
      const width = Math.round(100 * value / maximum);
      return `<button type="button" class="meterRow" data-row="${i}" aria-pressed="${t === game.selectedTowerInstance}" style="--bar:${width}%;--ink:${towerColors[t.def.id]}"><span>${t.def.name.replace(/ Tower$/, "")} <small>${location} · Lv ${t.level}</small></span><b>${formatCompact(value)}</b></button>`;
    }).join("") || '<p>Place a tower to track its damage.</p>';
    displayed = ranked;
    if (html !== lastContent) { rows.innerHTML = html; lastContent = html; }
  }
  game.refreshCombatTools = render;
  rows.onclick = event => {
    const button = event.target.closest("[data-row]");
    const tower = button && displayed[Number(button.dataset.row)]?.t;
    if (tower && game.towers.includes(tower)) { game.selectTowerInstance(tower); render(true); }
  };
  function position(x, y) {
    panel.style.left = clamp(x, arena.clientWidth - panel.offsetWidth) + "px";
    panel.style.top = clamp(y, arena.clientHeight - panel.offsetHeight) + "px";
  }
  function layout() {
    if (panel.hidden || !arena.clientWidth) return;
    position(Number.isFinite(saved.x) ? saved.x : arena.clientWidth - panel.offsetWidth - 10,
      Number.isFinite(saved.y) ? saved.y : 50);
  }
  function setOpen(value) {
    panel.hidden = !value;
    toggle.setAttribute("aria-pressed", String(value));
    saved.open = value;
    layout(); render(true);
  }
  function setFolded(value) {
    panel.classList.toggle("folded", value);
    fold.textContent = value ? "+" : "−";
    fold.setAttribute("aria-label", value ? "Expand damage meter" : "Collapse damage meter");
    fold.setAttribute("aria-expanded", String(!value));
    saved.folded = value;
    layout(); render(true);
  }
  if (Number.isFinite(saved.w)) panel.style.width = saved.w + "px";
  if (Number.isFinite(saved.h)) panel.style.height = saved.h + "px";
  setFolded(saved.folded === true); setOpen(saved.open === true);
  toggle.onclick = () => { setOpen(panel.hidden); save(); };
  panel.querySelector("[data-close]").onclick = () => { setOpen(false); save(); };
  fold.onclick = () => { setFolded(!saved.folded); save(); };
  shots.onclick = () => {
    if (game.gameOver) game.inspectProjectiles = !game.inspectProjectiles;
    else { game.showProjectiles = !game.showProjectiles; saved.projectiles = game.showProjectiles; save(); }
    render(true);
  };
  let drag;
  handle.onpointerdown = event => {
    if (event.target.closest("button") || event.button !== 0) return;
    drag = [event.clientX - panel.offsetLeft, event.clientY - panel.offsetTop];
    handle.setPointerCapture(event.pointerId);
  };
  handle.onpointermove = event => { if (drag) position(event.clientX - drag[0], event.clientY - drag[1]); };
  handle.onlostpointercapture = () => {
    if (drag) { saved.x = panel.offsetLeft; saved.y = panel.offsetTop; drag = null; save(); }
  };
  new ResizeObserver(() => {
    if (!panel.hidden && !saved.folded && panel.offsetWidth && arena.clientWidth) {
      saved.w = panel.offsetWidth; saved.h = panel.offsetHeight;
      layout(); save();
    }
  }).observe(panel);
  new ResizeObserver(layout).observe(arena);
}
