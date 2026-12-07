import { Game, GAME_VERSION } from "./game.js";
import { initUI } from "./ui.js";
import { SFX, MUSIC } from "./audio.js";
import { GameMap } from "./map.js";
import { CONTENT_REGISTRY } from "./content_registry.js";
import { GAME_EVENTS } from "./events.js";
import { createTutorialController, TUTORIAL_STEP_ORDER } from "./tutorial.js";
import {
  PROGRESSION_KEY,
  applyCampaignClearToProgression,
  createDefaultProgressionState,
  isCodexEntryUnlockedByProgression,
  isMapCardUnlockedByProgression,
  readProgressionState,
  writeProgressionState
} from "./progression.js";
import {
  KEYBIND_DEFS,
  cloneSettings,
  defaultCodeForAction,
  formatKeyCode,
  loadSettings,
  saveSettings
} from "./preferences.js";
import {
  getSpecialRarityTableAtLevel,
  setSpecialRarityUpgradeLevel,
  SPECIAL_RARITY_UPGRADE_MAX_LEVEL
} from "./towers.js";
import { isDevToolsEnabled } from "./devtools.js";
import { SPECIALIZATIONS } from "./specializations.js";
import { drawEnemyBody, enemyRadius } from "./enemy_art.js";
import { statValue } from "./tower_text.js";
import { FIRST_BOSS_WAVE, FIRST_BOSS_BRIEFING } from "./enemies.js";

const RUN_SAVE_KEY = "armtd_run_save_v1";
const RUN_SAVE_BACKUP_KEY = "armtd_run_save_backup_v1";
const MAP_PROGRESS_KEY = "armtd_map_progress_v1";
const MAP_PROGRESS_SCHEMA = 1;
const MAP_CARD_COUNT = Math.max(1, Number(CONTENT_REGISTRY.maps.campaignCardCount) || 1);
const STAR_DEBUG_BONUS = 0; // disabled for live gameplay
const RARITY_UPGRADE_MAX_LEVEL = Math.max(1, Math.floor(Number(SPECIAL_RARITY_UPGRADE_MAX_LEVEL) || 8));
// The first seven steps keep the Fibonacci cadence. The final cap is 17 rather
// than 21 so all eight levels cost exactly the campaign's 50 available stars.
const RARITY_UPGRADE_COST_HEAD = Object.freeze([1, 1, 2, 3, 5, 8, 13, 17]);
const RARITY_UPGRADE_INTRO_MIN_STARS = 1;
const MAP_PAGE_SIZE = 5;
const MAP_EDITOR_W = 20;
const MAP_EDITOR_H = 15;
const MAP_EDITOR_MIN_PATH = 16;
const MAP_EDITOR_X_CODES = "abcdefghijklmnopqrst";
const MAP_EDITOR_Y_CODES = "0123456789!?#*=";
const CUSTOM_MAPS_KEY = "armtd_custom_maps_v1";
const CUSTOM_MAPS_SCHEMA = 1;
const MAX_MAP_CODE_LENGTH = 4096;
const MAX_CUSTOM_MAPS = 100;
const MAX_CUSTOM_MAP_ID_LENGTH = 64;
const PERSISTENT_STATS_KEY = "armtd_stats_lifetime_v1";
const HIGH_KILLS_KEY = "td_highkills_v2";
const RELEASE_RESET_KEY = "armtd_release_reset_0_4_13";
const START_GOLD_REWARD_KEY = "armtd_start_gold_reward_v1";
const START_GOLD_REWARD_BONUS = 30;
const MENU_CODEX_DRAW_ALPHA = 0.98;
const BOOT_RETRY_KEY = "armtd_boot_retry_v1";
const DEVTOOLS_ENABLED = isDevToolsEnabled();

const canvas = document.getElementById("c");
const bootVersionLabel = document.getElementById("menuVersionLabel");
if (bootVersionLabel) bootVersionLabel.textContent = `v${GAME_VERSION}`;
applyReleaseDataResetIfNeeded();
const game = new Game(canvas);
game.menuVisibility = isMainMenuOpen;

try {
  const arr = JSON.parse(localStorage.getItem(HIGH_KILLS_KEY) || "[]");
  game.highKills = Array.isArray(arr) ? arr : [];
} catch (_) {
  game.highKills = [];
}

let settings = cloneSettings(loadSettings());
let musicInteractionUnlocked = false;
applyAudioSettings();
let progressionState = readProgressionState();
let tutorialController = null;

let pauseMenuOpen = false;
let pauseResumeSpeed = 1.0;
let keybindCaptureAction = null;
let keybindCaptureHandler = null;
let confirmAcceptAction = null;
let dragState = null;
let mapEditorCodeMode = null;
let activeMenuCodexId = null;
let mapSelectPage = 0;
const mapEditorState = {
  tool: "path",
  dragPaint: false,
  grid: Array.from({ length: MAP_EDITOR_H }, () => Array.from({ length: MAP_EDITOR_W }, () => 0)),
  spawn: null,
  core: null,
  hover: null
};

const bodyEl = document.body;
const menuVersionLabel = document.getElementById("menuVersionLabel");
const menuRarityPanel = document.getElementById("menuRarityPanel");
const menuTotalStars = document.getElementById("menuTotalStars");
const menuRarityDetailsBtn = document.getElementById("menuRarityDetailsBtn");
const menuRarityUpgradeBtn = document.getElementById("menuRarityUpgradeBtn");
const menuRarityResetBtn = document.getElementById("menuRarityResetBtn");
const menuRarityDetailsPanel = document.getElementById("menuRarityDetailsPanel");
const menuRarityIntroCallout = document.getElementById("menuRarityIntroCallout");
const hudLogRarityLv = document.getElementById("hudLogRarityLv");
const menuPatchNotes = document.getElementById("menuPatchNotes");
const menuCodexPanel = document.getElementById("menuCodexPanel");
const menuCodexDetailBack = document.getElementById("menuCodexDetailBack");
const menuCodexDetailType = document.getElementById("menuCodexDetailType");
const menuCodexDetailTitle = document.getElementById("menuCodexDetailTitle");
const menuCodexDetailRows = document.getElementById("menuCodexDetailRows");
const menuCodexDetailNotes = document.getElementById("menuCodexDetailNotes");
const menuCodexDetailImage = document.getElementById("menuCodexDetailImage");
const menuCodexDetailCanvas = document.getElementById("menuCodexDetailCanvas");
const menuCodexDetailCloseBtn = document.getElementById("menuCodexDetailCloseBtn");
const menuCodexTabTowers = document.getElementById("menuCodexTabTowers");
const menuCodexTabMobs = document.getElementById("menuCodexTabMobs");
const menuCodexTabMods = document.getElementById("menuCodexTabMods");
const menuCodexPrevBtn = document.getElementById("menuCodexPrevBtn");
const menuCodexNextBtn = document.getElementById("menuCodexNextBtn");
const menuNewGameBtn = document.getElementById("menuNewGameBtn");
const menuContinueBtn = document.getElementById("menuContinueBtn");
const menuSettingsBtn = document.getElementById("menuSettingsBtn");
const menuStatsBtn = document.getElementById("menuStatsBtn");
const fullscreenHintBtn = document.getElementById("fullscreenHintBtn");
const mapSelectGrid = document.getElementById("mapSelectGrid");
const mapSelectPrevBtn = document.getElementById("mapSelectPrevBtn");
const mapSelectNextBtn = document.getElementById("mapSelectNextBtn");
const mapEditorOpenBtn = document.getElementById("mapEditorOpenBtn");
const customMapsOpenBtn = document.getElementById("customMapsOpenBtn");
const mapSelectBackBtn = document.getElementById("mapSelectBackBtn");
const customMapsBackBtn = document.getElementById("customMapsBackBtn");
const customMapsGrid = document.getElementById("customMapsGrid");
const mapEditorBackBtn = document.getElementById("mapEditorBackBtn");
const mapEditorCanvas = document.getElementById("mapEditorCanvas");
const mapEditorStatus = document.getElementById("mapEditorStatus");
const mapEditorToolPathBtn = document.getElementById("mapEditorToolPathBtn");
const mapEditorToolSpawnBtn = document.getElementById("mapEditorToolSpawnBtn");
const mapEditorToolCoreBtn = document.getElementById("mapEditorToolCoreBtn");
const mapEditorToolObstacleBtn = document.getElementById("mapEditorToolObstacleBtn");
const mapEditorToolEraseBtn = document.getElementById("mapEditorToolEraseBtn");
const mapEditorClearBtn = document.getElementById("mapEditorClearBtn");
const mapEditorExportBtn = document.getElementById("mapEditorExportBtn");
const mapEditorImportBtn = document.getElementById("mapEditorImportBtn");
const mapEditorPlayBtn = document.getElementById("mapEditorPlayBtn");
const mapEditorNameInput = document.getElementById("mapEditorNameInput");
const mapCodeBack = document.getElementById("mapCodeBack");
const mapCodeTitle = document.getElementById("mapCodeTitle");
const mapCodeSub = document.getElementById("mapCodeSub");
const mapCodeInput = document.getElementById("mapCodeInput");
const mapCodeCopyBtn = document.getElementById("mapCodeCopyBtn");
const mapCodeApplyBtn = document.getElementById("mapCodeApplyBtn");
const mapCodeCloseBtn = document.getElementById("mapCodeCloseBtn");

const settingsBack = document.getElementById("settingsBack");
const settingsCloseBtn = document.getElementById("settingsCloseBtn");
const settingsVolumeSlider = document.getElementById("settingsVolumeSlider");
const settingsVolumeValue = document.getElementById("settingsVolumeValue");
const settingsMuteBtn = document.getElementById("settingsMuteBtn");
const settingsMusicVolumeSlider = document.getElementById("settingsMusicVolumeSlider");
const settingsMusicVolumeValue = document.getElementById("settingsMusicVolumeValue");
const settingsMusicMuteBtn = document.getElementById("settingsMusicMuteBtn");
const settingsTutorialToggleBtn = document.getElementById("settingsTutorialToggleBtn");
const settingsTutorialResetBtn = document.getElementById("settingsTutorialResetBtn");
const settingsTutorialProgress = document.getElementById("settingsTutorialProgress");
const settingsLowEffectsToggleBtn = document.getElementById("settingsLowEffectsToggleBtn");
const settingsResetKeybindsBtn = document.getElementById("settingsResetKeybindsBtn");
const settingsKeybindList = document.getElementById("settingsKeybindList");

function ensureGraphicsSettings(){
  if (!settings.graphics || typeof settings.graphics !== "object") {
    settings.graphics = { lowEffects: false };
  }
  settings.graphics.lowEffects = !!settings.graphics.lowEffects;
  return settings.graphics;
}

function isSystemReducedMotionEnabled(){
  try {
    return !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  } catch (_) {
    return false;
  }
}

function applyVisualSettings(){
  const graphics = ensureGraphicsSettings();
  const systemReducedMotion = isSystemReducedMotionEnabled();
  const lowEffectsEnabled = graphics.lowEffects || systemReducedMotion;
  window.__armtdLowEffects = graphics.lowEffects;
  if (settingsLowEffectsToggleBtn) {
    const systemSuffix = systemReducedMotion && !graphics.lowEffects ? " (System)" : "";
    settingsLowEffectsToggleBtn.textContent = lowEffectsEnabled
      ? `Reduced Effects ON${systemSuffix}`
      : "Reduced Effects OFF";
    settingsLowEffectsToggleBtn.setAttribute("aria-pressed", String(lowEffectsEnabled));
    settingsLowEffectsToggleBtn.title = systemSuffix
      ? "Enabled by the operating system's reduced-motion preference."
      : "";
  }
}

applyVisualSettings();
try {
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.addEventListener?.("change", applyVisualSettings);
} catch (_) {}

const statsBack = document.getElementById("statsBack");
const statsCloseBtn = document.getElementById("statsCloseBtn");
const statsHardResetBtn = document.getElementById("statsHardResetBtn");
const statsSummaryGrid = document.getElementById("statsSummaryGrid");
const statsTowerRows = document.getElementById("statsTowerRows");

const confirmBack = document.getElementById("confirmBack");
const confirmTitle = document.getElementById("confirmTitle");
const confirmText = document.getElementById("confirmText");
const confirmCancelBtn = document.getElementById("confirmCancelBtn");
const confirmAcceptBtn = document.getElementById("confirmAcceptBtn");

const pauseMenuLayer = document.getElementById("pauseMenuLayer");
const pauseMenuPanel = document.getElementById("pauseMenuPanel");
const pauseMenuHandle = document.getElementById("pauseMenuHandle");
const pauseSaveQuitBtn = document.getElementById("pauseSaveQuitBtn");
const pauseSettingsBtn = document.getElementById("pauseSettingsBtn");
const pauseResumeBtn = document.getElementById("pauseResumeBtn");
const gameOverMainMenuBtn = document.getElementById("gameOverMainMenuBtn");
const gameOverUpgradeHint = document.getElementById("gameOverUpgradeHint");
bindGameplayEvents();

tutorialController = createTutorialController({
  game,
  getSettings: () => settings,
  commitSettings: (mutator) => {
    if (typeof mutator === "function") mutator(settings);
    persistSettings(false);
    syncSettingsUI();
    if (tutorialController) tutorialController.handleSettingsChanged();
  },
  isMainMenuOpen,
  onComplete: () => {
    if (!hasStartGoldRewardClaimed()) claimStartGoldReward();
  }
});
if (typeof game.setTutorialHooks === "function") {
  game.setTutorialHooks({
    canAction: (actionId, payload) => tutorialController ? tutorialController.canAction(actionId, payload) : true,
    onAction: (actionId, payload) => {
      if (!tutorialController) return;
      tutorialController.onAction(actionId, payload);
    },
    shouldUseScriptedSpecialChoice: () => (
      tutorialController ? tutorialController.shouldUseScriptedSpecialChoice() : false
    )
  });
}

initUI(game, {
  devToolsEnabled: DEVTOOLS_ENABLED,
  getKeybinds: () => settings.keybinds,
  canUiAction: (actionId, payload) => tutorialController ? tutorialController.canAction(actionId, payload) : true,
  onUiAction: (actionId, payload) => {
    if (!tutorialController) return;
    tutorialController.onAction(actionId, payload);
  },
  onMuteToggle: () => {
    const nextMuted = !(settings.audio.muted && settings.audio.musicMuted);
    settings.audio.muted = nextMuted;
    settings.audio.musicMuted = nextMuted;
    persistSettings(true);
    syncSettingsUI();
    return nextMuted;
  },
  onPauseToggle: (ctx) => {
    if (isMainMenuOpen() || game.gameOver) return;
    if (pauseMenuOpen) {
      resumeFromPause(ctx);
      return;
    }
    openPauseMenu(ctx);
  },
  onClearSelection: () => {
    if (!pauseMenuOpen) return false;
    resumeFromPause(null);
    return true;
  }
});
bindMusicAutoStart();

bindMainMenu();
bindMenuCodex();
syncMenuCodexEntryLocks();
bindMapSelect();
bindMapEditor();
bindSettingsModal();
bindStatsModal();
bindConfirmModal();
bindPauseMenu();

if (menuVersionLabel) menuVersionLabel.textContent = `v${GAME_VERSION}`;
renderMenuPatchNotes();
updateContinueButton();
syncSettingsUI();
refreshMenuRarityPanel();
resetMapEditorBlank();
bindAutoSaveOnUnload();
const bootTick = (typeof queueMicrotask === "function")
  ? queueMicrotask
  : (fn) => setTimeout(fn, 0);
bootTick(() => {
  showMainMenu();
  markBootHealthy();
});

function clamp(v, min, max){
  return Math.max(min, Math.min(max, v));
}

