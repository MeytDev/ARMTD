import assert from "node:assert/strict";
import { Simulation } from "./balance.mjs";
import { placements } from "./balance_geometry.mjs";
import { CONTENT_REGISTRY as registry } from "../game/content_registry.js";
import { SPECIALIZATIONS } from "../game/specializations.js";
import { DamageWindow } from "../game/dps_meter.js";
import { Tower, magePrestigeAuraProfile, sniperSecondaryScaledGain } from "../game/towers.js";
import { statValue } from "../game/tower_text.js";
import { getRandomState } from "../game/utils.js";

const game = new Simulation(0, 125);
for (const def of registry.towers.list) {
  const site = placements(game, def)[0];
  const paths = SPECIALIZATIONS[def.id];
  for (const basic of paths.basic) for (const skill of paths.skill) {
    const t = new Tower(def, site.x, site.y, game);
    assert.equal(t.chooseSpecialization("basic", basic.id), false);
    const rng = getRandomState();
    t.level = 5;
    assert.equal(t.chooseSpecialization("basic", basic.id), true);
    assert.equal(t.chooseSpecialization("basic", basic.id), false);
    assert.equal(t.chooseSpecialization("skill", skill.id), false);
    t.level = 15;
    assert.equal(t.chooseSpecialization("skill", skill.id), true);
    assert.equal(t.pendingSpecialization(), undefined);
    assert.equal(getRandomState(), rng);
    const copy = game.restoreTowerState(game.serializeTower(t));
    assert.equal(copy.basicPath, basic.id);
    assert.equal(copy.skillPath, skill.id);
    assert.equal(copy.range, t.range);
    if (skill.id === "flow") {
      t.mana = 0;
      t.manaGainOnHit();
      assert.equal(t.mana, t.manaOnHit * 1.15);
    }
  }
}
const legacy = game.restoreTowerState({ id: "archer", gx: 7, gy: 5, level: 15, archerSpecialization: "focus" });
assert.equal(legacy.basicPath, "focus");
assert.equal(legacy.pendingSpecialization(), "skill");
assert.equal(legacy.chooseSpecialization("skill", "__proto__"), false);

function skillAt15(id, pick) {
  const t = new Tower(registry.towers.get(id), 7, 5, game);
  t.level = 15;
  if (pick) assert.ok(t.chooseSpecialization("skill", pick));
  t.mana = t.maxMana;
  return t.def.skill(t);
}
assert.equal(skillAt15("archer", "draw").bonusPhysicalMultiplier, skillAt15("archer").bonusPhysicalMultiplier * 1.2);
assert.equal(skillAt15("mage", "relay").chain.jumps, skillAt15("mage").chain.jumps + 2);
assert.equal(skillAt15("breaker", "blast").radiusTiles, skillAt15("breaker").radiusTiles * 1.2);
assert.equal(skillAt15("blizzard", "deep").duration, skillAt15("blizzard").duration * 1.3);
assert.ok(skillAt15("poison", "culture").mult > skillAt15("poison").mult);
assert.equal(sniperSecondaryScaledGain(1, { skillPath: "growth" }), sniperSecondaryScaledGain(1) * 1.12);
const aura = magePrestigeAuraProfile({ basicPath: "charged", skillPath: "relay" });
assert.equal(aura.rangeBonus, magePrestigeAuraProfile().rangeBonus + 1);
assert.equal(aura.manaMultiplier, magePrestigeAuraProfile().manaMultiplier * 1.1);
const mage = registry.towers.get("mage");
assert.match(mage.skillDesc({ level: 5, AS: 2 }, statValue), /scale-speed[^>]+>0.085</);

const [a, b] = [{ def: { id: "poison" } }, { def: { id: "poison" } }];
game.damageWindow = new DamageWindow();
game.simTime = 10;
game.recordDamage(1000, b, 2000, new Map([[a, 3], [b, 1]]));
assert.equal(game.damageWindow.dps(a, 10), 150);
assert.equal(game.damageWindow.dps(b, 10), 50);
assert.equal(a.damageDealt, 750);
assert.equal(b.overkillDealt, 500);
assert.equal(game.damageWindow.dps(a, 15), 0);

function lateBattle(compact, showProjectiles, speed = 3) {
  const g = new Simulation(0, 131);
  g.gold = 1e12;
  g.coreHP = 1000;
  g.gameSpeed = speed;
  g.currentWave = 125;
  g.compactCombat = compact;
  g.simpleProjectiles = compact || !showProjectiles;
  g.showProjectiles = showProjectiles;
  for (const def of registry.towers.list) {
    const site = placements(g, def)[0];
    const t = g.purchaseTower(def, site.x, site.y);
    while (t.level < 20) t.upgradeBaseStats();
    t.chooseSpecialization("basic", SPECIALIZATIONS[def.id].basic[0].id);
    t.chooseSpecialization("skill", SPECIALIZATIONS[def.id].skill[0].id);
    t.mana = t.maxMana;
  }
  for (let i = 0; i < 48; i++) {
    const e = g.spawnWaveEnemy(["runner", "tank", "siphon"][i % 3], 125);
    e.pathIndex = i % (g.map.path.length - 2);
    const p = g.map.path[e.pathIndex];
    e.x = p.x + .5; e.y = p.y + .5;
  }
  // Same 18 s of game time at every speed: 1080 frames at 1x, 360 at 3x.
  for (let i = 0, frames = 1080 / speed; i < frames; i++) g.update(1 / 60);
  assert.ok(g.runStats.totalDamage > 0);
  assert.ok(g.runStats.supportBuffEvents > 0);
  return {
    rng: getRandomState(), hp: g.coreHP, gold: g.gold, kills: g.totalKills,
    damage: g.runStats.towerDamage, buffs: g.runStats.supportBuffEvents,
    enemies: g.enemies.map(e => [e.typeId, e.hp, e.pathIndex, e.poisonStacks, e.slowTime]),
    towers: g.towers.map(t => [t.damageDealt, t.kills, t.mana, t.secondaryLevel])
  };
}
const full = lateBattle(false, true);
assert.deepEqual(lateBattle(false, false), full);
assert.deepEqual(lateBattle(true, true), full);
assert.deepEqual(lateBattle(true, false), full);
// Game speed must not change the outcome: 1x and 2x replay the 3x battle exactly.
assert.deepEqual(lateBattle(false, true, 1), full);
assert.deepEqual(lateBattle(false, true, 2), full);
console.log("Combat checks passed: 28 tower builds, legacy Archer, RNG, poison attribution, four wave-125 graphics configurations and 1x/2x/3x speed parity.");