function isTextInputTarget(target){
  if (!(target instanceof Element)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
}

function markBootHealthy(){
  try {
    window.__armtdBoot = window.__armtdBoot || {};
    window.__armtdBoot.ok = true;
    sessionStorage.removeItem(BOOT_RETRY_KEY);
    const u = new URL(window.location.href);
    if (u.searchParams.has("bootRetry") || u.searchParams.has("bootRecover")) {
      u.searchParams.delete("bootRetry");
      u.searchParams.delete("bootRecover");
      history.replaceState(null, "", u.toString());
    }
  } catch (_) {}
}

function applyReleaseDataResetIfNeeded(){
  try {
    const done = localStorage.getItem(RELEASE_RESET_KEY);
    if (done === "1") return;
    // Version changes must not silently erase player data. Any migration or
    // reset is an explicit user action handled by the settings UI.
    localStorage.setItem(RELEASE_RESET_KEY, "1");
  } catch (_) {}
}

function towerDefsPeelLast(){
  return CONTENT_REGISTRY.towers.orderedList();
}

function getMapCatalog(){
  return CONTENT_REGISTRY.maps.getCampaignCatalog();
}

function createDefaultMapProgress(){
  return {
    schema: MAP_PROGRESS_SCHEMA,
    updatedAt: Date.now(),
    rarityUpgradeLevel: 0,
    rarityIntroSeen: false,
    maps: Array.from({ length: MAP_CARD_COUNT }, () => ({
      maxWave: 0,
      stars: { star1: false, star2: false, star3: false, star4: false, star5: false }
    }))
  };
}

function normalizeMapProgress(raw){
  const base = createDefaultMapProgress();
  if (!raw || typeof raw !== "object") return base;
  if (Math.floor(Number(raw.schema) || 0) !== MAP_PROGRESS_SCHEMA) return base;
  base.rarityUpgradeLevel = Math.min(
    RARITY_UPGRADE_MAX_LEVEL,
    Math.max(0, Math.floor(Number(raw.rarityUpgradeLevel) || 0))
  );
  base.rarityIntroSeen = !!raw.rarityIntroSeen || base.rarityUpgradeLevel > 0;
  const maps = Array.isArray(raw.maps) ? raw.maps : [];
  for (let i = 0; i < MAP_CARD_COUNT; i += 1) {
    const src = maps[i] && typeof maps[i] === "object" ? maps[i] : null;
    const maxWave = Math.max(0, Math.floor(Number(src?.maxWave) || 0));
    const starsRaw = src?.stars && typeof src.stars === "object" ? src.stars : {};
    base.maps[i] = {
      maxWave,
      stars: {
        star1: !!starsRaw.star1,
        star2: !!starsRaw.star2,
        star3: !!starsRaw.star3,
        star4: !!starsRaw.star4,
        star5: !!starsRaw.star5
      }
    };
  }
  return base;
}

function readMapProgress(){
  try {
    const raw = localStorage.getItem(MAP_PROGRESS_KEY);
    if (!raw) return createDefaultMapProgress();
    return normalizeMapProgress(JSON.parse(raw));
  } catch (_) {
    return createDefaultMapProgress();
  }
}

function writeMapProgress(data){
  try {
    const safe = normalizeMapProgress(data);
    safe.updatedAt = Date.now();
    localStorage.setItem(MAP_PROGRESS_KEY, JSON.stringify(safe));
  } catch (_) {}
}

function getRarityUpgradeCostForLevel(level){
  const idx = Math.max(0, Math.floor(Number(level) || 0));
  if (idx < RARITY_UPGRADE_COST_HEAD.length) return RARITY_UPGRADE_COST_HEAD[idx];
  let prev = RARITY_UPGRADE_COST_HEAD[RARITY_UPGRADE_COST_HEAD.length - 2];
  let curr = RARITY_UPGRADE_COST_HEAD[RARITY_UPGRADE_COST_HEAD.length - 1];
  for (let i = RARITY_UPGRADE_COST_HEAD.length; i <= idx; i += 1) {
    const next = prev + curr;
    prev = curr;
    curr = next;
  }
  return curr;
}

function getRarityUpgradeTotalSpent(level){
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  let total = 0;
  for (let i = 0; i < lv; i += 1) total += getRarityUpgradeCostForLevel(i);
  return total;
}

function getEarnedStars(progress = readMapProgress()){
  const maps = Array.isArray(progress?.maps) ? progress.maps : [];
  let total = 0;
  for (const item of maps) {
    if (item?.stars?.star1) total += 1;
    if (item?.stars?.star2) total += 1;
    if (item?.stars?.star3) total += 1;
    if (item?.stars?.star4) total += 1;
    if (item?.stars?.star5) total += 1;
  }
  return total;
}

function getRarityUpgradeLevel(progress = readMapProgress()){
  return Math.min(
    RARITY_UPGRADE_MAX_LEVEL,
    Math.max(0, Math.floor(Number(progress?.rarityUpgradeLevel) || 0))
  );
}

function isAdminPanelEnabled(){
  return DEVTOOLS_ENABLED;
}

function syncInGameAdminPanel(){
  const panel = document.getElementById("cheatPanel");
  if (!panel) return;
  panel.classList.toggle("hidden", !isAdminPanelEnabled());
}

function getAvailableStars(progress = readMapProgress()){
  const earned = getEarnedStars(progress);
  const bonus = Math.max(0, Math.floor(Number(STAR_DEBUG_BONUS) || 0));
  const spent = getRarityUpgradeTotalSpent(getRarityUpgradeLevel(progress));
  return Math.max(0, earned + bonus - spent);
}

function getRarityUpgradeAvailability(progress = readMapProgress()){
  const level = getRarityUpgradeLevel(progress);
  const maxed = level >= RARITY_UPGRADE_MAX_LEVEL;
  const cost = maxed ? null : getRarityUpgradeCostForLevel(level);
  const available = getAvailableStars(progress);
  const canUpgrade = !maxed && available >= (cost ?? Infinity);
  return { level, maxed, cost, available, canUpgrade };
}

function shouldShowRarityUpgradeIntro(progress = readMapProgress()){
  const introSeen = !!progress?.rarityIntroSeen;
  if (introSeen) return false;
  const state = getRarityUpgradeAvailability(progress);
  if (state.maxed || state.level > 0) return false;
  const need = Math.max(RARITY_UPGRADE_INTRO_MIN_STARS, Number(state.cost) || 0);
  return state.available >= need;
}

function syncRarityUpgradeIntro(progress = readMapProgress()){
  const visible = shouldShowRarityUpgradeIntro(progress);
  if (menuRarityPanel) menuRarityPanel.classList.toggle("rarityIntroActive", visible);
  if (menuRarityIntroCallout) menuRarityIntroCallout.classList.toggle("hidden", !visible);
}

function syncGameOverUpgradeAvailability(progress = readMapProgress()){
  const state = getRarityUpgradeAvailability(progress);
  if (gameOverUpgradeHint) gameOverUpgradeHint.classList.toggle("hidden", !state.canUpgrade);
  if (gameOverMainMenuBtn) gameOverMainMenuBtn.classList.toggle("upgradeAvailable", state.canUpgrade);
}

function applyRarityUpgradeLevel(progress = readMapProgress()){
  setSpecialRarityUpgradeLevel(getRarityUpgradeLevel(progress));
}

function refreshMenuTotalStars(progress = readMapProgress()){
  if (!menuTotalStars) return;
  const total = getAvailableStars(progress);
  menuTotalStars.textContent = `Total Stars: ${total}`;
}

function formatRarityChance(chance){
  const pct = Math.max(0, Number(chance) || 0) * 100;
  return `${pct.toFixed(1)}%`;
}

function formatRarityDelta(deltaPct){
  const abs = Math.abs(deltaPct);
  const sign = deltaPct > 0 ? "+" : (deltaPct < 0 ? "-" : "\u00B1");
  return `${sign}${abs.toFixed(1)}%`;
}

function setRarityPreviewVisible(visible){
  if (!menuRarityPanel) return;
  menuRarityPanel.classList.toggle("rarityPreviewOpen", !!visible);
}

function syncHudRarityLevel(level = getRarityUpgradeLevel()){
  if (!hudLogRarityLv) return;
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  hudLogRarityLv.textContent = `RARITY LV. ${lv}`;
}

function renderMenuRarityDetailsPanel(currentLevel = getRarityUpgradeLevel()){
  if (!menuRarityDetailsPanel) return;
  const activeLevel = Math.min(RARITY_UPGRADE_MAX_LEVEL, Math.max(0, Math.floor(Number(currentLevel) || 0)));
  const ids = ["common", "uncommon", "rare", "epic", "legendary", "mythical"];
  const labels = ["C", "U", "R", "E", "L", "M"];
  const rows = [];
  for (let lv = 0; lv <= RARITY_UPGRADE_MAX_LEVEL; lv += 1) {
    const table = getSpecialRarityTableAtLevel(lv);
    const byId = new Map(table.map((row) => [String(row.id), row]));
    const activeClass = lv === activeLevel ? " active" : "";
    rows.push(`
      <div class="menuRarityDetailRow${activeClass}">
        <span class="lv">Lv ${lv}</span>
        ${ids.map((id) => `<span>${formatRarityChance(byId.get(id)?.chance)}</span>`).join("")}
      </div>
    `);
  }
  menuRarityDetailsPanel.innerHTML = `
    <div class="menuRarityDetailHead">
      <span>Level</span>
      ${labels.map((l) => `<span>${l}</span>`).join("")}
    </div>
    ${rows.join("")}
  `;
}

function refreshMenuRarityPanel(progress = readMapProgress()){
  const level = getRarityUpgradeLevel(progress);
  const nextLevel = Math.min(level + 1, RARITY_UPGRADE_MAX_LEVEL);
  const table = getSpecialRarityTableAtLevel(level);
  const nextTable = getSpecialRarityTableAtLevel(nextLevel);
  const tableById = new Map(table.map((row) => [String(row.id), row]));
  const nextById = new Map(nextTable.map((row) => [String(row.id), row]));
  setSpecialRarityUpgradeLevel(level);
  syncHudRarityLevel(level);
  refreshMenuTotalStars(progress);

  if (menuRarityPanel) {
    const rarityRows = menuRarityPanel.querySelectorAll("[data-rarity-id]");
    for (const rowEl of rarityRows) {
      const rarityId = String(rowEl.getAttribute("data-rarity-id") || "").trim();
      if (!rarityId) continue;
      const pctEl = rowEl.querySelector("[data-rarity-pct]");
      const deltaEl = rowEl.querySelector("[data-rarity-delta]");
      if (!pctEl) continue;
      const row = tableById.get(rarityId);
      pctEl.textContent = formatRarityChance(row?.chance);
      if (deltaEl) {
        const deltaPct = ((nextById.get(rarityId)?.chance ?? 0) - (row?.chance ?? 0)) * 100;
        deltaEl.textContent = formatRarityDelta(deltaPct);
        deltaEl.classList.remove("up", "down", "flat");
        if (Math.abs(deltaPct) < 1e-6) deltaEl.classList.add("flat");
        else if (deltaPct > 0) deltaEl.classList.add("up");
        else deltaEl.classList.add("down");
      }
    }
  }

  if (menuRarityUpgradeBtn) {
    const state = getRarityUpgradeAvailability(progress);
    if (state.maxed) {
      menuRarityUpgradeBtn.disabled = true;
      menuRarityUpgradeBtn.innerHTML = `<span>MAXED</span>`;
    } else {
      menuRarityUpgradeBtn.disabled = state.available < (state.cost ?? Infinity);
      menuRarityUpgradeBtn.innerHTML = `<span>Upgrade</span><span>${state.cost}\u2605</span>`;
    }
  }
  syncRarityUpgradeIntro(progress);
  syncGameOverUpgradeAvailability(progress);
  renderMenuRarityDetailsPanel(level);
}


function updateMapProgressMaxWave(mapCardIndex, wave){
  const idx = Math.max(0, Math.min(MAP_CARD_COUNT - 1, Math.floor(Number(mapCardIndex) || 0)));
  const maxWave = Math.max(0, Math.floor(Number(wave) || 0));
  const progress = readMapProgress();
  progress.maps[idx].maxWave = Math.max(progress.maps[idx].maxWave, maxWave);
  writeMapProgress(progress);
}

function normalizeCustomMapName(name){
  const raw = String(name || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim();
  if (!raw) return "Custom Map";
  return raw.slice(0, 48);
}

function createDefaultCustomMapsStore(){
  return {
    schema: CUSTOM_MAPS_SCHEMA,
    maps: []
  };
}

function normalizeCustomMapsStore(raw){
  const base = createDefaultCustomMapsStore();
  if (!raw || typeof raw !== "object") return base;
  if (Math.floor(Number(raw.schema) || 0) !== CUSTOM_MAPS_SCHEMA) return base;
  const rows = Array.isArray(raw.maps) ? raw.maps.slice(0, MAX_CUSTOM_MAPS) : [];
  base.maps = rows
    .filter(r => r && typeof r === "object")
    .map(r => ({
      id: String(r.id || `cm_${Date.now()}_${Math.floor(Math.random() * 10000)}`).slice(0, MAX_CUSTOM_MAP_ID_LENGTH),
      name: normalizeCustomMapName(r.name),
      code: String(r.code || "").trim().slice(0, MAX_MAP_CODE_LENGTH),
      lastPlayedAt: Math.max(0, Math.floor(Number(r.lastPlayedAt) || 0)),
      createdAt: Math.max(0, Math.floor(Number(r.createdAt) || 0))
    }))
    .filter(r => r.code.length > 0);
  return base;
}

function readCustomMapsStore(){
  try {
    const raw = localStorage.getItem(CUSTOM_MAPS_KEY);
    if (!raw) return createDefaultCustomMapsStore();
    return normalizeCustomMapsStore(JSON.parse(raw));
  } catch (_) {
    return createDefaultCustomMapsStore();
  }
}

function writeCustomMapsStore(data){
  try {
    localStorage.setItem(CUSTOM_MAPS_KEY, JSON.stringify(normalizeCustomMapsStore(data)));
  } catch (_) {}
}

function upsertPlayedCustomMap({ name, code }){
  const safeName = normalizeCustomMapName(name);
  const safeCode = String(code || "").trim().slice(0, MAX_MAP_CODE_LENGTH);
  if (!safeCode) return;
  const store = readCustomMapsStore();
  const nowTs = Date.now();
  const idx = store.maps.findIndex(m => m.code === safeCode);
  if (idx >= 0) {
    store.maps[idx].name = safeName;
    store.maps[idx].lastPlayedAt = nowTs;
  } else {
    store.maps.unshift({
      id: `cm_${nowTs}_${Math.floor(Math.random() * 100000)}`,
      name: safeName,
      code: safeCode,
      lastPlayedAt: nowTs,
      createdAt: nowTs
    });
  }
  store.maps.sort((a, b) => (b.lastPlayedAt - a.lastPlayedAt) || (b.createdAt - a.createdAt));
  store.maps = store.maps.slice(0, 100);
  writeCustomMapsStore(store);
}

function formatPlayedAt(ts){
  if (!Number.isFinite(ts) || ts <= 0) return "Unknown";
  try {
    return new Date(ts).toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch (_) {
    return "Unknown";
  }
}

function handleGameOverMainMenu(){
  if (!game.isCustomMapRun) {
    updateMapProgressMaxWave(game.mapIndex, game.getStatsSnapshot().maxWaveSeen);
  }
  MUSIC.onGameOver({ reason: "main_menu" });
  MUSIC.setScene("menu");
  closePauseMenuVisual();
  showMainMenu();
}

function bindGameplayEvents(){
  game.onEvent(GAME_EVENTS.CAMPAIGN_CLEARED, handleCampaignClear);
  game.onEvent(GAME_EVENTS.GAME_OVER_MAIN_MENU, handleGameOverMainMenu);
  game.onEvent(GAME_EVENTS.RUN_STARTED, () => {
    MUSIC.onRunStarted();
    MUSIC.setScene("game");
  });
  game.onEvent(GAME_EVENTS.RUN_RESTARTED, () => {
    MUSIC.onRunRestarted();
    MUSIC.setScene("game");
  });
  game.onEvent(GAME_EVENTS.GAME_OVER, () => {
    MUSIC.onGameOver();
    MUSIC.setScene("menu");
    syncGameOverUpgradeAvailability(readMapProgress());
  });
  game.onEvent(GAME_EVENTS.WAVE_STARTED, (payload) => {
    const waveNum = Math.max(1, Math.floor(Number(payload?.waveNum) || 1));
    const composition = Array.isArray(payload?.composition) ? payload.composition : [];
    const isBossWave = !!payload?.isBossWave
      || composition.some(part => String(part?.type || "") === "boss")
      || ((waveNum % 10) === 0);
    MUSIC.onWaveStart({ waveNum, isBossWave });
  });
  game.onEvent(GAME_EVENTS.WAVE_ENDED, (payload) => {
    const waveNum = Math.max(1, Math.floor(Number(payload?.waveNum) || 1));
    const isBossWave = !!payload?.isBossWave || ((waveNum % 10) === 0);
    MUSIC.onWaveEnd({ waveNum, isBossWave });
  });
  game.onEvent(GAME_EVENTS.CORE_DAMAGED, (payload) => {
    MUSIC.onCoreDamaged(payload || {});
  });
}

function handleCampaignClear(payload){
  if (payload?.isCustomMapRun) return;
  const idx = Math.max(0, Math.min(MAP_CARD_COUNT - 1, Math.floor(Number(payload?.mapIndex) || 0)));
  const stars = payload?.stars && typeof payload.stars === "object" ? payload.stars : {};
  const maxWave = Math.max(0, Math.floor(Number(payload?.maxWave) || 0));
  const progress = readMapProgress();
  const item = progress.maps[idx];
  item.maxWave = Math.max(item.maxWave, maxWave);
  item.stars.star1 = item.stars.star1 || !!stars.star1;
  item.stars.star2 = item.stars.star2 || !!stars.star2;
  item.stars.star3 = item.stars.star3 || !!stars.star3;
  item.stars.star4 = item.stars.star4 || !!stars.star4;
  item.stars.star5 = item.stars.star5 || !!stars.star5;
  writeMapProgress(progress);
  progressionState = applyCampaignClearToProgression(progressionState, {
    mapIndex: idx,
    stars,
    maxWave
  });
  writeProgressionState(progressionState);
  syncMenuCodexEntryLocks();
  refreshMenuRarityPanel(progress);
}

function isMapUnlocked(mapIndex, progress){
  return isMapCardUnlockedByProgression(mapIndex, progress, progressionState);
}

function escapeHtml(text){
  return String(text || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;");
}

function getMapTargetWave(cardIndex, entry = null){
  if (Number.isFinite(Number(entry?.targetWave))) {
    return Math.max(1, Math.floor(Number(entry.targetWave)));
  }
  if (typeof CONTENT_REGISTRY?.maps?.getTargetWaveByCardIndex === "function") {
    return CONTENT_REGISTRY.maps.getTargetWaveByCardIndex(cardIndex);
  }
  const idx = Math.max(0, Math.floor(Number(cardIndex) || 0));
  return Math.max(100, 100 + idx * 5);
}

function getStarConditionText(starNo, targetWave){
  const tw = Math.max(1, Math.floor(Number(targetWave) || 100));
  if (starNo === 1) return `Clear wave ${tw} or higher.`;
  if (starNo === 2) return `Clear wave ${tw}+ without core HP loss.`;
  if (starNo === 3) return `Clear wave ${tw}+ without buying Sniper Tower.`;
  if (starNo === 4) return `Clear wave ${tw}+ while never having 2 towers of the same type.`;
  return `Clear wave ${tw}+ with No Prestige (no tower reaches level 21).`;
}

function renderStarNode(starClass, lit, starNo, targetWave){
  const done = lit ? `<span class="mapStarDone">Done</span>` : "";
  return `
    <span class="mapStarWrap ${starClass}">
      <span class="mapStar ${starClass} ${lit ? "lit" : ""}">★</span>
      <span class="mapStarTip">${escapeHtml(getStarConditionText(starNo, targetWave))}${done}</span>
    </span>
  `;
}

function createEmptyEditorGrid(){
  return Array.from({ length: MAP_EDITOR_H }, () => Array.from({ length: MAP_EDITOR_W }, () => 0));
}

function cloneEditorGrid(grid){
  return Array.from({ length: MAP_EDITOR_H }, (_, y) => {
    const row = Array.isArray(grid?.[y]) ? grid[y] : [];
    return Array.from({ length: MAP_EDITOR_W }, (_, x) => {
      const v = Math.floor(Number(row[x]) || 0);
      if (v === 1 || v === 2) return v;
      return 0;
    });
  });
}

function resetMapEditorBlank(){
  mapEditorState.grid = createEmptyEditorGrid();
  mapEditorState.spawn = null;
  mapEditorState.core = null;
  mapEditorState.hover = null;
  mapEditorState.dragPaint = false;
  setMapEditorTool("path");
  if (mapEditorNameInput) mapEditorNameInput.value = "Custom Map";
  refreshMapEditorStatus();
  renderMapEditor();
}

function setMapEditorStatus(text, isError = false){
  if (!mapEditorStatus) return;
  mapEditorStatus.textContent = text || "";
  mapEditorStatus.style.color = isError ? "rgba(248,113,113,0.98)" : "rgba(187,247,208,0.96)";
}

function setMapEditorTool(tool){
  mapEditorState.tool = tool;
  const pairs = [
    [mapEditorToolPathBtn, "path"],
    [mapEditorToolSpawnBtn, "spawn"],
    [mapEditorToolCoreBtn, "core"],
    [mapEditorToolObstacleBtn, "obstacle"],
    [mapEditorToolEraseBtn, "erase"]
  ];
  for (const [btn, id] of pairs) {
    if (!btn) continue;
    btn.classList.toggle("active", id === tool);
  }
}

function mapEditorGetMetrics(){
  if (!mapEditorCanvas) return null;
  const rect = mapEditorCanvas.getBoundingClientRect();
  if (rect.width <= 2 || rect.height <= 2) return null;
  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.max(2, Math.floor(rect.width * dpr));
  const targetH = Math.max(2, Math.floor(rect.height * dpr));
  if (mapEditorCanvas.width !== targetW || mapEditorCanvas.height !== targetH) {
    mapEditorCanvas.width = targetW;
    mapEditorCanvas.height = targetH;
  }
  const pad = Math.max(12, Math.floor(Math.min(targetW, targetH) * 0.03));
  const cell = Math.max(8, Math.floor(Math.min((targetW - pad * 2) / MAP_EDITOR_W, (targetH - pad * 2) / MAP_EDITOR_H)));
  const gridW = cell * MAP_EDITOR_W;
  const gridH = cell * MAP_EDITOR_H;
  const ox = Math.floor((targetW - gridW) * 0.5);
  const oy = Math.floor((targetH - gridH) * 0.5);
  return { rect, dpr, cell, gridW, gridH, ox, oy, targetW, targetH };
}

function mapEditorPointToCell(ev){
  const m = mapEditorGetMetrics();
  if (!m) return null;
  const px = (ev.clientX - m.rect.left) * m.dpr;
  const py = (ev.clientY - m.rect.top) * m.dpr;
  if (px < m.ox || py < m.oy || px >= m.ox + m.gridW || py >= m.oy + m.gridH) return null;
  const gx = Math.floor((px - m.ox) / m.cell);
  const gy = Math.floor((py - m.oy) / m.cell);
  if (gx < 0 || gy < 0 || gx >= MAP_EDITOR_W || gy >= MAP_EDITOR_H) return null;
  return { x: gx, y: gy };
}

function mapEditorApplyTool(cell){
  if (!cell) return;
  const { x, y } = cell;
  if (mapEditorState.tool === "path") {
    mapEditorState.grid[y][x] = 1;
    return;
  }
  if (mapEditorState.tool === "obstacle") {
    mapEditorState.grid[y][x] = 2;
    return;
  }
  if (mapEditorState.tool === "erase") {
    mapEditorState.grid[y][x] = 0;
    if (mapEditorState.spawn && mapEditorState.spawn.x === x && mapEditorState.spawn.y === y) mapEditorState.spawn = null;
    if (mapEditorState.core && mapEditorState.core.x === x && mapEditorState.core.y === y) mapEditorState.core = null;
    return;
  }
  if (mapEditorState.tool === "spawn") {
    mapEditorState.spawn = { x, y };
    return;
  }
  if (mapEditorState.tool === "core") {
    mapEditorState.core = { x, y };
  }
}

function mapEditorPathCount(){
  let total = 0;
  for (let y = 0; y < MAP_EDITOR_H; y += 1) {
    for (let x = 0; x < MAP_EDITOR_W; x += 1) {
      if (mapEditorState.grid[y][x] === 1) total += 1;
    }
  }
  return total;
}

function mapEditorIsPassable(x, y){
  if (x < 0 || y < 0 || x >= MAP_EDITOR_W || y >= MAP_EDITOR_H) return false;
  if (mapEditorState.grid[y][x] === 1) return true;
  if (mapEditorState.spawn && x === mapEditorState.spawn.x && y === mapEditorState.spawn.y) return true;
  if (mapEditorState.core && x === mapEditorState.core.x && y === mapEditorState.core.y) return true;
  return false;
}

function mapEditorConnected(){
  if (!mapEditorState.spawn || !mapEditorState.core) return false;
  const start = mapEditorState.spawn;
  const goal = mapEditorState.core;
  const q = [{ x: start.x, y: start.y }];
  const seen = new Set([`${start.x},${start.y}`]);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (q.length) {
    const cur = q.shift();
    if (cur.x === goal.x && cur.y === goal.y) return true;
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      if (!mapEditorIsPassable(nx, ny)) continue;
      seen.add(key);
      q.push({ x: nx, y: ny });
    }
  }
  return false;
}

function buildMapDefFromEditor(){
  if (!mapEditorState.spawn || !mapEditorState.core) return null;
  const grid = cloneEditorGrid(mapEditorState.grid);
  const spawn = { x: mapEditorState.spawn.x, y: mapEditorState.spawn.y };
  const core = { x: mapEditorState.core.x, y: mapEditorState.core.y };
  grid[spawn.y][spawn.x] = 1;
  grid[core.y][core.x] = 1;
  return {
    name: normalizeCustomMapName(mapEditorNameInput?.value || "Custom Map"),
    gridW: MAP_EDITOR_W,
    gridH: MAP_EDITOR_H,
    entrance: spawn,
    exit: core,
    grid,
    hazards: []
  };
}

function validateMapEditorState(){
  const issues = [];
  const pathCount = mapEditorPathCount();
  if (!mapEditorState.spawn) issues.push("Spawn is required.");
  if (!mapEditorState.core) issues.push("Core is required.");
  if (pathCount < MAP_EDITOR_MIN_PATH) {
    issues.push(`At least ${MAP_EDITOR_MIN_PATH} path cells required (${pathCount}).`);
  }
  if (mapEditorState.spawn && mapEditorState.core && mapEditorState.spawn.x === mapEditorState.core.x && mapEditorState.spawn.y === mapEditorState.core.y) {
    issues.push("Spawn and Core cannot be on the same tile.");
  }
  const connected = mapEditorState.spawn && mapEditorState.core && mapEditorConnected();
  if (mapEditorState.spawn && mapEditorState.core && !connected) {
    issues.push("Spawn and Core must be connected by passable tiles.");
  }
  const mapDef = buildMapDefFromEditor();
  mapEditorState.route = [];
  if (mapDef) {
    const gameMap = new GameMap(mapDef);
    mapEditorState.route = connected ? gameMap.path : [];
    if (!Array.isArray(gameMap.path) || gameMap.path.length < 2) {
      issues.push("Path resolver could not build a valid route.");
    }
  }
  return {
    ok: issues.length === 0,
    issues,
    pathCount
  };
}

function refreshMapEditorStatus(){
  const v = validateMapEditorState();
  if (!v.ok) {
    setMapEditorStatus(v.issues[0], true);
    return v;
  }
  setMapEditorStatus(`Ready · ${v.pathCount} painted path cells · ${mapEditorState.route.length - 1} steps from spawn to core.`, false);
  return v;
}

function renderMapEditor(){
  if (!mapEditorCanvas) return;
  const m = mapEditorGetMetrics();
  if (!m) return;
  const ctx = mapEditorCanvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, m.targetW, m.targetH);
  ctx.fillStyle = "rgba(2,6,23,0.96)";
  ctx.fillRect(0, 0, m.targetW, m.targetH);

  ctx.fillStyle = "rgba(125,211,252,0.88)";
  ctx.font = `${Math.max(10, Math.floor(m.cell * 0.34))}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let x = 0; x < MAP_EDITOR_W; x += 1) {
    const px = m.ox + x * m.cell + m.cell * 0.5;
    ctx.fillText(MAP_EDITOR_X_CODES[x], px, m.oy - Math.max(10, Math.floor(m.cell * 0.35)));
  }
  ctx.textAlign = "right";
  for (let y = 0; y < MAP_EDITOR_H; y += 1) {
    const py = m.oy + y * m.cell + m.cell * 0.5;
    ctx.fillText(MAP_EDITOR_Y_CODES[y], m.ox - Math.max(8, Math.floor(m.cell * 0.3)), py);
  }

  for (let y = 0; y < MAP_EDITOR_H; y += 1) {
    for (let x = 0; x < MAP_EDITOR_W; x += 1) {
      const px = m.ox + x * m.cell;
      const py = m.oy + y * m.cell;
      const cellType = mapEditorState.grid[y][x];
      const isPath = cellType === 1;
      const isObstacle = cellType === 2;
      ctx.fillStyle = isPath
        ? "rgba(56,189,248,0.32)"
        : (isObstacle ? "rgba(251,146,60,0.22)" : "rgba(15,23,42,0.78)");
      ctx.fillRect(px, py, m.cell, m.cell);
      ctx.strokeStyle = "rgba(148,163,184,0.25)";
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, m.cell - 1, m.cell - 1);
    }
  }

  const route = mapEditorState.route || [];
  if (route.length > 1) {
    ctx.strokeStyle = "#b4f7d2";
    ctx.lineWidth = Math.max(2, m.cell * .075);
    ctx.beginPath();
    route.forEach(({ x, y }, i) => {
      const px = m.ox + (x + .5) * m.cell, py = m.oy + (y + .5) * m.cell;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = "#dbffea";
    for (let i = 2; i < route.length; i += 3) {
      const a = route[i - 1], b = route[i], dx = b.x - a.x, dy = b.y - a.y;
      ctx.save(); ctx.translate(m.ox + (a.x + .5 + dx * .5) * m.cell, m.oy + (a.y + .5 + dy * .5) * m.cell);
      ctx.rotate(Math.atan2(dy, dx)); ctx.beginPath();
      ctx.moveTo(.16 * m.cell, 0); ctx.lineTo(-.1 * m.cell, -.13 * m.cell); ctx.lineTo(-.1 * m.cell, .13 * m.cell);
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  const drawMarker = (pos, text, color) => {
    const px = m.ox + pos.x * m.cell;
    const py = m.oy + pos.y * m.cell;
    ctx.fillStyle = color;
    ctx.fillRect(px + 2, py + 2, m.cell - 4, m.cell - 4);
    ctx.fillStyle = "rgba(2,6,23,0.95)";
    ctx.font = `${Math.max(12, Math.floor(m.cell * 0.52))}px Rajdhani, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, px + m.cell * 0.5, py + m.cell * 0.53);
  };

  if (mapEditorState.spawn) drawMarker(mapEditorState.spawn, "S", "rgba(74,222,128,0.95)");
  if (mapEditorState.core) drawMarker(mapEditorState.core, "C", "rgba(248,113,113,0.95)");

  if (mapEditorState.hover) {
    const px = m.ox + mapEditorState.hover.x * m.cell;
    const py = m.oy + mapEditorState.hover.y * m.cell;
    ctx.strokeStyle = "rgba(251,191,36,0.96)";
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 1, m.cell - 2, m.cell - 2);
  }
}

function encodeEditorMapCode(){
  if (!mapEditorState.spawn || !mapEditorState.core) throw new Error("Spawn and Core are required for export.");
  const tokens = [];
  tokens.push(`${MAP_EDITOR_X_CODES[mapEditorState.spawn.x]}${MAP_EDITOR_Y_CODES[mapEditorState.spawn.y]}S`);
  tokens.push(`${MAP_EDITOR_X_CODES[mapEditorState.core.x]}${MAP_EDITOR_Y_CODES[mapEditorState.core.y]}C`);
  for (let y = 0; y < MAP_EDITOR_H; y += 1) {
    for (let x = 0; x < MAP_EDITOR_W; x += 1) {
      if (mapEditorState.grid[y][x] === 1) {
        tokens.push(`${MAP_EDITOR_X_CODES[x]}${MAP_EDITOR_Y_CODES[y]}W`);
      } else if (mapEditorState.grid[y][x] === 2) {
        tokens.push(`${MAP_EDITOR_X_CODES[x]}${MAP_EDITOR_Y_CODES[y]}O`);
      }
    }
  }
  const mapName = normalizeCustomMapName(mapEditorNameInput?.value || "Custom Map");
  return `ARMTD1|N=${encodeURIComponent(mapName)}|D=${tokens.join(",")}`;
}

function parseMapCode(rawCode){
  const raw = String(rawCode || "").trim();
  if (!raw) throw new Error("Empty map code.");
  if (raw.length > MAX_MAP_CODE_LENGTH) throw new Error("Map code is too long.");
  let mapName = "Custom Map";
  let dataPart = raw;

  if (raw.startsWith("ARMTD1|")) {
    const segments = raw.split("|").slice(1);
    for (const seg of segments) {
      const [k, ...rest] = seg.split("=");
      const value = rest.join("=");
      if (k === "N") {
        try { mapName = normalizeCustomMapName(decodeURIComponent(value || "")); } catch (_) {}
      }
      if (k === "D") dataPart = value || "";
    }
  } else if (raw.includes(":")) {
    dataPart = raw.slice(raw.indexOf(":") + 1);
  }

  const parts = dataPart.split(",").map(p => p.trim()).filter(Boolean);
  if (!parts.length) throw new Error("Invalid map code.");
  if (parts.length > (MAP_EDITOR_W * MAP_EDITOR_H + 2)) throw new Error("Map code has too many cells.");

  const nextGrid = createEmptyEditorGrid();
  let spawn = null;
  let core = null;

  for (const token of parts) {
    const m = token.match(/^([a-t])([0-9!?#*=])([scwo])$/i);
    if (!m) continue;
    const x = MAP_EDITOR_X_CODES.indexOf(String(m[1]).toLowerCase());
    const y = MAP_EDITOR_Y_CODES.indexOf(m[2]);
    if (x < 0 || y < 0) continue;
    const t = String(m[3]).toUpperCase();
    if (t === "S") spawn = { x, y };
    if (t === "C") core = { x, y };
    if (t === "W") nextGrid[y][x] = 1;
    if (t === "O") nextGrid[y][x] = 2;
  }

  if (!spawn || !core) throw new Error("Code must include both Spawn (S) and Core (C).");
  return { name: mapName, grid: nextGrid, spawn, core };
}

function decodeEditorMapCode(code){
  const raw = String(code || "").trim();
  const parsed = parseMapCode(raw);
  mapEditorState.grid = parsed.grid;
  mapEditorState.spawn = parsed.spawn;
  mapEditorState.core = parsed.core;
  if (mapEditorNameInput) mapEditorNameInput.value = normalizeCustomMapName(parsed.name);
}

function openMapCodeModal(mode, code = ""){
  mapEditorCodeMode = mode;
  if (!mapCodeBack) return false;
  if (mapCodeTitle) mapCodeTitle.textContent = mode === "import" ? "Import Map Code" : "Export Map Code";
  if (mapCodeSub) mapCodeSub.textContent = mode === "import"
    ? "Paste a map code and press Load."
    : "Copy and share this map code.";
  if (mapCodeInput) {
    mapCodeInput.value = code || "";
    mapCodeInput.readOnly = mode !== "import";
  }
  if (mapCodeCopyBtn) mapCodeCopyBtn.style.display = mode === "import" ? "none" : "";
  if (mapCodeApplyBtn) mapCodeApplyBtn.style.display = mode === "import" ? "" : "none";
  mapCodeBack.classList.remove("hidden");
  if (mapCodeInput) {
    mapCodeInput.focus();
    mapCodeInput.select();
  }
  return true;
}

function closeMapCodeModal(){
  mapEditorCodeMode = null;
  if (!mapCodeBack) return;
  mapCodeBack.classList.add("hidden");
}

function isMainMenuOpen(){
  return bodyEl.classList.contains("mainMenuOpen");
}

function setMenuRouteState(mode){
  bodyEl.classList.remove("mainMenuOpen", "mapSelectOpen", "customMapsOpen", "mapEditorOpen");
  if (mode === "game") return;
  bodyEl.classList.add("mainMenuOpen");
  if (mode === "mapSelect") bodyEl.classList.add("mapSelectOpen");
  if (mode === "customMaps") {
    bodyEl.classList.add("mapSelectOpen");
    bodyEl.classList.add("customMapsOpen");
  }
  if (mode === "mapEditor") {
    bodyEl.classList.add("mapSelectOpen");
    bodyEl.classList.add("mapEditorOpen");
  }
}

function showMainMenu(){
  closeMenuCodexDetail();
  setMenuRouteState("main");
  hideCustomMaps();
  hideMapEditorPage();
  hideMapSelect();
  setRarityPreviewVisible(false);
  MUSIC.setScene("menu");
  if (tutorialController) tutorialController.onEnterMainMenu();
  refreshMenuRarityPanel();
  updateContinueButton();
}

function hideMainMenu(){
  closeMenuCodexDetail();
  setRarityPreviewVisible(false);
  if (menuRarityDetailsPanel) menuRarityDetailsPanel.classList.add("hidden");
  applyRarityUpgradeLevel();
  setMenuRouteState("game");
  hideCustomMaps();
  hideMapEditorPage();
  hideMapSelect();
  MUSIC.setScene("game");
  if (tutorialController) tutorialController.onEnterGameplay();
}

function hasStartGoldRewardClaimed(){
  try {
    return localStorage.getItem(START_GOLD_REWARD_KEY) === "1";
  } catch (_) {
    return false;
  }
}

function claimStartGoldReward(){
  try {
    localStorage.setItem(START_GOLD_REWARD_KEY, "1");
  } catch (_) {}
}

function getStartGoldRewardText(claimed){
  if (claimed) return `Starting Gold +${START_GOLD_REWARD_BONUS} Permanent • Reward Claimed`;
  return `Complete the first-map tutorial to unlock Starting Gold +${START_GOLD_REWARD_BONUS}.`;
}

const MENU_CODEX_DETAIL_DATA = {
  "tower:archer": {
    group: "Tower",
    title: "Archer Tower",
    visual: { kind: "tower", image: "assets/archer.png" },
    rows: [
      { k: "Auto", v: "Fast single-target physical arrows, reliable for early wave cleanup." },
      { k: "Skill", v: "Loads a stronger follow-up shot to burst priority enemies." },
      { k: "Prestige", v: "For 16.2s, all Archers gain Attack Speed x5.20." }
    ],
    notes: [
      "Choose a lane that gives the Archer several shots at the same target or lines enemies up behind it."
    ]
  },
  "tower:mage": {
    group: "Tower",
    title: "Mage Tower",
    visual: { kind: "tower", image: "assets/mage.png" },
    rows: [
      { k: "Auto", v: "Casts steady magic bolts early game, then stops basic attacking after Level 21." },
      { k: "Skill", v: "Chain Bolt jumps across nearby enemies for wave control." },
      { k: "Prestige", v: "For 21.6s, nearby other towers gain Mana x8.80; Mage stops auto-attacking." }
    ],
    notes: [
      "Important: after Level 21, Mage play is skill/aura-driven instead of auto-hit driven.",
      "Use it when you want magic control and scaling utility together."
    ]
  },
  "tower:breaker": {
    group: "Tower",
    title: "Breaker Tower",
    visual: { kind: "tower", image: "assets/breaker.png" },
    rows: [
      { k: "Auto", v: "Naturally shreds armor with each hit." },
      { k: "Skill", v: "Shatter blast punishes armored packs and opens burst windows." },
      { k: "Prestige", v: "For 17.4s, every attack hits all enemies in range for x1.45 damage." }
    ],
    notes: [
      "Primary anti-armor role in most team comps.",
      "Pairs well with physical carries that need armor broken first."
    ]
  },
  "tower:blizzard": {
    group: "Tower",
    title: "Blizzard Tower",
    visual: { kind: "tower", image: "assets/blizzard.png" },
    rows: [
      { k: "Auto", v: "Applies slow every hit to shape enemy path tempo." },
      { k: "Skill", v: "Frost pulse adds area slow plus magic pressure." },
      { k: "Prestige", v: "For 18.6s, direct hits root an unfrozen target for 3.0s and apply Frostbite DOT." }
    ],
    notes: [
      "Core crowd-control pick.",
      "Best used to create safe windows for high-damage towers."
    ]
  },
  "tower:poison": {
    group: "Tower",
    title: "Poison Tower",
    visual: { kind: "tower", image: "assets/poison.png" },
    rows: [
      { k: "Auto", v: "Each attack applies Poison based on that shot's damage." },
      { k: "Skill", v: "Multiplies current Poison on hit targets; if none exists, applies base Poison." },
      { k: "Prestige", v: "Bomb and passing projectile multiply existing Poison x3.60 across enemies." }
    ],
    notes: [
      "Excels in sustained fights.",
      "Needs time-on-target to reach full value."
    ]
  },
  "tower:sniper": {
    group: "Tower",
    title: "Sniper Tower",
    visual: { kind: "tower", image: "assets/sniper.png" },
    rows: [
      { k: "Auto", v: "Very long-range heavy single shots." },
      { k: "Skill", v: "Overlevel grants permanent secondary growth, now scaling with Magic." },
      { k: "Prestige", v: "Carepackage pays instant gold based on the current wave: 34 × (80 + 24 × wave)." }
    ],
    notes: [
      "High impact on priority targets.",
      "Best on lanes where long range can stay active constantly."
    ]
  },
  "tower:peel": {
    group: "Tower",
    title: "Peel Tower",
    visual: { kind: "tower", image: "assets/peel.png" },
    rows: [
      { k: "Auto", v: "Fires support links that buff allied towers." },
      { k: "Skill", v: "Core Uplink banks Core HP and gold until the field is clear. Core HP can grow above its starting value." },
      { k: "Prestige", v: "Randomly grants +1 level to up to 2 other prestige towers." }
    ],
    notes: [
      "Place Peel near allies for its first support link. A nearby Prestige Mage can accelerate its mana generation.",
      "Calling the next wave early delays the payout until all enemies are gone."
    ]
  },
  "mob:runner": {
    group: "Mob",
    title: "Runner",
    visual: { kind: "mob", mobType: "runner" },
    rows: [
      { k: "Role", v: "Fast baseline enemy used as the main lane pressure unit." },
      { k: "Pressure", v: "Punishes weak cleanup and late retargeting." },
      { k: "Counter", v: "Reliable single-target towers and path control." }
    ],
    notes: [
      "Appears frequently, defines pacing.",
      "Can become dangerous in high-density waves."
    ]
  },
  "mob:tank": {
    group: "Mob",
    title: "Tank",
    visual: { kind: "mob", mobType: "tank" },
    rows: [
      { k: "Role", v: "Durable frontline unit with high staying power." },
      { k: "Pressure", v: "Soaks burst and extends combat duration for the whole wave." },
      { k: "Counter", v: "Armor break, sustained DPS, and timed skill bursts." }
    ],
    notes: [
      "Gives cover to faster mobs behind it."
    ]
  },
  "mob:siphon": {
    group: "Mob",
    title: "Siphon",
    visual: { kind: "mob", mobType: "siphon" },
    rows: [
      { k: "Role", v: "Utility enemy that burns nearby tower mana." },
      { k: "Pressure", v: "Disrupts skill cycles and prestige uptime." },
      { k: "Counter", v: "Early focus fire before it reaches your core setup." }
    ],
    notes: [
      "Aura pressure is stronger in dense fights."
    ]
  },
  "mob:boss": {
    group: "Mob",
    title: "Boss",
    visual: { kind: "mob", mobType: "boss" },
    rows: [
      { k: "Role", v: "Wave anchor with advanced survivability." },
      { k: "Pressure", v: "Can cleanse debuffs, heal, and summon adds." },
      { k: "Counter", v: "Layered control plus coordinated burst windows." }
    ],
    notes: [
      `Wave ${FIRST_BOSS_WAVE}: ${FIRST_BOSS_BRIEFING}`
    ]
  },
  "effect:armored": {
    group: "Mob Effect",
    title: "Armored",
    visual: { kind: "effect", affixId: "armored", sampleMob: "tank" },
    rows: [
      { k: "Effect", v: "Adds extra armor and toughness." },
      { k: "Pressure", v: "Physical damage loses efficiency without shred support." },
      { k: "Counter", v: "Use Breaker-style armor break and mixed damage." }
    ],
    notes: [
      "Shown on a sample enemy with affix icon."
    ]
  },
  "effect:arcane": {
    group: "Mob Effect",
    title: "Arcane",
    visual: { kind: "effect", affixId: "arcane", sampleMob: "runner" },
    rows: [
      { k: "Effect", v: "Adds magic resistance and extra survival." },
      { k: "Pressure", v: "Magic burst loses value against this target." },
      { k: "Counter", v: "Shift damage profile or increase penetration support." }
    ],
    notes: [
      "Good reminder to keep mixed damage options."
    ]
  },
  "effect:swift": {
    group: "Mob Effect",
    title: "Swift",
    visual: { kind: "effect", affixId: "swift", sampleMob: "runner" },
    rows: [
      { k: "Effect", v: "Increases movement speed and slow resistance." },
      { k: "Pressure", v: "Reduces path-control value and creates leak risk." },
      { k: "Counter", v: "Front-loaded damage and hard control timing." }
    ],
    notes: [
      "Fast targets punish delayed target switching."
    ]
  },
  "effect:regen": {
    group: "Mob Effect",
    title: "Regenerating",
    visual: { kind: "effect", affixId: "regen", sampleMob: "tank" },
    rows: [
      { k: "Effect", v: "Regenerates HP while alive." },
      { k: "Pressure", v: "Low sustained DPS fails to finish targets." },
      { k: "Counter", v: "Keep continuous damage pressure and anti-tank focus." }
    ],
    notes: [
      "The longer it survives, the more value it gains."
    ]
  },
  "effect:volatile": {
    group: "Mob Effect",
    title: "Volatile",
    visual: { kind: "effect", affixId: "volatile", sampleMob: "runner" },
    rows: [
      { k: "Effect", v: "Can split pressure by spawning units on death." },
      { k: "Pressure", v: "Punishes weak cleanup and poor kill positioning." },
      { k: "Counter", v: "Prioritize stable AOE cleanup around death points." }
    ],
    notes: [
      "Treat kill timing as part of path control."
    ]
  }
};

const MENU_CODEX_TAB_ORDER = ["tower", "mob", "effect"];
const MENU_CODEX_TOWER_IDS = CONTENT_REGISTRY.towers.orderedIds.map(id => `tower:${id}`);
const MENU_CODEX_IDS_BY_TAB = {
  tower: MENU_CODEX_TOWER_IDS,
  mob: [
    "mob:runner",
    "mob:tank",
    "mob:siphon",
    "mob:boss"
  ],
  effect: [
    "effect:armored",
    "effect:arcane",
    "effect:swift",
    "effect:regen",
    "effect:volatile"
  ]
};
const MENU_CODEX_LINEAR_IDS = [
  ...MENU_CODEX_IDS_BY_TAB.tower,
  ...MENU_CODEX_IDS_BY_TAB.mob,
  ...MENU_CODEX_IDS_BY_TAB.effect
];

function getMenuCodexEntry(id){
  const key = String(id || "").trim();
  if (MENU_CODEX_DETAIL_DATA[key]) return MENU_CODEX_DETAIL_DATA[key];
  const def = key.startsWith("tower:") && CONTENT_REGISTRY.towers.get(key.slice(6));
  if (!def) return null;
  const rows = [
    { k: "Build cost", v: `${def.cost} gold` },
    { k: "Base range", v: `${def.base.Range} tiles` },
    { k: "Skill", v: def.skillName },
    { k: "Prestige", v: def.prestige?.name }
  ].filter(row => row.v);
  return { group: "Tower", title: def.name, rows,
    notes: typeof def.autoAttackDesc === "string" ? [def.autoAttackDesc] : [] };
}

function getCodexTabFromId(id){
  const key = String(id || "");
  if (key.startsWith("tower:")) return "tower";
  if (key.startsWith("mob:")) return "mob";
  if (key.startsWith("effect:")) return "effect";
  return "tower";
}

function getCodexTabButtons(){
  return [
    { tab: "tower", el: menuCodexTabTowers },
    { tab: "mob", el: menuCodexTabMobs },
    { tab: "effect", el: menuCodexTabMods }
  ];
}

function setActiveCodexTab(tabId){
  for (const row of getCodexTabButtons()) {
    if (!row.el) continue;
    row.el.classList.toggle("active", row.tab === tabId);
    row.el.setAttribute("aria-selected", row.tab === tabId ? "true" : "false");
  }
}

function getUnlockedCodexIds(){
  return MENU_CODEX_LINEAR_IDS.filter((id) => isCodexEntryUnlockedByProgression(id, progressionState));
}

function getCodexFirstUnlockedInTab(tabId){
  const list = MENU_CODEX_IDS_BY_TAB[tabId] || [];
  return list.find((id) => isCodexEntryUnlockedByProgression(id, progressionState)) || null;
}

function syncMenuCodexEntryLocks(){
  if (!menuCodexPanel) return;
  const rows = menuCodexPanel.querySelectorAll("[data-codex-id]");
  for (const row of rows) {
    if (!(row instanceof HTMLButtonElement)) continue;
    const id = String(row.getAttribute("data-codex-id") || "");
    const unlocked = isCodexEntryUnlockedByProgression(id, progressionState);
    row.disabled = !unlocked;
    row.classList.toggle("locked", !unlocked);
    row.title = unlocked ? "" : "Locked";
    const tag = row.querySelector(".menuCodexOpenTag");
    if (tag) tag.textContent = unlocked ? "Open" : "Locked";
  }
}

function getCodexNeighborId(step){
  const unlockedIds = getUnlockedCodexIds();
  const total = unlockedIds.length;
  if (total <= 0) return null;
  const idx = unlockedIds.indexOf(String(activeMenuCodexId || ""));
  if (idx < 0) return unlockedIds[0] || null;
  let nextIdx = idx + step;
  if (nextIdx < 0) nextIdx = total - 1;
  if (nextIdx >= total) nextIdx = 0;
  return unlockedIds[nextIdx];
}

function updateCodexPagerState(){
  const hasEntries = getUnlockedCodexIds().length > 0;
  if (menuCodexPrevBtn) menuCodexPrevBtn.disabled = !hasEntries;
  if (menuCodexNextBtn) menuCodexNextBtn.disabled = !hasEntries;
}

function ensureCodexCanvasSize(){
  if (!menuCodexDetailCanvas) return null;
  const rect = menuCodexDetailCanvas.getBoundingClientRect();
  if (rect.width <= 2 || rect.height <= 2) return null;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(8, Math.floor(rect.width * dpr));
  const h = Math.max(8, Math.floor(rect.height * dpr));
  if (menuCodexDetailCanvas.width !== w || menuCodexDetailCanvas.height !== h) {
    menuCodexDetailCanvas.width = w;
    menuCodexDetailCanvas.height = h;
  }
  return { w, h };
}

function drawCodexAffixIcon(ctx, affixId, cx, cy, size){
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.fillStyle = "rgba(15,23,42,0.60)";

  if (affixId === "armored") {
    ctx.beginPath();
    ctx.moveTo(0, -size*0.9);
    ctx.lineTo(size*0.7, -size*0.2);
    ctx.lineTo(size*0.45, size*0.9);
    ctx.lineTo(-size*0.45, size*0.9);
    ctx.lineTo(-size*0.7, -size*0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (affixId === "arcane") {
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-size, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (affixId === "swift") {
    ctx.beginPath();
    ctx.moveTo(-size*0.9, -size*0.5);
    ctx.lineTo(0, 0);
    ctx.lineTo(-size*0.9, size*0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -size*0.5);
    ctx.lineTo(size*0.9, 0);
    ctx.lineTo(0, size*0.5);
    ctx.stroke();
  } else if (affixId === "regen") {
    ctx.beginPath();
    ctx.moveTo(-size*0.2, -size);
    ctx.lineTo(size*0.2, -size);
    ctx.lineTo(size*0.2, -size*0.2);
    ctx.lineTo(size, -size*0.2);
    ctx.lineTo(size, size*0.2);
    ctx.lineTo(size*0.2, size*0.2);
    ctx.lineTo(size*0.2, size);
    ctx.lineTo(-size*0.2, size);
    ctx.lineTo(-size*0.2, size*0.2);
    ctx.lineTo(-size, size*0.2);
    ctx.lineTo(-size, -size*0.2);
    ctx.lineTo(-size*0.2, -size*0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (affixId === "volatile") {
    ctx.beginPath();
    for (let i=0; i<6; i+=1) {
      const a = (Math.PI * 2 * i) / 6;
      const r = (i % 2 === 0) ? size : size * 0.45;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawCodexMobPreview(mobType, affixId = null){
  const sizeInfo = ensureCodexCanvasSize();
  if (!sizeInfo || !menuCodexDetailCanvas) return;
  const ctx = menuCodexDetailCanvas.getContext("2d");
  if (!ctx) return;
  const { w, h } = sizeInfo;


  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "rgba(2,6,23,0.98)");
  bg.addColorStop(1, "rgba(15,23,42,0.92)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.54;
  const cy = h * 0.56;
  const radius = enemyRadius(mobType, Math.min(w, h) * .7);
  drawEnemyBody(ctx, mobType, cx, cy, radius);

  const hpW = radius * 2.0;
  const hpX = cx - hpW * 0.5;
  const hpY = cy - radius - Math.max(16, radius * 0.48);
  ctx.fillStyle = "rgba(34,197,94,0.78)";
  ctx.fillRect(hpX, hpY, hpW * 0.78, 5);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(hpX + hpW * 0.78, hpY, hpW * 0.22, 5);
  ctx.strokeStyle = "rgba(15,23,42,0.85)";
  ctx.lineWidth = 1;
  ctx.strokeRect(hpX, hpY, hpW, 5);

  if (affixId) {
    const badgeR = Math.max(16, radius * 0.66);
    const bx = cx + radius * 0.98;
    const by = cy - radius * 0.84;
    ctx.fillStyle = "rgba(15,23,42,0.72)";
    ctx.beginPath();
    ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.84)";
    ctx.lineWidth = Math.max(2, badgeR * 0.12);
    ctx.beginPath();
    ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
    ctx.stroke();
    drawCodexAffixIcon(ctx, affixId, bx, by, badgeR * 0.64);
  }

  const label = String(mobType || "runner").toUpperCase();
  ctx.font = `700 ${Math.max(12, Math.floor(radius * 0.36))}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = `rgba(186,230,253,${MENU_CODEX_DRAW_ALPHA})`;
  ctx.fillText(label, Math.max(12, w * 0.05), Math.max(10, h * 0.06));
}

function renderMenuCodexVisual(entry){
  if (!menuCodexDetailImage || !menuCodexDetailCanvas) return;
  if (!entry?.visual) {
    menuCodexDetailImage.style.display = "none";
    menuCodexDetailCanvas.style.display = "none";
    return;
  }
  const visual = entry.visual;
  if (visual.kind === "tower") {
    menuCodexDetailCanvas.style.display = "none";
    menuCodexDetailImage.style.display = "block";
    menuCodexDetailImage.src = visual.image;
    return;
  }
  menuCodexDetailImage.style.display = "none";
  menuCodexDetailCanvas.style.display = "block";
  if (visual.kind === "mob") {
    drawCodexMobPreview(visual.mobType || "runner", null);
    return;
  }
  if (visual.kind === "effect") {
    drawCodexMobPreview(visual.sampleMob || "runner", visual.affixId || null);
  }
}

function closeMenuCodexDetail(){
  activeMenuCodexId = null;
  bodyEl.classList.remove("menuCodexDetailOpen");
  setActiveCodexTab("tower");
  if (menuCodexDetailImage) {
    menuCodexDetailImage.style.display = "none";
    menuCodexDetailImage.removeAttribute("src");
  }
  if (menuCodexDetailCanvas) menuCodexDetailCanvas.style.display = "none";
  updateCodexPagerState();
}

function openMenuCodexDetail(id){
  if (!isCodexEntryUnlockedByProgression(id, progressionState)) return;
  const entry = getMenuCodexEntry(id);
  if (!entry || !menuCodexDetailTitle || !menuCodexDetailRows || !menuCodexDetailNotes) return;
  activeMenuCodexId = id;
  setActiveCodexTab(getCodexTabFromId(id));
  if (menuCodexDetailType) menuCodexDetailType.textContent = entry.group || "Codex";
  menuCodexDetailTitle.textContent = entry.title || "Codex Detail";
  const tower = id.startsWith("tower:") && CONTENT_REGISTRY.towers.get(id.slice(6));
  const base = tower && { def: tower, level: 1, magicBonus: tower.base.MD, perks: { magMul: 1, dmgMul: 1 } };
  const detailValue = row => {
    if (!tower) return escapeHtml(row.v || "");
    if (row.k === "Skill" && tower.skillDesc) return tower.skillDesc(base, statValue);
    if (row.k === "Auto" && typeof tower.autoAttackDesc === "function")
      return tower.autoAttackDesc(base, statValue);
    return escapeHtml(row.v || "");
  };
  menuCodexDetailRows.innerHTML = (entry.rows || []).map((row) => `
    <div class="menuCodexDetailRow">
      <div class="k">${escapeHtml(row.k || "")}:</div>
      <div class="v">${detailValue(row)}</div>
    </div>
  `).join("");
  menuCodexDetailNotes.innerHTML = (entry.notes || []).map((note) => `<li>${escapeHtml(note)}</li>`).join("");
  const paths = tower && SPECIALIZATIONS[tower.id];
  if (paths) {
    for (const [stage, choices] of Object.entries(paths)) {
      const level = stage === "basic" ? 5 : 15;
      const detail = document.createElement("li");
      detail.textContent = "Level " + level + " · After your Special Upgrade, choose one: " + choices.map(p => p.name + " — " + p.description).join(" / ");
      menuCodexDetailNotes.appendChild(detail);
    }
  }
  renderMenuCodexVisual(entry);
  updateCodexPagerState();
  bodyEl.classList.add("menuCodexDetailOpen");
}

function bindMenuCodex(){
  if (menuCodexPanel) {
    const list = document.getElementById("menuTowerEntries");
    if (list) list.innerHTML = CONTENT_REGISTRY.towers.orderedList().map(def =>
      `<button type="button" class="menuCodexEntry" data-codex-id="tower:${escapeHtml(def.id)}"><span>${escapeHtml([def.icon, def.name.replace(/ Tower$/, "")].filter(Boolean).join(" "))}</span><span class="menuCodexOpenTag">Open</span></button>`
    ).join("");
    menuCodexPanel.addEventListener("click", (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest("[data-codex-id]") : null;
      if (!target) return;
      const id = String(target.getAttribute("data-codex-id") || "");
      if (!id) return;
      if (!isCodexEntryUnlockedByProgression(id, progressionState)) return;
      ev.preventDefault();
      ev.stopPropagation();
      openMenuCodexDetail(id);
    });
  }
  if (menuCodexDetailCloseBtn) {
    menuCodexDetailCloseBtn.onclick = () => closeMenuCodexDetail();
  }
  if (menuCodexDetailBack) {
    menuCodexDetailBack.addEventListener("pointerdown", (ev) => {
      if (ev.target === menuCodexDetailBack) closeMenuCodexDetail();
    });
  }
  for (const row of getCodexTabButtons()) {
    if (!row.el) continue;
    row.el.onclick = () => {
      const firstUnlocked = getCodexFirstUnlockedInTab(row.tab);
      if (!firstUnlocked) return;
      if (activeMenuCodexId && getCodexTabFromId(activeMenuCodexId) === row.tab) {
        if (isCodexEntryUnlockedByProgression(activeMenuCodexId, progressionState)) {
          openMenuCodexDetail(activeMenuCodexId);
          return;
        }
        openMenuCodexDetail(firstUnlocked);
        return;
      }
      openMenuCodexDetail(firstUnlocked);
    };
  }
  if (menuCodexPrevBtn) {
    menuCodexPrevBtn.onclick = () => {
      const prevId = getCodexNeighborId(-1);
      if (!prevId) return;
      openMenuCodexDetail(prevId);
    };
  }
  if (menuCodexNextBtn) {
    menuCodexNextBtn.onclick = () => {
      const nextId = getCodexNeighborId(1);
      if (!nextId) return;
      openMenuCodexDetail(nextId);
    };
  }
  window.addEventListener("keydown", (ev) => {
    if (ev.code === "Escape" && activeMenuCodexId && isMainMenuOpen()) {
      closeMenuCodexDetail();
      return;
    }
    if (!activeMenuCodexId || !isMainMenuOpen() || !bodyEl.classList.contains("menuCodexDetailOpen")) return;
    if (ev.code === "ArrowLeft") {
      const prevId = getCodexNeighborId(-1);
      if (prevId) {
        openMenuCodexDetail(prevId);
        ev.preventDefault();
      }
    } else if (ev.code === "ArrowRight") {
      const nextId = getCodexNeighborId(1);
      if (nextId) {
        openMenuCodexDetail(nextId);
        ev.preventDefault();
      }
    }
  });
  window.addEventListener("resize", () => {
    if (!activeMenuCodexId) return;
    const entry = getMenuCodexEntry(activeMenuCodexId);
    if (!entry) return;
    const paths = tower && SPECIALIZATIONS[tower.id];
  if (paths) {
    for (const [stage, choices] of Object.entries(paths)) {
      const level = stage === "basic" ? 5 : 15;
      const detail = document.createElement("li");
      detail.textContent = "Level " + level + " · After your Special Upgrade, choose one: " + choices.map(p => p.name + " — " + p.description).join(" / ");
      menuCodexDetailNotes.appendChild(detail);
    }
  }
  renderMenuCodexVisual(entry);
  });
}

function renderMenuPatchNotes(){
  if (!menuPatchNotes) return;
  const patchHistory = [
    {
      version: "0.2.31",
      notes: [
        "Wave scaling pass: armor/mr pressure and overcap spikes were reduced and re-tuned.",
        "Target Pure mode was upgraded: Breaker -> highest armor, Blizzard -> fastest, Poison -> least poisoned.",
        "Enemy debuff readability pass: armor break X mark and improved anti-armor feedback were added.",
        "Pause menu flow updated (Resume top, Quit bottom) and UX polish completed.",
        "Peel support link pathing switched to curved travel, now with stronger outer curvature visuals.",
        "Peel buff projectiles now have unique shapes: Range circle, AD diamond, MAG star, AS dagger.",
        "Number readability pass: K/M/B/T compact formatting added across damage, hp, income and ui stats.",
        "Crit readability improved with larger impact text and clearer hit feedback.",
        "Boss death now triggers a subtle screen shake.",
        "Prestige systems reworked: Poison massively buffed, Mage prestige aura now magic-scaled, trigger timing fixed.",
        "Tower balance recap: Archer nerf, Sniper rebalanced, Breaker magic scaling heavily buffed, projectile speed pass."
      ]
    },
    {
      version: "0.2.32",
      notes: [
        "Patch notes now keep previous versions and append new updates at the bottom.",
        "Slow resistance was nerfed; Blizzard prestige root now ignores slow resistance and applies true root + vulnerability.",
        "Breaker bomb AOE and magic damage were nerfed while armor shred identity is preserved.",
        "Peel curve travel and live buff-link arc were aligned; Range buff projectile icon is now concentric rings.",
        "After wave 105, 70-mob cap is removed and wave pressure is multiplied x5.",
        "Level-up gain curve now has stronger diminishing returns at higher levels.",
        "Mage prestige aura x30 hard cap removed; growth made harder but uncapped.",
        "Health scaling and resist-wave HP inflation were revisited and softened."
      ]
    },
    {
      version: "0.2.33",
      notes: [
        "Peel projectile speed was reduced by 50% for cleaner support pacing.",
        "Map Editor gained Obstacle tool (O): orange X tile, included in map code/export/import.",
        "Obstacle tiles now block tower placement in both custom and runtime-loaded maps.",
        "Release stats reset key updated; lifetime stats/high-kills/progress/save are wiped once on first boot.",
        "Startup stability fix for Itch builds: roundRect fallback added to prevent constructor-time crash."
      ]
    },
    {
      version: "0.2.34",
      notes: [
        "Wave 105+ pacing reworked: enemy count now grows gradually instead of instant over-spike.",
        "Clarified 5x rule applied to core-hit damage only (post-105), not global enemy stat inflation.",
        "Map Editor obstacle visual simplified: removed X mark, now light orange fill tile.",
        "Mythical Story now grants +120% to all three stats.",
        "Main menu got two side info modals: rarity chances (left) and clickable codex (right).",
        "Tower sell refund reduced from 70% to 50%."
      ]
    },
    {
      version: "0.2.35",
      notes: [
        "Codex expanded: each tower now explains auto attack, skill and prestige skill in plain language.",
        "Main-menu side modals are now interaction-isolated to menu state only.",
        "Overlay transition safety pass: hidden menu side panels no longer block in-game clicks.",
        "UI interaction cleanup for cross-screen modal switching."
      ]
    },
    {
      version: "0.2.36",
      notes: [
        "Tower codex text now uses line-by-line Auto / Skill / Prestige format with bold labels.",
        "Important gameplay behavior notes were highlighted (example: Mage transitions into pure caster mode at high level).",
        "Patch notes are now sorted from newest to oldest again.",
        "A one-time permanent reward CTA was added at the bottom: claim to unlock Starting Gold +30 (150 -> 180)."
      ]
    },
    {
      version: "0.2.37",
      notes: [
        "Main-menu codex details were redesigned into a spacious panel layout.",
        "Detail view now uses left-side explanations and right-side visuals for clarity.",
        "Tower detail pages now show tower sprites directly from assets.",
        "Mob and Mob Effect pages now render sample enemy visuals with modifier icon previews."
      ]
    },
    {
      version: "0.2.38",
      notes: [
        "Codex detail got category tabs (Towers, Mobs, Modifications) and Previous/Next navigation arrows.",
        "Arrow navigation now moves through entries in sequence and updates the selected tab automatically.",
        "Mob Effect icon rendering was aligned with in-game modifier icon shapes.",
        "Overlay isolation was hardened so hidden map/custom/editor screens cannot be clicked from other pages."
      ]
    },
    {
      version: "0.2.39",
      notes: [
        "Codex pager buttons moved to fixed left/right positions, centered vertically on the detail modal.",
        "Pager now uses circular arrow-only controls without Previous/Next text.",
        "Codex navigation is now circular (looping from last to first and first to last)."
      ]
    },
    {
      version: "0.2.40",
      notes: [
        "Main-menu route state handling was unified to prevent overlapping invisible screens.",
        "Map Select / Custom Maps / Map Editor overlays now activate only when Main Menu is active.",
        "Hidden overlay click-through and stale class conflicts were cleaned up for safer modal navigation."
      ]
    },
    {
      version: "0.2.41",
      notes: [
        "Overlay safety pass hardened: hidden codex/map/custom/editor layers now use display:none when inactive.",
        "Visibility and pointer isolation were strengthened to eliminate hidden click-capture edge cases.",
        "Main-menu interaction reliability improved for New Game and map flow buttons."
      ]
    },
    {
      version: "0.2.42",
      notes: [
        "Boot-time TDZ crash fixed: initial main-menu open now runs after module initialization.",
        "Resolved startup ReferenceError chain that blocked New Game and Codex interaction.",
        "Added inline favicon to remove local dev 404 console noise."
      ]
    },
    {
      version: "0.2.43",
      notes: [
        "Codex left/right arrows were moved closer to the modal and perfectly centered inside circular buttons.",
        "Map Select now includes matching circular left/right pager arrows for future 5+ map pages.",
        "Map list rendering now supports page-based navigation and loops between pages."
      ]
    },
    {
      version: "0.2.44",
      notes: [
        "Codex arrow buttons were pulled to modal-edge proximity (about 20-30px inset) and remain centered.",
        "Map Select now includes Template Maps 6/7/8/9 and supports horizontal-style paging with left/right arrows.",
        "Map pagination now uses a fixed 5-card page size so arrows remain active when total maps exceed five."
      ]
    },
    {
      version: "0.2.45",
      notes: [
        "Codex and Map pager arrows were redesigned with a heavier, more weighted circular style.",
        "Arrow glyphs were updated from plain lines to bold filled icons for stronger readability.",
        "In-game Space behavior changed: first press now starts the run, later presses toggle pause/resume."
      ]
    },
    {
      version: "0.2.46",
      notes: [
        "Codex pager arrows were moved outside the modal frame instead of sitting inside the content area.",
        "Map Select pager arrows now match the same outside-of-modal placement.",
        "Mobile offsets were tuned so arrows stay outside while remaining visible and clickable."
      ]
    },
    {
      version: "0.2.47",
      notes: [
        "Fixed arrow clipping: Codex detail card now allows overflow so outside-positioned arrows stay visible.",
        "Map Select container now allows overflow for the same outside-arrow visibility behavior.",
        "Resolved the modal-edge blocking issue that was cutting off arrow controls."
      ]
    },
    {
      version: "0.2.48",
      notes: [
        "Versioning rule is now enforced in workflow: every update increments patch by +1; major updates can increment minor.",
        "Main-screen Patch Notes now include a concise summary for each update.",
        "Patch Notes order remains newest to oldest."
      ]
    },
    {
      version: "0.2.49",
      notes: [
        "Game Speed panel is now English and the Speed label is clickable: it cycles 1x -> 2x -> 3x while keeping the slider in sync.",
        "Wave spawn pacing now treats wave 50 as baseline: earlier waves spawn slower, later waves spawn faster.",
        "Mage Chain Bolt bug fixed: skill chaining can now continue even if the first hit kills the target.",
        "Poison Tower Toxic Surge projectile now uses a larger, darker visual than regular auto attacks.",
        "Tower balance/pricing updated: Breaker cost is now 200, Poison cost is now 250.",
        "Tower order updated where relevant (shop, shortcuts, codex): Blizzard now appears before Breaker."
      ]
    },
    {
      version: "0.2.50",
      notes: [
        "Wave 50 remains baseline spawn pacing, but deviation is expanded: pre-50 is significantly slower, post-50 is significantly faster than before.",
        "Spawn interval clamp bounds are now dynamic for early/late pacing, fixing the old cap that suppressed early-wave slowdown."
      ]
    },
    {
      version: "0.2.51",
      notes: [
        "First refactor step started: heavy main HUD/selection UI refresh is no longer hard-called every frame.",
        "Game now uses a dirty + throttled UI refresh model (about 12 Hz) while keeping forced immediate refreshes for direct user actions.",
        "This reduces avoidable DOM churn and creates a safe base for the next performance refactor steps."
      ]
    },
    {
      version: "0.2.52",
      notes: [
        "Second refactor step started: lifetime statistics persistence no longer writes to localStorage on every hit/kill event.",
        "Game now marks stats dirty and flushes them at a fixed interval, including a final flush on page unload.",
        "This removes high-frequency storage churn from hot combat paths while preserving stats integrity."
      ]
    },
    {
      version: "0.2.53",
      notes: [
        "Third refactor step started: core HUD/button element lookups are now cached once in Game constructor.",
        "refreshUI now reuses cached references instead of repeating multiple document.getElementById queries each UI pass.",
        "This trims per-refresh DOM query overhead and keeps the UI refresh path tighter."
      ]
    },
    {
      version: "0.2.54",
      notes: [
        "Phase 1 refactor started: hot-path array cleanup now uses in-place compaction instead of repeated per-frame filter allocations.",
        "Main loop now includes an optional lightweight performance sampler (set window.__armtdPerf = true to print fps/update/draw/ui timings in console).",
        "HUD alive-count path was tightened to avoid temporary array allocation during UI refresh."
      ]
    },
    {
      version: "0.2.55",
      notes: [
        "Phase 1 continues: Game-side DOM access is now routed through a dedicated UI adapter module for cleaner boundary separation.",
        "Speed slider/label syncing and admin-panel visibility flow were moved behind the adapter, reducing direct document.getElementById usage in gameplay core.",
        "This keeps behavior identical while preparing a safer path for deeper UI/gameplay decoupling."
      ]
    },
    {
      version: "0.2.56",
      notes: [
        "Phase 1 telemetry improved: performance sampling can now also render to an optional on-screen HUD in addition to console output.",
        "Enable sampling with window.__armtdPerf = true; fps/frame/update/draw/ui metrics are refreshed once per second.",
        "Perf HUD element visibility is now managed through the UI adapter boundary."
      ]
    },
    {
      version: "0.2.57",
      notes: [
        "Phase 1 spatial query groundwork added: gameplay now has a lightweight grid-based spatial index for radius lookups.",
        "Tower target selection and mana-burn / mage-aura range checks now use spatial queries instead of full-list scans where applicable.",
        "This is a low-risk foundation step to reduce hot-path query cost before deeper targeting/projectile optimizations."
      ]
    },
    {
      version: "0.2.58",
      notes: [
        "Phase 1 hot-path pass expanded: projectile/ring enemy scans now use spatial queries where possible.",
        "EffectRing hit checks, projectile retargeting, drift collision candidate selection and pass-radius checks were moved off full enemy-list loops.",
        "This further reduces combat-frame query cost while preserving existing gameplay behavior."
      ]
    },
    {
      version: "0.2.59",
      notes: [
        "Bugfix: Special Upgrade hover preview in Selected panel now updates live again while modal is open.",
        "Hover-change callback now forces an immediate UI refresh so preview stats/skill deltas render without waiting for gameplay ticks."
      ]
    },
    {
      version: "0.2.60",
      notes: [
        "Phase 1 closing tooling added: repository now includes a standard syntax-check script (tools/check_syntax.mjs) with package scripts.",
        "Perf baseline capture guide and smoke checklist docs were added under tools/ for repeatable validation after each optimization pass.",
        "This closes Phase 1 verification loop: optimize, measure, and run smoke checks with a shared workflow."
      ]
    },
    {
      version: "0.2.61",
      notes: [
        "Phase 2 groundwork started: central content registry module added for tower/enemy/map definition lookups.",
        "Game/main lookup paths now read through the registry for tower stat counters, save tower restore, map catalog and enemy type naming.",
        "This creates a low-risk data-driven spine for upcoming unlock/content-pack/save-versioning refactors."
      ]
    },
    {
      version: "0.2.62",
      notes: [
        "Phase 2 registry migration continued: shop tower listing in UI now reads from CONTENT_REGISTRY instead of direct tower defs import.",
        "Tower ordering and visuals are unchanged; this is a dependency-boundary cleanup step for safer future content expansion.",
        "Version and main-screen patch notes were updated to keep incremental refactor history consistent."
      ]
    },
    {
      version: "0.2.63",
      notes: [
        "Phase 2 registry migration continued: game runtime map selection/save/load/changeMap flows now resolve campaign maps through CONTENT_REGISTRY.",
        "Direct MAP_POOL coupling was removed from game core paths; map index clamping is centralized with shared helper functions.",
        "Behavior remains the same, but this further hardens the codebase for upcoming unlock/content-pack/save-schema refactors."
      ]
    },
    {
      version: "0.2.64",
      notes: [
        "Phase 2 registry migration continued: tower display order is now defined once in CONTENT_REGISTRY and reused by shop/stat/codex consumers.",
        "UI and main-menu tower ordering paths were refactored to call registry ordered-list helpers instead of repeating local order arrays.",
        "This reduces duplicate content-order config and lowers drift risk as new towers are added in future updates."
      ]
    },
    {
      version: "0.2.65",
      notes: [
        "Phase 2 registry migration continued: campaign map card/catalog definitions moved into CONTENT_REGISTRY maps layer.",
        "Main-menu map select now consumes registry catalog output instead of maintaining local map-card arrays.",
        "Map progress slot count now derives from registry campaign card count, reducing content drift risk as map cards evolve."
      ]
    },
    {
      version: "0.2.66",
      notes: [
        "Hotfix: fixed a menu initialization crash caused by a wrong codex data symbol reference in tower codex id filtering.",
        "This crash blocked main-menu bindings, making New Game and Codex interactions appear non-functional.",
        "Codex/New Game menu flows are restored without gameplay balance or save-data behavior changes."
      ]
    },
    {
      version: "0.2.67",
      notes: [
        "Phase 2.6 started: run save schema upgraded to v2 with explicit migration support from v1.",
        "Continue flow now auto-migrates legacy saves during load and rewrites them in current schema after successful restore.",
        "Save normalization/validation was centralized in game runtime to reduce schema-coupling risk for upcoming progression/unlock changes."
      ]
    },
    {
      version: "0.2.68",
      notes: [
        "Phase 2.7 started: a new progression module was added to persist unlock-oriented state separately from map/save runtime data.",
        "Map unlock decisions now route through progression-aware APIs (with existing star-based behavior preserved as fallback).",
        "Main-menu codex entry handling is now lock-aware and wired to progression checks for future content-gating rollout."
      ]
    },
    {
      version: "0.2.69",
      notes: [
        "Phase 2.8 started: a lightweight event/message bus was added to gameplay core with named event constants.",
        "Game runtime now emits structured events for run start/restart, wave start/end, tower build/level-up/prestige, enemy kill, campaign clear and game over.",
        "UI upgrade paths now notify level-change events, creating a safer extension point for upcoming unlock/skill/modifier systems."
      ]
    },
    {
      version: "0.2.70",
      notes: [
        "Phase 2.9 boundary pass: main-menu progression handlers now subscribe to gameplay events instead of direct game callback properties.",
        "Campaign clear and game-over-to-main-menu flows are routed through the event bus, reducing UI/gameplay coupling.",
        "Legacy callback hooks remain as compatibility fallback in game core while event-based integration becomes the default path."
      ]
    },
    {
      version: "0.2.71",
      notes: [
        "Phase 2 whole-check pass added: repository now includes check:phase2 static verification tooling for registry/progression/save-schema/event wiring.",
        "New phase2 smoke checklist document was added under tools/ to standardize manual regression checks after refactor updates.",
        "package scripts now include phase2:verify (syntax + phase2 checks) to close the full Phase 2 validation loop."
      ]
    },
    {
      version: "0.2.72",
      notes: [
        "Phase 3 perf kickoff: projectiles/effects/floaters now use object pooling to reduce hot-path allocations and GC pressure.",
        "Tower and enemy transient spawn paths were migrated from direct constructor calls to pooled acquire APIs.",
        "Main update loop now releases dead projectile/effect/ring/floater instances back to pools during in-place compaction."
      ]
    },
    {
      version: "0.2.73",
      notes: [
        "Wave difficulty curve retuned: first 10 waves are now softer to improve early-run onboarding.",
        "From wave 11 onward, stat pressure now ramps harder than before.",
        "Post-11 ramp is now non-linear, so difficulty growth itself also accelerates as waves progress."
      ]
    },
    {
      version: "0.2.74",
      notes: [
        "Quick balance update: wave 1 enemy gold rewards were increased for tutorial flow support.",
        "The bonus is wave-1-only and does not change wave 2+ economy scaling."
      ]
    },
    {
      version: "0.2.75",
      notes: [
        "Early spawn pacing was slowed for tutorial readability: waves 1-10 now have longer spawn intervals.",
        "Additional targeted easing was added for waves 1, 2 and 3 with extra spawn-interval increases."
      ]
    },
    {
      version: "0.2.76",
      notes: [
        "Poison prestige projectile update: it no longer disappears at arrival; it keeps traveling and keeps applying pass poison damage/stacks.",
        "Internal tools were expanded with a 10x speed preset for faster balance iteration.",
        "Sniper overlevel gain math was decoupled from primary level to remove low-level overlevel advantage edge cases.",
        "Archer Power Shot magic scaling and Poison skill AD scaling were significantly increased.",
        "Mage selected-panel behavior updated: when prestige is unlocked, Auto Attack and Skill detail hints are hidden.",
        "Hard Reset now also clears map stars/max-wave progress and continue save; total stars now shown on main menu.",
        "Added boot watchdog + one-time retry for rare 0.0.0/menu-dead startup failures on web builds.",
        "Page refresh (F5) now auto-saves active run to keep Continue usable after accidental reload."
      ]
    },
    {
      version: "0.2.77",
      notes: [
        "Public speed controls are now capped at 3x again; 10x is reserved for the internal admin panel.",
        "Sniper secondary level rule simplified: each secondary level now grants flat +1% power (mana-related behavior unchanged).",
        "Peel Tower tuning update: cost increased to 12,500, and support projectile chains now always return to Peel as a final hop without consuming bounce count.",
        "Wave-based poison suppression was removed: poison resist/decay scaling is now disabled to prevent unintended late-wave poison stack drop.",
        "Archer Power Shot detail text is now blue with a larger font, and the main-menu total stars badge received a visual polish."
      ]
    },
    {
      version: "0.2.78",
      notes: [
        "Archer update adjusted: Power Shot detail text returned to normal; actual Power Shot damage float text is now blue on hit.",
        "Main-menu total stars badge moved to the top of the Special Upgrade Rarity side panel.",
        "Added a basic ambient/progressive synth background music loop and wired it to existing Music volume/mute settings."
      ]
    },
    {
      version: "0.2.79",
      notes: [
        "Startup hotfix: fixed main menu lock caused by calling applyAudioSettings before musicInteractionUnlocked initialization.",
        "Main screen controls are now reachable again without ReferenceError on boot."
      ]
    },
    {
      version: "0.2.80",
      notes: [
        "Main-menu Total Stars badge moved to top-right for a more compact rarity panel layout.",
        "Settings audio labels/layout updated: Master Volume renamed to Effects Volume, and each volume row now has its own inline mute button.",
        "Adaptive music architecture refactored into a dedicated module with dynamic menu/game tempo scaling, wave-driven intensity rise and arpeggio transition phrases.",
        "Boss music reaction added: bass drops one octave on boss phases and remains in low register for at least 5 seconds even if boss dies quickly."
      ]
    },
    {
      version: "0.2.81",
      notes: [
        "Peel Tower price tuned down to 11,000 and Peel AD buff now properly contributes to bounce count scaling.",
        "Adaptive music v2: added a centralized tuning block (tempo curve, arpeggio frequency, boss bass hold) for easier live balancing.",
        "Music loop was expanded with a longer C-minor-centered chord form (Cm, Bb, Ab, Eb, Gm), richer evolving sections and a late-wave drive layer.",
        "Core damage now triggers a temporary key shift, and boss detection now reliably enforces low-octave bass drop behavior."
      ]
    },
    {
      version: "0.3.0",
      notes: [
        "M key now toggles a full global mute (effects + music) with concise Muted/Unmuted log messages.",
        "Release reset key updated for 0.3.0 so lifetime statistics/progress starts clean on first boot."
      ]
    },
    {
      version: "0.3.1",
      notes: [
        "Magic no longer scales any Prestige skill effect; Prestige power was buffed across all towers, with a large Carepackage increase for Sniper.",
        "Standard skill magic scaling was increased globally, and Sniper Overlevel now scales with Magic (baseline +1.35% at no-magic Lv20 reference).",
        "Sniper level-up magic growth bug was fixed with precision-based magic scaling, preventing flatlines after early levels.",
        "Poison Tower was simplified: each attack applies Poison from shot damage, and Toxic Surge now multiplies current Poison by a magic-scaled value.",
        "Skill notifications moved from top-center queue to floating fade text; only Prestige Unlocked remains in top notifications.",
        "Selected panel now shows Peel Uplink total HP/Gold contribution and Sniper total Prestige Gold earned.",
        "Boss music drop was reinforced with forced low-register reseed plus dedicated sub-bass layer for reliable one-octave-down impact."
      ]
    },
    {
      version: "0.3.2",
      notes: [
        "Sniper Overlevel scaling was retuned to grow slower and no longer has a hard +4% cap.",
        "Poison Tower Toxic Surge was nerfed to a lower baseline multiplier (x1.20 start) with softer scaling.",
        "Peel selected panel cleanup: Damage/Kills row removed, and Peel Buffs now show only active buff names.",
        "Peel buff visuals were strengthened so buff rings around supported towers are easier to read in combat.",
        "Skill cast floating labels were increased in size for better readability.",
        "Sniper Carepackage payout now also appears in a side neon notice near the tower.",
        "Adaptive boss-music transition no longer hard-resets voices on boss wave start, preventing restart/pause artifacts.",
        "Internal tools panel gained extra live debug readouts for balancing and formula checks."
      ]
    },
    {
      version: "0.3.3",
      notes: [
        "Poison Toxic Surge scaling was retuned again: baseline is now x1.10 with much slower growth toward high multipliers.",
        "Breaker skill text is now concise and direct: shows current armor shred value only.",
        "Auto-attack shot SFX was removed to reduce audio fatigue during dense combat.",
        "Enemy death SFX now has two random variants for less repetitive kill feedback.",
        "Peel visuals retuned: tower buff rings are less aggressive, and buff links now animate as travelling draw-lines with moving symbols.",
        "Added a fourth map star challenge: clear wave 100+ while never having more than one tower of any single type during the run.",
        "Game Over now includes Inspect Map mode (frozen battlefield view), and Next Wave Now becomes Restart while game over.",
        "Mage selected panel now shows a prestige flavor line: can’t attack due to prestige reasons."
      ]
    },
    {
      version: "0.3.4",
      notes: [
        "Peel buff link animation timing was reworked: symbol position and drawn line now use the same progress parameter for exact sync.",
        "Peel buff circles were thinned slightly for a cleaner in-combat look.",
        "Enemy death SFX variants were retuned to stay closer to the previous sound character.",
        "Poison Toxic Surge scaling was lightly improved while keeping high multipliers harder to reach.",
        "Breaker skill description was restored, and Breaker auto-attack text now shows current armor shred per hit.",
        "Inspect mode exploit fixed: Fast Upgrade is blocked during game over inspect view, and restart now resets challenge-run conditions.",
        "Next Wave Now input reliability was improved with unified pointer/click triggering and safer hit behavior."
      ]
    },
    {
      version: "0.3.5",
      notes: [
        "Map star tooltip layout was standardized for future stars: adaptive width, safer wrapping, and generic edge alignment.",
        "Game Over buttons adjusted: Inspect Map is now highlighted in yellow, and Main Menu is centered on its own row.",
        "Peel moving-symbol link experiment was rolled back for now; links returned to stable static curve visuals.",
        "Boss octave behavior remains unchanged for now and is deferred from this patch."
      ]
    },
    {
      version: "0.3.6",
      notes: [
        "Map select tooltip layering fix: star descriptions now stay above neighboring map cards instead of rendering behind them."
      ]
    },
    {
      version: "0.4.0",
      notes: [
        "Major tutorial system added: step-by-step guided onboarding with spotlight highlight, animated arrow, and per-step gameplay pause/lock until required trigger is completed.",
        "Tutorial progression is now persistent: completed steps are saved and future runs only show unfinished steps.",
        "Settings now include Tutorial ON/OFF and Reset Tutorial controls with progress display.",
        "Archer/Enemy onboarding flow added with guided placement, stat explanations, start trigger, enemy inspection, Mage follow-up, fast-upgrade guidance, and special-upgrade intro.",
        "Selected Tower panel now includes Range, Crit and Mana Regen rows for clearer stat teaching and runtime readability.",
        "Special Upgrade choice set is now deterministic by stat: Magic=Uncommon, AD=Rare, AS=Epic."
      ]
    },
    {
      version: "0.4.1",
      notes: [
        "Tutorial highlight targets were widened from value-only spans to full stat boxes for Gold/Core/Wave/Mobs readability.",
        "Tutorial card/arrow placement was shifted left and arrow anchors now avoid center-overlap to keep row text readable.",
        "Tower Shop step now points to the Tower Shop title while still allowing click completion on the whole shop area.",
        "Archer tutorial placement target was moved 5 tiles upward and coordinate text was removed from tutorial copy.",
        "Fixed tutorial interaction deadlocks by preventing card click-blocking and adding safer missing-target fallback behavior."
      ]
    },
    {
      version: "0.4.2",
      notes: [
        "Tutorial upgrade-step gating was relaxed to prevent upgrade button deadlock during required upgrade flow.",
        "Archer tutorial placement moved one tile downward from the previous fix; Mage follow-up placement moved accordingly.",
        "Archer shop-selection highlight area was expanded for easier selection targeting.",
        "Map tile tutorial highlights are now taller on the Y axis for better placement visibility.",
        "Arrow endpoints were moved tighter to highlight corners to reduce overlap with selected-row values.",
        "Tutorial Reset is now enabled only from Main Menu settings; in-run settings reset is disabled to avoid state bugs."
      ]
    },
    {
      version: "0.4.3",
      notes: [
        "Tutorial arrow endpoints are now forced to the highlight top-right corner (including map placement and Selected rows).",
        "Tutorial card position was nudged right to leave cleaner arrow space near highlights.",
        "Archer Upgrade tutorial step lock was temporarily removed to avoid interaction deadlocks while testing."
      ]
    },
    {
      version: "0.4.4",
      notes: [
        "Tutorial arrows now auto-select the nearest highlight corner instead of always using top-right.",
        "Tutorial arrow tip alignment was corrected so the pointer tip lands on the exact target corner.",
        "Archer Upgrade tutorial step now continuously re-locks selection to Archer and force-enables Upgrade when requirements are met."
      ]
    },
    {
      version: "0.4.5",
      notes: [
        "Fixed Start tutorial deadlock: the step now auto-completes as soon as the run actually starts.",
        "Start tutorial step now supports click-complete without consuming the click, so Start works in one press.",
        "Prevented post-start frozen tutorial state when the Start button hides after wave launch."
      ]
    },
    {
      version: "0.4.6",
      notes: [
        "Fixed runtime crash in Selected panel: Crit display now reads tower crit multiplier from `critDmg`.",
        "Added safe numeric fallback for Crit chance/multiplier formatting to prevent toFixed-on-undefined errors.",
        "Start flow no longer crashes on first wave launch due to Selected panel stat render."
      ]
    },
    {
      version: "0.4.7",
      notes: [
        "Fixed Mage tutorial affordability gate: Mage cost is now read correctly from content registry.",
        "Resolved early Mage tutorial trigger caused by incorrect Map-style registry access returning cost 0.",
        "Mage placement step now waits for actual Mage purchase affordability before showing."
      ]
    },
    {
      version: "0.4.8",
      notes: [
        "Special Upgrade tutorial now keeps Selected panel visible above tutorial blur so hover preview deltas can be read live.",
        "Special Upgrade tutorial completion now waits for actual upgrade selection event instead of generic modal click.",
        "Adjusted special-upgrade chosen event timing to restore run speed correctly after selection under tutorial pause."
      ]
    },
    {
      version: "0.4.9",
      notes: [
        "Fixed Special Upgrade tutorial hang: added missing listener for `tower_special_upgrade_chosen` event.",
        "Added fallback auto-complete when Special Upgrade modal closes to prevent stale tutorial card at screen bottom.",
        "Special Upgrade tutorial flow now exits cleanly right after pick without asking for extra click."
      ]
    },
    {
      version: "0.4.10",
      notes: [
        "Special Upgrade fixed-rarity set (MAG/AD/AS) is now limited to the first tutorial Special Upgrade step only.",
        "Outside that tutorial step, Special Upgrades now use the normal rarity roll system again.",
        "Tutorial now toggles fixed-rarity mode only while the tutorial special-upgrade flow is active."
      ]
    },
    {
      version: "0.4.11",
      notes: [
        "Tutorial arrows are temporarily disabled (code kept for later re-enable).",
        "Mage Level Orb tutorial step now continues with click-anywhere instead of requiring direct mage click.",
        "Tutorial completion logs were removed from Log panel to reduce noise.",
        "Release reset key rotated for itch deployment; run/progress/lifetime save data is cleared once on first boot.",
        "Boot watchdog hardened: second failed boot attempt now auto-clears critical save keys before final recovery reload."
      ]
    },
    {
      version: "0.4.12",
      notes: [
        "Tutorial card positioning was restored while arrows remain disabled, fixing top-left stuck cards.",
        "Cards now continue using dynamic per-target placement logic without rendering tutorial arrows.",
        "Tutorial guidance boxes no longer collapse into a single corner after arrow disable."
      ]
    },
    {
      version: "0.4.13",
      notes: [
        "Itch release prep: release-reset key rotated again so first boot clears save/progress/stats data one more time.",
        "Boot-recovery safety from previous patch remains active for v0.0.0 freeze cases.",
        "Build/version cache tags bumped for clean deployment pickup."
      ]
    },
    {
      version: "0.4.14",
      notes: [
        "Upgrade/Fast-Upgrade hover preview now shows Range gain correctly.",
        "Crit and Mana Regen hover previews were added so all visible level-scaling stats are shown consistently.",
        "ArP/MaP remain intentionally hidden from player UI and continue to run only in background calculations."
      ]
    },
    {
      version: "0.5.0",
      notes: [
        "Map challenge system expanded to 5 stars: added No Prestige challenge (no tower reaches level 21).",
        "Campaign clear/star checks now use map-based Target Wave values instead of a fixed wave 100.",
        "Map cards now show Target Wave and star tooltips dynamically use each map's target requirement.",
        "Special Upgrade rarity is now star-upgradable from the main menu with a Fibonacci-like cost curve (0,1,2,3,5...).",
        "Rarity upgrade shifts chance away from Common and redistributes it proportionally to higher rarities.",
        "Total Stars was moved into the rarity panel header and now acts as spendable star balance.",
        "Temporary test grant added: +10 stars bonus for balancing this upgrade system."
      ]
    },
    {
      version: "0.5.1",
      notes: [
        "Map card star layout updated: new 5th challenge star moved to the far left while the large center star stays in the middle.",
        "Target Wave is now displayed centered above the star row on each map card.",
        "Rarity panel actions redesigned: new artistic Upgrade button with white readable text, plus compact Details (left) and Reset (right) buttons.",
        "Upgrade hover now previews next-level rarity chance deltas inline (green increase / red decrease).",
        "Details panel added: shows rarity probability table for the first 8 upgrade levels.",
        "Reset rarity action now refunds all spent stars by resetting rarity upgrade level back to 0."
      ]
    },
    {
      version: "0.5.2",
      notes: [
        "Rarity probability values now stay right-aligned on cards and, on Upgrade hover, slide left while delta appears on the right side.",
        "Upgrade delta preview behavior was refined for cleaner readability (current value + next-level change in one row).",
        "Rarity upgrade strength is now geometric for testing: each new upgrade level is 2x more impactful than the previous level."
      ]
    },
    {
      version: "0.5.3",
      notes: [
        "Rarity progression fallback reworked for high levels: when Common cannot be reduced enough, remaining pressure now continues from Uncommon, then Rare/Epic/Legendary in sequence.",
        "After Common depletion, each next donor tier contributes half of the currently remaining pressure, then redistribution continues to higher tiers.",
        "This keeps late-level rarity upgrades progressing instead of stalling hard at the old Common-only ceiling."
      ]
    },
    {
      version: "0.5.4",
      notes: [
        "Rarity details panel now highlights the player's current rarity level row.",
        "In-game log header now shows a glowing bold `Rarity Lv. X` label on the top-right side.",
        "Debug star grant for testing increased to +100 stars.",
        "Rarity percentage hover presentation refined: current values remain right-aligned, then slide left while delta appears to the right."
      ]
    },
    {
      version: "0.6.0",
      notes: [
        "Debug star grant was removed; star economy is back to normal progression values.",
        "Campaign maps were expanded from 2 to 10 with new map-code-integrated stages (Elixir, Data Rush 2099, Error 404, Zeracrown, Neurovein, Hex Against Four, Synapse Gate, Neuroloom).",
        "Map 3 now has dedicated Elixir artwork integrated into map select and in-game background.",
        "Maps 4+ are flagged as design pending: map cards now render a large `WORK IN PROGRESS` overlay label.",
        "Map background loading no longer falls back to Map 1 art when a map has no assigned background image."
      ]
    },
    {
      version: "0.6.1",
      notes: [
        "Rarity upgrade donor carry now loses half of its remaining force on every tier transition, even when an intermediate donor tier is already empty.",
        "This softens late rarity-upgrade spikes so endgame levels do not jump as aggressively once Common and Uncommon are depleted.",
        "Work-in-progress map cards now keep their overlay label above neighboring cards consistently.",
        "WIP stages also show a centered top-of-map `WORK IN PROGRESS` banner during gameplay."
      ]
    },
    {
      version: "0.6.2",
      notes: [
        "Settings now include a login-gated tools card in the bottom-right corner.",
        "Admin login can now adjust total star balance and toggle the in-game admin panel directly from Settings.",
        "The in-game admin panel was cleaned up: Legendary and 10x Speed now share one row, and the extra formula readout was removed.",
        "Log entries no longer act as hidden admin toggles."
      ]
    },
    {
      version: "0.6.3",
      notes: [
        "Test tools improved."
      ]
    },
    {
      version: "0.6.4",
      notes: [
        "Rarity Upgrade now has a hard cap at Level 8, with the Upgrade button showing `MAXED` at cap.",
        "Rarity Upgrade cost sequence was updated to start at 1 and continue with Fibonacci progression.",
        "Game Over modal now shows `Upgrade available in Main Menu` and highlights Main Menu when a rarity upgrade can be purchased.",
        "First-time rarity-upgrade onboarding was added: eligible players see a highlighted rarity panel with an upgrade guidance card."
      ]
    },
    {
      version: "0.6.5",
      notes: [
        "All random `Tip:` lines were removed from the in-game log."
      ]
    },
    {
      version: "0.6.6",
      notes: [
        "Xeno map background scale increased by +5% so the updated artwork fits the battlefield framing better."
      ]
    },
    {
      version: "0.6.7",
      notes: [
        "Xeno map background was shifted 0.7% to the left and stretched 2.2% vertically to better fit composition."
      ]
    },
    {
      version: "0.6.8",
      notes: [
        "Xeno map background was shifted upward to 1.11% vertical offset for finer framing."
      ]
    },
    {
      version: "0.6.9",
      notes: [
        "Xeno map background was shifted 0.75% further up and increased 0.5% in vertical zoom."
      ]
    },
    {
      version: "0.6.10",
      notes: [
        "Phase 4 performance pass: static map layers are cached by map and scale, avoiding full grid redraws every frame.",
        "Selected HUD panels now rebuild only when their displayed state changes; tutorial step definitions and geometry are cached between meaningful layout changes.",
        "Transient visual budgets cap floating text and visual effect lines; the Settings menu now exposes a persistent Reduced Effects option without changing combat simulation.",
        "Breaker cleave, Mage chain follow-up and Peel first-hop targeting now reuse spatial index range queries; the performance sampler now reports p95/p99 frame times.",
        "Continue snapshots now preserve the simulation clock so clear-time reporting does not reset after loading a run."
      ]
    },
    {
      version: "0.6.11",
      notes: [
        "A lightweight FPS counter is now visible during gameplay and hidden on the main menu.",
        "The counter uses real elapsed render time; detailed p95/p99 frame timing remains opt-in through the performance sampler."
      ]
    },
    {
      version: "0.6.12",
      notes: [
        "The lightweight FPS counter now remains visible on both the main menu and during gameplay."
      ]
    },
    {
      version: "0.6.13",
      notes: [
        "Prestige descriptions now show their real duration, multiplier and target behavior in the selected-tower panel and main-menu Codex.",
        "Archer, Mage, Breaker, Blizzard, Poison, Sniper and Peel text now derives from or matches the active gameplay rules."
      ]
    },
    {
      version: "0.6.14",
      notes: [
        "The Level 8 rarity upgrade is now reachable: the eight upgrade costs total exactly 50 stars, matching the campaign's maximum reward."
      ]
    },
    {
      version: "0.6.15",
      notes: [
        "The first-map tutorial now uses three focused steps: place Archer, start the wave, then upgrade Archer.",
        "Detailed stat, enemy and ability explanations remain optional in the selected panel and Codex; campaign maps 2+ and custom maps no longer run the tutorial."
      ]
    },
    {
      version: "0.6.16",
      notes: [
        "Endless wave pressure no longer drops sharply from wave 105 to 106 when the enemy cap begins to grow.",
        "Overflow pressure now uses each wave's active enemy cap, keeping the late-game transition continuous."
      ]
    },
    {
      version: "0.6.17",
      notes: [
        "Mage Level 20 now clearly previews its Prestige tradeoff before purchase: it permanently stops auto-attacks and unlocks a Mana aura.",
        "The final Mage upgrade button is labeled Prestige so the role conversion is not mistaken for an ordinary stat upgrade."
      ]
    },
    {
      version: "0.6.18",
      notes: [
        "Campaign balancing now records a baseline for every map: route length, buildable tiles, obstacles and target wave.",
        "This makes future map difficulty tuning measurable instead of relying only on target-wave numbers."
      ]
    },
    {
      version: "0.6.19",
      notes: [
        "Map balance baselines now include the best base-range route coverage for every tower on every campaign map.",
        "Route exposure can now be compared alongside build space and target waves before map difficulty is tuned."
      ]
    },
    {
      version: "0.6.20",
      notes: [
        "Every map baseline now includes deterministic target-wave HP and Gold budgets with random affixes excluded.",
        "Map exposure, build space and wave pressure can now be reviewed together before balance values change."
      ]
    },
    {
      version: "0.6.21",
      notes: [
        "The main menu no longer runs tower and enemy simulation work while its overlay is open, reducing idle CPU load and improving menu FPS."
      ]
    },
    {
      version: "0.6.22",
      notes: [
        "First targeting now re-evaluates the furthest enemy on every attack instead of silently locking the previous target."
      ]
    },
    {
      version: "0.6.23",
      notes: [
        "Starting Gold +30 is now unlocked by completing the first-map tutorial instead of clicking patch notes."
      ]
    },
    {
      version: "0.6.24",
      notes: [
        "Damage reporting now separates real HP loss from overkill and records support buff uptime and Carepackage gold.",
        "Gameplay randomness now uses a seeded stream carried through run saves and can be replayed with a chosen seed."
      ]
    },
    {
      version: "0.6.25",
      notes: [
        "Tutorial scripted Special Upgrade rarity is now limited to the first Archer milestone; all later Special Upgrades use the normal Star-influenced rarity RNG."
      ]
    },
    {
      version: "0.6.26",
      notes: [
        "Menu pages no longer apply a full-screen blur/transform to the hidden battlefield and the covered canvas skips redraws while menus are open.",
        "Settings login/admin controls were removed; the dev panel remains available only through the explicit devtools query flag."
      ]
    },
    {
      version: "0.6.27",
      notes: [
        "Canvas layout measurement now runs only on resize or map-dimension changes instead of forcing a DOM layout read every render frame."
      ]
    },
    {
      version: "0.6.28",
      notes: [
        "Performance sampling now reports true render-frame pacing for frame/p95/p99, with JavaScript callback cost shown separately as js.",
        "Screen shake uses visual-only randomness so render FPS no longer advances seeded combat RNG.",
        "The scripted first Archer Special Upgrade runs only while the Map 1 Tutorial setting is enabled; all other choices keep normal Star-influenced rarity RNG.",
        "Reduced Effects now shows when the operating system's reduced-motion preference enables it, and visual-only rings are budgeted without changing combat effects."
      ]
    },
    {
      version: "0.6.29",
      notes: [
        "Gameplay readability pass: entrance/core markers, selected-tower targeting assist, core-threat telegraph and richer enemy HP/boss presentation were added.",
        "The new battlefield visuals respect Reduced Effects and do not modify combat values or targeting rules."
      ]
    },
    {
      version: "0.6.30",
      notes: [
        "Tower shots now have directional, tower-colored muzzle flashes; critical hits receive a stronger visual cue without changing their damage calculation.",
        "Runner, Tank, Siphon and Boss silhouettes were differentiated further. Poison now shows stacks plus effective damage per second in one compact badge.",
        "Floating damage text has an impact animation and clearer critical-hit treatment; all additions are render-only and honor Reduced Effects."
      ]
    },
    {
      version: "0.6.31",
      notes: [
        "The wave panel shows incoming groups in spawn order, including counts and wave-wide resistance.",
        "On Neo City, tanks lead wave 6. In wave 8, two groups of runners flank the tank column in the spawn queue.",
        "Calling waves early stops at each campaign map's final wave. Choose Endless after clearing it to continue."
      ]
    },
    {
      version: "0.6.32",
      notes: [
        "At level 5, each Archer can choose Piercing Shot or Focused Fire in its tower panel. This choice is separate from its Special Upgrade roll."
      ]
    },
    {
      version: "0.6.33",
      notes: [
        "Wave 10 previews the first boss’s repeating Cleanse and Summon cycle. Its Exposed window is marked on the boss and timed in the wave panel.",
        "Archer’s level 5 upgrade explains when to specialize. Focused Fire now shows a shot-damage example in the picker and Codex."
      ]
    }
  ];
  patchHistory.push({
    version: "0.6.34",
    notes: [
      "Waves 6 and 8 now use the same formations on every map.",
      "Calling an early wave keeps each enemy's core damage tied to its own wave.",
      "Calling waves early banks every Core Uplink cast. Each cast pays at its original wave's rate when the field clears.",
      "Placement previews highlight the path in firing range, or nearby allies for Peel.",
      "Spawn and core tiles are reserved on every map. Towers already built there in older saves can finish their run.",
      "The defeat screen identifies the enemy that broke through and how much health it had left."
    ]
  });
  patchHistory.push({ version: "0.6.35", notes: [
    "Every tower chooses a permanent basic specialization at level 5 and a skill specialization at level 15, after its Special Upgrade.",
    "Open the damage meter to inspect individual towers. Switch off projectiles to see your layout during battle or after defeat.",
    "Crowded fights use lighter effects. Enemies have distinct silhouettes and Frostbite marks frozen targets.",
    "The map editor previews the route enemies actually walk."
  ] });
  const orderedPatchHistory = [...patchHistory].reverse();
  const rewardClaimed = hasStartGoldRewardClaimed();
  const tutorialSteps = Array.isArray(settings?.tutorial?.completedStepIds) ? settings.tutorial.completedStepIds : [];
  const tutorialComplete = TUTORIAL_STEP_ORDER.every(id => tutorialSteps.includes(id));
  menuPatchNotes.innerHTML = `
    <div class="menuPatchNotesTitle">Patch Notes <span class="menuPatchNotesArrow">▼</span></div>
    <div class="menuPatchNotesMore">
      ${orderedPatchHistory.map(section => `
        <div class="menuPatchNotesHint">v${escapeHtml(section.version)}</div>
        <ul>${section.notes.map(n => `<li>${escapeHtml(n)}</li>`).join("")}</ul>
      `).join("")}
      <div class="menuPatchRewardWrap">
        <button
          type="button"
          class="menuPatchRewardBtn${rewardClaimed ? " claimed" : ""}"
          data-start-gold-reward="1"
          ${(rewardClaimed || !tutorialComplete) ? "disabled" : ""}
        >${escapeHtml(getStartGoldRewardText(rewardClaimed))}</button>
      </div>
    </div>
  `;
  const rewardBtn = menuPatchNotes.querySelector("[data-start-gold-reward]");
  if (rewardBtn) {
    rewardBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (hasStartGoldRewardClaimed() || !tutorialComplete) return;
      claimStartGoldReward();
      rewardBtn.disabled = true;
      rewardBtn.classList.add("claimed");
      rewardBtn.textContent = getStartGoldRewardText(true);
      if (typeof game?.logEvent === "function") {
        game.logEvent(`Permanent reward unlocked: Starting Gold +${START_GOLD_REWARD_BONUS}.`);
      }
    });
  }
  menuPatchNotes.onclick = (ev) => {
    if (ev.target instanceof Element && ev.target.closest(".menuPatchRewardWrap")) return;
    menuPatchNotes.classList.toggle("expanded");
  };
}

function openMapSelect(){
  closeMenuCodexDetail();
  hideCustomMaps();
  hideMapEditorPage();
  mapSelectPage = 0;
  renderMapSelect();
  setMenuRouteState("mapSelect");
}

function hideMapSelect(){
  closeMenuCodexDetail();
  bodyEl.classList.remove("mapSelectOpen", "customMapsOpen", "mapEditorOpen");
  hideCustomMaps();
}

function openCustomMaps(){
  closeMenuCodexDetail();
  renderCustomMaps();
  setMenuRouteState("customMaps");
}

function hideCustomMaps(){
  closeMenuCodexDetail();
  bodyEl.classList.remove("customMapsOpen");
}

function renderCustomMaps(){
  if (!customMapsGrid) return;
  const store = readCustomMapsStore();
  if (!store.maps.length) {
    customMapsGrid.innerHTML = `<div class="customMapsEmpty">No custom maps played yet. Open Map Editor and press Play to add one.</div>`;
    return;
  }
  customMapsGrid.innerHTML = store.maps.map((m) => `
    <div class="customMapCard" data-custom-map-id="${escapeHtml(m.id)}">
      <div class="customMapName">${escapeHtml(m.name)}</div>
      <div class="customMapMeta">Last Played: ${escapeHtml(formatPlayedAt(m.lastPlayedAt))}</div>
      <div class="customMapActions">
        <button type="button" class="good" data-custom-map-play="${escapeHtml(m.id)}">Play</button>
        <button type="button" data-custom-map-load="${escapeHtml(m.id)}">Load To Editor</button>
      </div>
    </div>
  `).join("");
}

function openMapEditorPage(){
  closeMenuCodexDetail();
  hideCustomMaps();
  setMenuRouteState("mapEditor");
  closeMapCodeModal();
  mapEditorState.dragPaint = false;
  refreshMapEditorStatus();
  renderMapEditor();
}

function hideMapEditorPage(){
  closeMenuCodexDetail();
  bodyEl.classList.remove("mapEditorOpen");
  mapEditorState.dragPaint = false;
  mapEditorState.hover = null;
  closeMapCodeModal();
}

function renderMapSelect(){
  if (!mapSelectGrid) return;
  const catalog = getMapCatalog();
  const pageSize = Math.max(1, MAP_PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(catalog.length / pageSize));
  mapSelectPage = Math.max(0, Math.min(totalPages - 1, Math.floor(mapSelectPage)));
  const start = mapSelectPage * pageSize;
  const pageRows = catalog.slice(start, start + pageSize);
  const progress = readMapProgress();
  mapSelectGrid.innerHTML = pageRows.map((entry, localIdx) => {
    const idx = start + localIdx;
    const unlocked = isMapUnlocked(idx, progress);
    const cardProgress = progress.maps[idx];
    const targetWave = getMapTargetWave(idx, entry);
    const star1 = !!cardProgress?.stars?.star1;
    const star2 = !!cardProgress?.stars?.star2;
    const star3 = !!cardProgress?.stars?.star3;
    const star4 = !!cardProgress?.stars?.star4;
    const star5 = !!cardProgress?.stars?.star5;
    const maxWave = Math.max(0, Math.floor(Number(cardProgress?.maxWave) || 0));
    const playable = !!entry.playable && unlocked;
    const lockText = unlocked
      ? (entry.playable ? "Playable" : "Template")
      : "Win previous map";
    const bgStyle = entry.image
      ? `style="background-image:url('${escapeHtml(entry.image)}')"`
      : "";
    const wipBadge = entry.wip
      ? `<div class="mapCardWip">WORK IN PROGRESS</div>`
      : "";
    return `
      <button class="mapCard ${playable ? "playable" : "locked"} ${entry.wip ? "wipCard" : ""}" type="button" data-map-card="${idx}">
        <div class="mapCardImage" ${bgStyle}></div>
        <div class="mapCardShade"></div>
        ${wipBadge}
        <div class="mapCardName">${escapeHtml(entry.title)}</div>
        <div class="mapCardTarget">Target Wave: ${targetWave}${entry.challenge ? " · " + escapeHtml(entry.challenge) : ""}</div>
        <div class="mapCardStars">
          ${renderStarNode("star5", star5, 5, targetWave)}
          ${renderStarNode("star2", star2, 2, targetWave)}
          ${renderStarNode("star1", star1, 1, targetWave)}
          ${renderStarNode("star3", star3, 3, targetWave)}
          ${renderStarNode("star4", star4, 4, targetWave)}
        </div>
        <div class="mapCardStats">Max Wave: ${maxWave}</div>
        <div class="mapCardLock">${escapeHtml(lockText)}</div>
      </button>
    `;
  }).join("");

  const hasMultiPage = totalPages > 1;
  if (mapSelectPrevBtn) {
    mapSelectPrevBtn.classList.toggle("hidden", !hasMultiPage);
    mapSelectPrevBtn.disabled = !hasMultiPage;
  }
  if (mapSelectNextBtn) {
    mapSelectNextBtn.classList.toggle("hidden", !hasMultiPage);
    mapSelectNextBtn.disabled = !hasMultiPage;
  }
}

function readRunSave(){
  const parse = (raw) => {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === "object") ? parsed : null;
    } catch (_) {
      return null;
    }
  };
  try {
    return parse(localStorage.getItem(RUN_SAVE_KEY))
      || parse(localStorage.getItem(RUN_SAVE_BACKUP_KEY));
  } catch (_) {
    return null;
  }
}

function writeRunSave(data){
  try {
    const serialized = JSON.stringify(data);
    const current = localStorage.getItem(RUN_SAVE_KEY);
    if (current) {
      try {
        const parsed = JSON.parse(current);
        if (parsed && typeof parsed === "object") {
          localStorage.setItem(RUN_SAVE_BACKUP_KEY, current);
        }
      } catch (_) {}
    }
    localStorage.setItem(RUN_SAVE_KEY, serialized);
  } catch (_) {}
}

function clearRunSave(){
  try {
    localStorage.removeItem(RUN_SAVE_KEY);
    localStorage.removeItem(RUN_SAVE_BACKUP_KEY);
  } catch (_) {}
}

function updateContinueButton(){
  if (menuContinueBtn) menuContinueBtn.disabled = !readRunSave();
}

function shouldAutoSaveOnUnload(){
  if (isMainMenuOpen()) return false;
  if (game?.gameOver) return false;
  if (!game?.started) return false;
  return true;
}

function persistRunSaveOnUnload(){
  try {
    if (!shouldAutoSaveOnUnload()) return;
    const saveData = game.createRunSaveData();
    writeRunSave(saveData);
    if (!game.isCustomMapRun) {
      updateMapProgressMaxWave(saveData.mapIndex, Math.max(saveData.resumeWave, saveData?.stats?.maxWaveSeen || 0));
    }
  } catch (_) {}
}

function bindAutoSaveOnUnload(){
  window.addEventListener("beforeunload", persistRunSaveOnUnload);
  window.addEventListener("pagehide", persistRunSaveOnUnload);
}

function applyAudioSettings(){
  const vol = Number(settings.audio?.volume);
  const safeVol = Number.isFinite(vol) ? clamp(vol, 0, 1) : 0.18;
  const muted = !!settings.audio?.muted;
  const musicVol = Number(settings.audio?.musicVolume);
  const safeMusicVol = Number.isFinite(musicVol) ? clamp(musicVol, 0, 1) : 0.20;
  const musicMuted = !!settings.audio?.musicMuted;
  SFX.setVolume(safeVol);
  SFX.setMuted(muted);
  MUSIC.setVolume(safeMusicVol);
  MUSIC.setMuted(musicMuted);
  settings.audio.volume = safeVol;
  settings.audio.muted = muted;
  settings.audio.musicVolume = safeMusicVol;
  settings.audio.musicMuted = musicMuted;
  if (!musicInteractionUnlocked) {
    MUSIC.pause();
    return;
  }
  if (musicMuted || safeMusicVol <= 0) MUSIC.pause();
  else MUSIC.play();
}

function bindMusicAutoStart(){
  if (bindMusicAutoStart._done) return;
  bindMusicAutoStart._done = true;
  const tryStartMusic = () => {
    if (settings.audio.musicMuted) return;
    if ((settings.audio.musicVolume ?? 0) <= 0) return;
    MUSIC.setScene(isMainMenuOpen() ? "menu" : "game");
    MUSIC.play();
  };
  const onUnlock = () => {
    musicInteractionUnlocked = true;
    tryStartMusic();
    applyAudioSettings();
    window.removeEventListener("pointerdown", onUnlock);
    window.removeEventListener("keydown", onUnlock);
  };
  window.addEventListener("pointerdown", onUnlock, { once: true });
  window.addEventListener("keydown", onUnlock, { once: true });
}

function persistSettings(applyAudio = true){
  settings = cloneSettings(saveSettings(settings));
  if (applyAudio) applyAudioSettings();
}

function bindMainMenu(){
  if (menuNewGameBtn) {
    menuNewGameBtn.onclick = () => {
      const openMaps = () => {
        clearRunSave();
        updateContinueButton();
        closePauseMenuVisual();
        openMapSelect();
      };
      if (readRunSave()) {
        openConfirm(
          "New Game?",
          "Saved progress will be overwritten. Open map selection?",
          "Open Maps",
          openMaps
        );
      } else {
        openMaps();
      }
    };
  }

  if (menuContinueBtn) {
    menuContinueBtn.onclick = () => {
      const saveData = readRunSave();
      if (!saveData) {
        updateContinueButton();
        return;
      }
      if (!game.loadRunSave(saveData)) {
        clearRunSave();
        updateContinueButton();
        return;
      }
      const migratedFrom = (typeof game.getLastLoadMigrationSchema === "function")
        ? game.getLastLoadMigrationSchema()
        : null;
      if (Number.isFinite(migratedFrom) && migratedFrom > 0) {
        writeRunSave(game.createRunSaveData());
      }
      closePauseMenuVisual();
      if (!game.isCustomMapRun) {
        updateMapProgressMaxWave(game.mapIndex, Math.max(game.currentWave, game.getStatsSnapshot().maxWaveSeen));
      }
      hideMainMenu();
    };
  }

  if (menuSettingsBtn) menuSettingsBtn.onclick = () => openSettings();
  if (menuStatsBtn) menuStatsBtn.onclick = () => openStatistics();
  if (menuRarityDetailsBtn && menuRarityDetailsPanel) {
    menuRarityDetailsBtn.onclick = (ev) => {
      ev.preventDefault();
      menuRarityDetailsPanel.classList.toggle("hidden");
      if (!menuRarityDetailsPanel.classList.contains("hidden")) {
        renderMenuRarityDetailsPanel(getRarityUpgradeLevel(readMapProgress()));
      }
    };
  }
  if (menuRarityResetBtn) {
    menuRarityResetBtn.onclick = (ev) => {
      ev.preventDefault();
      openConfirm(
        "Reset Rarity Upgrades?",
        "This will reset rarity upgrade level to 0 and refund all spent stars.",
        "Reset",
        () => {
          const progress = readMapProgress();
          const prevLevel = getRarityUpgradeLevel(progress);
          if (prevLevel <= 0) {
            refreshMenuRarityPanel(progress);
            return;
          }
          progress.rarityUpgradeLevel = 0;
          writeMapProgress(progress);
          refreshMenuRarityPanel(progress);
          if (typeof game?.logEvent === "function") {
            game.logEvent(`Rarity upgrades reset: Lv ${prevLevel} -> Lv 0 (stars refunded).`);
          }
        }
      );
    };
  }
  if (menuRarityUpgradeBtn) {
    menuRarityUpgradeBtn.addEventListener("pointerenter", () => setRarityPreviewVisible(true));
    menuRarityUpgradeBtn.addEventListener("pointerleave", () => setRarityPreviewVisible(false));
    menuRarityUpgradeBtn.addEventListener("focus", () => setRarityPreviewVisible(true));
    menuRarityUpgradeBtn.addEventListener("blur", () => setRarityPreviewVisible(false));
    menuRarityUpgradeBtn.onclick = (ev) => {
      ev.preventDefault();
      const progress = readMapProgress();
      const level = getRarityUpgradeLevel(progress);
      if (level >= RARITY_UPGRADE_MAX_LEVEL) return;
      const cost = getRarityUpgradeCostForLevel(level);
      const available = getAvailableStars(progress);
      if (available < cost) return;
      progress.rarityUpgradeLevel = Math.min(RARITY_UPGRADE_MAX_LEVEL, level + 1);
      progress.rarityIntroSeen = true;
      writeMapProgress(progress);
      refreshMenuRarityPanel(progress);
      if (typeof game?.logEvent === "function") {
        game.logEvent(`Rarity upgrade purchased: Lv ${level} -> Lv ${level + 1} (-${cost}★).`);
      }
    };
  }

  if (fullscreenHintBtn) {
    fullscreenHintBtn.onclick = () => {
      const root = document.documentElement;
      const req = root.requestFullscreen || root.webkitRequestFullscreen || root.msRequestFullscreen;
      if (typeof req === "function") req.call(root);
    };
  }
}

function bindMapSelect(){
  if (mapSelectBackBtn) {
    mapSelectBackBtn.onclick = () => {
      hideMapEditorPage();
      hideMapSelect();
    };
  }

  if (mapEditorOpenBtn) {
    mapEditorOpenBtn.onclick = () => {
      resetMapEditorBlank();
      openMapEditorPage();
    };
  }

  if (customMapsOpenBtn) {
    customMapsOpenBtn.onclick = () => {
      hideMapEditorPage();
      openCustomMaps();
    };
  }

  if (customMapsBackBtn) {
    customMapsBackBtn.onclick = () => {
      hideCustomMaps();
    };
  }

  if (mapEditorBackBtn) {
    mapEditorBackBtn.onclick = () => {
      hideMapEditorPage();
    };
  }

  if (mapSelectPrevBtn) {
    mapSelectPrevBtn.onclick = () => {
      const totalPages = Math.max(1, Math.ceil(getMapCatalog().length / Math.max(1, MAP_PAGE_SIZE)));
      if (totalPages <= 1) return;
      mapSelectPage = (mapSelectPage - 1 + totalPages) % totalPages;
      renderMapSelect();
    };
  }

  if (mapSelectNextBtn) {
    mapSelectNextBtn.onclick = () => {
      const totalPages = Math.max(1, Math.ceil(getMapCatalog().length / Math.max(1, MAP_PAGE_SIZE)));
      if (totalPages <= 1) return;
      mapSelectPage = (mapSelectPage + 1) % totalPages;
      renderMapSelect();
    };
  }

  if (mapSelectGrid) {
    mapSelectGrid.addEventListener("click", (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest("[data-map-card]") : null;
      if (!target) return;
      const cardIndex = Math.max(0, Math.floor(Number(target.getAttribute("data-map-card")) || 0));
      const mapDef = getMapCatalog()[cardIndex];
      const progress = readMapProgress();
      if (!isMapUnlocked(cardIndex, progress)) return;
      if (!mapDef?.playable) return;
      closePauseMenuVisual();
      game.startFreshRun({ mapIndex: Math.max(0, Math.floor(Number(mapDef.mapIndex) || 0)) });
      hideMainMenu();
    });
  }

  if (customMapsGrid) {
    customMapsGrid.addEventListener("click", (ev) => {
      const target = ev.target instanceof Element ? ev.target : null;
      if (!target) return;
      const playBtn = target.closest("[data-custom-map-play]");
      const loadBtn = target.closest("[data-custom-map-load]");
      if (!playBtn && !loadBtn) return;
      const id = String((playBtn || loadBtn)?.getAttribute(playBtn ? "data-custom-map-play" : "data-custom-map-load") || "");
      if (!id) return;
      const store = readCustomMapsStore();
      const entry = store.maps.find(m => m.id === id);
      if (!entry) return;

      try {
        const parsed = parseMapCode(entry.code);
        if (loadBtn) {
          decodeEditorMapCode(entry.code);
          hideCustomMaps();
          openMapEditorPage();
          refreshMapEditorStatus();
          renderMapEditor();
          return;
        }
        clearRunSave();
        updateContinueButton();
        closePauseMenuVisual();
        upsertPlayedCustomMap({ name: parsed.name, code: entry.code });
        game.startFreshRun({
          customMapDef: {
            name: parsed.name,
            gridW: MAP_EDITOR_W,
            gridH: MAP_EDITOR_H,
            entrance: parsed.spawn,
            exit: parsed.core,
            grid: parsed.grid,
            hazards: []
          },
          mapIndex: 0
        });
        hideMainMenu();
      } catch (_) {
        setMapEditorStatus("Custom map code is invalid.", true);
      }
    });
  }
}

function bindMapEditor(){
  if (mapEditorToolPathBtn) mapEditorToolPathBtn.onclick = () => setMapEditorTool("path");
  if (mapEditorToolSpawnBtn) mapEditorToolSpawnBtn.onclick = () => setMapEditorTool("spawn");
  if (mapEditorToolCoreBtn) mapEditorToolCoreBtn.onclick = () => setMapEditorTool("core");
  if (mapEditorToolObstacleBtn) mapEditorToolObstacleBtn.onclick = () => setMapEditorTool("obstacle");
  if (mapEditorToolEraseBtn) mapEditorToolEraseBtn.onclick = () => setMapEditorTool("erase");

  if (mapEditorClearBtn) {
    mapEditorClearBtn.onclick = () => {
      mapEditorState.grid = createEmptyEditorGrid();
      mapEditorState.spawn = null;
      mapEditorState.core = null;
      if (mapEditorNameInput) mapEditorNameInput.value = "Custom Map";
      refreshMapEditorStatus();
      renderMapEditor();
    };
  }

  if (mapEditorExportBtn) {
    mapEditorExportBtn.onclick = () => {
      const v = refreshMapEditorStatus();
      if (!v.ok) {
        const msg = v.issues?.[0] || "Map is not valid for export.";
        setMapEditorStatus(msg, true);
        return;
      }
      try {
        const code = encodeEditorMapCode();
        const opened = openMapCodeModal("export", code);
        if (!opened) {
          try {
            if (navigator?.clipboard?.writeText) {
              navigator.clipboard.writeText(code).catch(() => {});
            }
          } catch (_) {}
          try { window.prompt("Copy map code:", code); } catch (_) {}
        }
        setMapEditorStatus("Map code generated.", false);
      } catch (err) {
        const msg = (err && typeof err.message === "string") ? err.message : "Export failed.";
        setMapEditorStatus(msg, true);
      }
    };
  }

  if (mapEditorImportBtn) {
    mapEditorImportBtn.onclick = () => {
      if (openMapCodeModal("import", "")) {
        setMapEditorStatus("Paste a map code and press Load.", false);
        return;
      }
      const raw = window.prompt("Paste map code:");
      if (!raw) return;
      try {
        decodeEditorMapCode(raw);
        refreshMapEditorStatus();
        renderMapEditor();
        setMapEditorStatus("Map code imported.", false);
      } catch (err) {
        const msg = (err && typeof err.message === "string") ? err.message : "Invalid map code.";
        setMapEditorStatus(msg, true);
      }
    };
  }

  if (mapEditorNameInput) {
    mapEditorNameInput.addEventListener("blur", () => {
      mapEditorNameInput.value = normalizeCustomMapName(mapEditorNameInput.value);
    });
  }

  if (mapEditorPlayBtn) {
    mapEditorPlayBtn.onclick = () => {
      const v = refreshMapEditorStatus();
      if (!v.ok) return;
      clearRunSave();
      updateContinueButton();
      closePauseMenuVisual();
      closeMapCodeModal();
      const mapDef = buildMapDefFromEditor();
      if (!mapDef) {
        setMapEditorStatus("Spawn and Core are required.", true);
        return;
      }
      const mapCode = encodeEditorMapCode();
      upsertPlayedCustomMap({ name: mapDef.name, code: mapCode });
      game.startFreshRun({ customMapDef: mapDef, mapIndex: 0 });
      hideMainMenu();
    };
  }

  if (mapCodeCloseBtn) mapCodeCloseBtn.onclick = () => closeMapCodeModal();
  if (mapCodeCopyBtn) {
    mapCodeCopyBtn.onclick = async () => {
      const text = mapCodeInput?.value || "";
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        setMapEditorStatus("Map code copied.", false);
      } catch (_) {
        try {
          if (mapCodeInput) {
            mapCodeInput.focus();
            mapCodeInput.select();
            document.execCommand("copy");
            setMapEditorStatus("Map code copied.", false);
            return;
          }
        } catch (_) {}
        setMapEditorStatus("Clipboard copy failed.", true);
      }
    };
  }
  if (mapCodeApplyBtn) {
    mapCodeApplyBtn.onclick = () => {
      try {
        decodeEditorMapCode(mapCodeInput?.value || "");
        closeMapCodeModal();
        refreshMapEditorStatus();
        renderMapEditor();
      } catch (err) {
        const msg = (err && typeof err.message === "string") ? err.message : "Invalid map code.";
        setMapEditorStatus(msg, true);
      }
    };
  }

  if (mapEditorCanvas) {
    mapEditorCanvas.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      const cell = mapEditorPointToCell(ev);
      if (!cell) return;
      mapEditorState.hover = cell;
      mapEditorApplyTool(cell);
      mapEditorState.dragPaint = (mapEditorState.tool === "path" || mapEditorState.tool === "obstacle" || mapEditorState.tool === "erase");
      if (mapEditorCanvas.setPointerCapture) mapEditorCanvas.setPointerCapture(ev.pointerId);
      refreshMapEditorStatus();
      renderMapEditor();
      ev.preventDefault();
    });

    mapEditorCanvas.addEventListener("pointermove", (ev) => {
      const cell = mapEditorPointToCell(ev);
      mapEditorState.hover = cell;
      if (mapEditorState.dragPaint && cell) {
        mapEditorApplyTool(cell);
        refreshMapEditorStatus();
      }
      renderMapEditor();
    });

    const stopDraw = () => { mapEditorState.dragPaint = false; };
    mapEditorCanvas.addEventListener("pointerup", stopDraw);
    mapEditorCanvas.addEventListener("pointercancel", stopDraw);
    mapEditorCanvas.addEventListener("pointerleave", () => {
      mapEditorState.hover = null;
      renderMapEditor();
    });
  }

  window.addEventListener("resize", () => {
    if (!bodyEl.classList.contains("mapEditorOpen")) return;
    renderMapEditor();
  });

  window.addEventListener("keydown", (ev) => {
    if (!bodyEl.classList.contains("mapEditorOpen")) return;
    if (isTextInputTarget(ev.target)) return;
    if (ev.code === "KeyW") {
      setMapEditorTool("path");
      ev.preventDefault();
      return;
    }
    if (ev.code === "KeyS") {
      setMapEditorTool("spawn");
      ev.preventDefault();
      return;
    }
    if (ev.code === "KeyC") {
      setMapEditorTool("core");
      ev.preventDefault();
      return;
    }
    if (ev.code === "KeyO") {
      setMapEditorTool("obstacle");
      ev.preventDefault();
      return;
    }
    if (ev.code === "KeyD" || ev.code === "Delete" || ev.code === "Backspace") {
      setMapEditorTool("erase");
      ev.preventDefault();
    }
  });
}

function bindSettingsModal(){
  if (settingsCloseBtn) settingsCloseBtn.onclick = () => closeSettings();
  if (settingsBack) {
    settingsBack.addEventListener("pointerdown", (ev) => {
      if (ev.target === settingsBack) closeSettings();
    });
  }

  if (settingsVolumeSlider) {
    settingsVolumeSlider.addEventListener("input", () => {
      const pct = clamp(Number(settingsVolumeSlider.value), 0, 100);
      settings.audio.volume = pct / 100;
      if (settings.audio.volume > 0 && settings.audio.muted) settings.audio.muted = false;
      persistSettings(true);
      syncSettingsUI();
    });
  }

  if (settingsMuteBtn) {
    settingsMuteBtn.onclick = () => {
      settings.audio.muted = !settings.audio.muted;
      persistSettings(true);
      syncSettingsUI();
    };
  }

  if (settingsMusicVolumeSlider) {
    settingsMusicVolumeSlider.addEventListener("input", () => {
      const pct = clamp(Number(settingsMusicVolumeSlider.value), 0, 100);
      settings.audio.musicVolume = pct / 100;
      if (settings.audio.musicVolume > 0 && settings.audio.musicMuted) settings.audio.musicMuted = false;
      persistSettings(true);
      syncSettingsUI();
    });
  }

  if (settingsMusicMuteBtn) {
    settingsMusicMuteBtn.onclick = () => {
      settings.audio.musicMuted = !settings.audio.musicMuted;
      persistSettings(true);
      syncSettingsUI();
    };
  }

  if (settingsTutorialToggleBtn) {
    settingsTutorialToggleBtn.onclick = () => {
      if (!settings.tutorial || typeof settings.tutorial !== "object") settings.tutorial = { enabled: true, completedStepIds: [] };
      settings.tutorial.enabled = settings.tutorial.enabled === false;
      persistSettings(false);
      syncSettingsUI();
      if (tutorialController) tutorialController.handleSettingsChanged();
    };
  }

  if (settingsLowEffectsToggleBtn) {
    settingsLowEffectsToggleBtn.onclick = () => {
      const graphics = ensureGraphicsSettings();
      graphics.lowEffects = !graphics.lowEffects;
      persistSettings(false);
      applyVisualSettings();
    };
  }

  if (settingsTutorialResetBtn) {
    settingsTutorialResetBtn.onclick = () => {
      if (!isMainMenuOpen()) return;
      if (tutorialController) tutorialController.resetProgress();
      syncSettingsUI();
    };
  }

  if (settingsResetKeybindsBtn) {
    settingsResetKeybindsBtn.onclick = () => {
      for (const def of KEYBIND_DEFS) settings.keybinds[def.id] = def.defaultCode;
      persistSettings(false);
      renderKeybindRows();
    };
  }

}

function syncSettingsUI(){
  applyVisualSettings();
  if (!settings.tutorial || typeof settings.tutorial !== "object") {
    settings.tutorial = { enabled: true, completedStepIds: [] };
  }
  const volPct = Math.round(clamp(settings.audio.volume * 100, 0, 100));
  if (settingsVolumeSlider) settingsVolumeSlider.value = String(volPct);
  if (settingsVolumeValue) settingsVolumeValue.textContent = `${volPct}%`;
  if (settingsMuteBtn) settingsMuteBtn.textContent = settings.audio.muted ? "Effects Unmute" : "Effects Mute";
  const musicVolPct = Math.round(clamp((settings.audio.musicVolume ?? 0) * 100, 0, 100));
  if (settingsMusicVolumeSlider) settingsMusicVolumeSlider.value = String(musicVolPct);
  if (settingsMusicVolumeValue) settingsMusicVolumeValue.textContent = `${musicVolPct}%`;
  if (settingsMusicMuteBtn) settingsMusicMuteBtn.textContent = settings.audio.musicMuted ? "Music Unmute" : "Music Mute";
  if (settingsTutorialToggleBtn) settingsTutorialToggleBtn.textContent = settings.tutorial.enabled === false ? "Tutorial OFF" : "Tutorial ON";
  const completedTutorialSteps = Array.isArray(settings.tutorial.completedStepIds)
    ? settings.tutorial.completedStepIds.filter(stepId => TUTORIAL_STEP_ORDER.includes(stepId)).length
    : 0;
  if (settingsTutorialProgress) settingsTutorialProgress.textContent = `Completed: ${completedTutorialSteps}/${TUTORIAL_STEP_ORDER.length}`;
  const canResetTutorial = completedTutorialSteps > 0 && isMainMenuOpen();
  if (settingsTutorialResetBtn) {
    settingsTutorialResetBtn.disabled = !canResetTutorial;
    settingsTutorialResetBtn.title = isMainMenuOpen()
      ? ""
      : "Tutorial reset is available only in Main Menu settings.";
  }
  syncInGameAdminPanel();
}

function openSettings(){
  stopKeybindCapture();
  syncSettingsUI();
  renderKeybindRows();
  if (settingsBack) settingsBack.style.display = "flex";
}

function closeSettings(){
  stopKeybindCapture();
  if (settingsBack) settingsBack.style.display = "none";
}

function renderKeybindRows(){
  if (!settingsKeybindList) return;
  settingsKeybindList.innerHTML = "";
  for (const def of KEYBIND_DEFS) {
    const row = document.createElement("div");
    row.className = "settingsKeybindRow";
    if (keybindCaptureAction === def.id) row.classList.add("capture");

    const label = document.createElement("div");
    label.className = "settingsKeybindLabel";
    label.textContent = def.label;

    const controls = document.createElement("div");
    controls.className = "settingsKeybindControls";

    const value = document.createElement("span");
    value.className = "settingsKeybindValue keyBadge";
    value.textContent = keybindCaptureAction === def.id
      ? "Press key..."
      : formatKeyCode(settings.keybinds[def.id]);

    const changeBtn = document.createElement("button");
    changeBtn.className = "settingsSmallBtn";
    changeBtn.textContent = keybindCaptureAction === def.id ? "..." : "Change";
    changeBtn.onclick = () => startKeybindCapture(def.id);

    const resetBtn = document.createElement("button");
    resetBtn.className = "settingsSmallBtn";
    resetBtn.textContent = "Reset";
    resetBtn.onclick = () => {
      settings.keybinds[def.id] = defaultCodeForAction(def.id);
      persistSettings(false);
      renderKeybindRows();
    };

    controls.appendChild(value);
    controls.appendChild(changeBtn);
    controls.appendChild(resetBtn);
    row.appendChild(label);
    row.appendChild(controls);
    settingsKeybindList.appendChild(row);
  }
}

function normalizeCapturedCode(ev){
  const rawCode = (typeof ev?.code === "string") ? ev.code.trim() : "";
  if (rawCode && rawCode !== "Unidentified") return rawCode;

  const key = (typeof ev?.key === "string") ? ev.key.trim() : "";
  if (!key) return null;
  if (key === " ") return "Space";
  if (key === "Esc") return "Escape";
  if (key === "Escape") return "Escape";
  if (key === "Enter") return "Enter";
  if (/^[a-zA-Z]$/.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[0-9]$/.test(key)) return `Digit${key}`;

  const keyMap = {
    "`": "Backquote",
    "-": "Minus",
    "=": "Equal",
    "[": "BracketLeft",
    "]": "BracketRight",
    ";": "Semicolon",
    "'": "Quote",
    ",": "Comma",
    ".": "Period",
    "/": "Slash",
    "\\": "Backslash"
  };
  return keyMap[key] || null;
}

function startKeybindCapture(actionId){
  keybindCaptureAction = actionId;
  renderKeybindRows();
  if (keybindCaptureHandler) return;
  keybindCaptureHandler = (ev) => {
    if (!keybindCaptureAction) return;
    const code = normalizeCapturedCode(ev);
    if (!code) return;
    if (code === "ShiftLeft" || code === "ShiftRight" || code === "ControlLeft" || code === "ControlRight" || code === "AltLeft" || code === "AltRight" || code === "MetaLeft" || code === "MetaRight") return;
    ev.preventDefault();
    ev.stopPropagation();
    settings.keybinds[keybindCaptureAction] = code;
    persistSettings(false);
    stopKeybindCapture();
    renderKeybindRows();
  };
  window.addEventListener("keydown", keybindCaptureHandler, true);
}

function stopKeybindCapture(){
  if (keybindCaptureHandler) {
    window.removeEventListener("keydown", keybindCaptureHandler, true);
    keybindCaptureHandler = null;
  }
  keybindCaptureAction = null;
}

function bindStatsModal(){
  if (statsCloseBtn) statsCloseBtn.onclick = () => closeStatistics();
  if (statsHardResetBtn) {
    statsHardResetBtn.onclick = () => {
      openConfirm(
        "Hard Reset Statistics?",
        "This will permanently clear lifetime stats, map stars/max-wave progress, and continue save. This cannot be undone.",
        "Hard Reset",
        () => {
          if (typeof game.hardResetPersistentStats === "function") {
            game.hardResetPersistentStats();
          }
          const resetProgress = createDefaultMapProgress();
          writeMapProgress(resetProgress);
          progressionState = createDefaultProgressionState();
          writeProgressionState(progressionState);
          clearRunSave();
          updateContinueButton();
          refreshMenuRarityPanel(resetProgress);
          renderMapSelect();
          syncMenuCodexEntryLocks();
          openStatistics();
        }
      );
    };
  }
  if (statsBack) {
    statsBack.addEventListener("pointerdown", (ev) => {
      if (ev.target === statsBack) closeStatistics();
    });
  }
}

function openStatistics(){
  try {
    const stats = (typeof game.getLifetimeStatsSnapshot === "function")
      ? game.getLifetimeStatsSnapshot()
      : game.getStatsSnapshot();
    const numberFmt = new Intl.NumberFormat("tr-TR");
    const asInt = (v) => Math.floor(Number.isFinite(Number(v)) ? Number(v) : 0);
    const asNum = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

    const totalKills = asInt(stats.totalKills);
    const totalDamage = asNum(stats.totalDamage);
    const maxSingleHit = asNum(stats.maxSingleHit);
    const maxWaveSeen = asInt(stats.maxWaveSeen);

    if (statsSummaryGrid) {
      statsSummaryGrid.innerHTML = [
        ["Total Kills", numberFmt.format(totalKills)],
        ["Total Damage", numberFmt.format(Math.round(totalDamage))],
        ["Max Single Hit", numberFmt.format(Math.round(maxSingleHit))],
        ["Max Seen Wave", numberFmt.format(maxWaveSeen)]
      ].map(([k, v]) => `
        <div class="statsSummaryItem">
          <span class="k">${k}</span>
          <span class="v">${v}</span>
        </div>
      `).join("");
    }

    const builds = stats.towerBuildCounts || {};
    const kills = stats.towerKillCounts || {};
    const damage = stats.towerDamage || {};
    const defs = towerDefsPeelLast();
    const totalBuilt = defs.reduce((sum, def) => sum + asInt(builds[def.id]), 0);

    if (statsTowerRows) {
      const rows = defs.map(def => {
        const built = asInt(builds[def.id]);
        const killCount = asInt(kills[def.id]);
        const dmg = asNum(damage[def.id]);
        const usagePct = totalBuilt > 0 ? (built / totalBuilt) * 100 : 0;
        return { id: def.id, name: def.name, built, killCount, dmg, usagePct };
      }).sort((a, b) => {
        if (a.id === "peel" && b.id !== "peel") return 1;
        if (b.id === "peel" && a.id !== "peel") return -1;
        return (b.built - a.built) || (b.dmg - a.dmg);
      });

      statsTowerRows.innerHTML = rows.map(r => `
        <div class="statsTowerRow">
          <div class="statsTowerTop">
            <span class="statsTowerName">${r.name}</span>
            <span class="statsTowerMeta">${numberFmt.format(r.built)} built • ${r.usagePct.toFixed(1)}%</span>
          </div>
          <div class="statsTowerBar"><div class="statsTowerFill" style="width:${r.usagePct.toFixed(1)}%"></div></div>
          <div class="statsTowerBottom">
            <span>Damage: ${numberFmt.format(Math.round(r.dmg))}</span>
            <span>Kills: ${numberFmt.format(r.killCount)}</span>
          </div>
        </div>
      `).join("");
    }

    if (statsBack) statsBack.style.display = "flex";
  } catch (err) {
    console.error("Statistics open failed:", err);
  }
}

function closeStatistics(){
  if (statsBack) statsBack.style.display = "none";
}

function bindConfirmModal(){
  if (confirmCancelBtn) confirmCancelBtn.onclick = () => closeConfirm();
  if (confirmAcceptBtn) {
    confirmAcceptBtn.onclick = () => {
      const action = confirmAcceptAction;
      closeConfirm();
      if (typeof action === "function") action();
    };
  }
  if (confirmBack) {
    confirmBack.addEventListener("pointerdown", (ev) => {
      if (ev.target === confirmBack) closeConfirm();
    });
  }
}

function openConfirm(title, text, acceptLabel, onAccept){
  confirmAcceptAction = (typeof onAccept === "function") ? onAccept : null;
  if (confirmTitle) confirmTitle.textContent = title || "Are you sure?";
  if (confirmText) confirmText.textContent = text || "";
  if (confirmAcceptBtn) confirmAcceptBtn.textContent = acceptLabel || "Confirm";
  if (confirmBack) confirmBack.style.display = "flex";
}

function closeConfirm(){
  confirmAcceptAction = null;
  if (confirmBack) confirmBack.style.display = "none";
}

function bindPauseMenu(){
  if (pauseResumeBtn) pauseResumeBtn.onclick = () => resumeFromPause(null);
  if (pauseSettingsBtn) pauseSettingsBtn.onclick = () => openSettings();
  if (pauseSaveQuitBtn) {
    pauseSaveQuitBtn.onclick = () => {
      const saveData = game.createRunSaveData();
      writeRunSave(saveData);
      if (!game.isCustomMapRun) {
        updateMapProgressMaxWave(saveData.mapIndex, Math.max(saveData.resumeWave, saveData?.stats?.maxWaveSeen || 0));
      }
      updateContinueButton();
      closePauseMenuVisual();
      game.gameSpeed = 0;
      game.syncSpeedUI(0);
      showMainMenu();
    };
  }

  if (pauseMenuHandle && pauseMenuPanel) {
    pauseMenuHandle.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      const rect = pauseMenuPanel.getBoundingClientRect();
      dragState = {
        id: ev.pointerId,
        offsetX: ev.clientX - rect.left,
        offsetY: ev.clientY - rect.top
      };
      pauseMenuPanel.style.transform = "none";
      if (pauseMenuPanel.setPointerCapture) pauseMenuPanel.setPointerCapture(ev.pointerId);
      ev.preventDefault();
    });
  }

  window.addEventListener("pointermove", (ev) => {
    if (!dragState || !pauseMenuPanel || dragState.id !== ev.pointerId) return;
    const maxX = window.innerWidth - pauseMenuPanel.offsetWidth - 8;
    const maxY = window.innerHeight - pauseMenuPanel.offsetHeight - 8;
    const x = clamp(ev.clientX - dragState.offsetX, 8, Math.max(8, maxX));
    const y = clamp(ev.clientY - dragState.offsetY, 8, Math.max(8, maxY));
    pauseMenuPanel.style.left = `${x}px`;
    pauseMenuPanel.style.top = `${y}px`;
    pauseMenuPanel.style.transform = "none";
  });

  const stopDrag = () => { dragState = null; };
  window.addEventListener("pointerup", stopDrag);
  window.addEventListener("pointercancel", stopDrag);
  window.addEventListener("resize", clampPausePanelToViewport);
}

function clampPausePanelToViewport(){
  if (!pauseMenuPanel) return;
  const rect = pauseMenuPanel.getBoundingClientRect();
  const maxX = window.innerWidth - rect.width - 8;
  const maxY = window.innerHeight - rect.height - 8;
  const x = clamp(rect.left, 8, Math.max(8, maxX));
  const y = clamp(rect.top, 8, Math.max(8, maxY));
  pauseMenuPanel.style.left = `${x}px`;
  pauseMenuPanel.style.top = `${y}px`;
  pauseMenuPanel.style.transform = "none";
}

function ensurePausePanelPosition(){
  if (!pauseMenuPanel) return;
  const rect = pauseMenuPanel.getBoundingClientRect();
  const x = clamp((window.innerWidth - rect.width) * 0.5, 8, Math.max(8, window.innerWidth - rect.width - 8));
  const y = clamp(window.innerHeight * 0.16, 8, Math.max(8, window.innerHeight - rect.height - 8));
  if (!pauseMenuPanel.dataset.positioned) {
    pauseMenuPanel.style.left = `${x}px`;
    pauseMenuPanel.style.top = `${y}px`;
    pauseMenuPanel.style.transform = "none";
    pauseMenuPanel.dataset.positioned = "1";
  }
}

function closePauseMenuVisual(){
  pauseMenuOpen = false;
  if (pauseMenuLayer) pauseMenuLayer.classList.remove("open");
}

function openPauseMenu(ctx){
  if (game.gameSpeed > 0) {
    pauseResumeSpeed = game.gameSpeed;
  } else if (ctx?.getLastNonZeroSpeed) {
    pauseResumeSpeed = Math.max(0.1, ctx.getLastNonZeroSpeed() || pauseResumeSpeed || 1.0);
  }
  pauseResumeSpeed = Math.max(0.1, pauseResumeSpeed || 1.0);

  if (ctx?.setLastNonZeroSpeed) ctx.setLastNonZeroSpeed(pauseResumeSpeed);
  if (ctx?.setSpeed) ctx.setSpeed(0);
  else {
    game.gameSpeed = 0;
    game.syncSpeedUI(0);
  }

  pauseMenuOpen = true;
  if (pauseMenuLayer) pauseMenuLayer.classList.add("open");
  ensurePausePanelPosition();
}

function resumeFromPause(ctx){
  if (!pauseMenuOpen) return;
  const resume = Math.max(0.1, pauseResumeSpeed || 1.0);
  closePauseMenuVisual();
  if (ctx?.setLastNonZeroSpeed) ctx.setLastNonZeroSpeed(resume);
  if (ctx?.setSpeed) ctx.setSpeed(resume);
  else {
    game.gameSpeed = resume;
    game.syncSpeedUI(resume);
  }
}
