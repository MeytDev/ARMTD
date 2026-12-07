import { ARCHER_PATHS } from "./archer_specialization.js";

// Keys are permanent save identifiers. Colors and labels also appear on the tower HUD.
const colors = { reach: "#6ad6ea", impact: "#ffad78", control: "#94ddff", tempo: "#88e6ae", support: "#ceb1ff" };
const path = (id, name, type, description) => ({ id, name, type, description, color: colors[type] });
const reach = path("reach", "Extended Reach", "reach", "+0.55 tiles of targeting range.");
const flow = path("flow", "Steady Flow", "tempo", "+15% primary mana regeneration and mana gained on hit.");

export const SPECIALIZATIONS = {
  archer: {
    basic: Object.entries(ARCHER_PATHS).map(([id, p]) => path(id, p.name, id === "focus" ? "impact" : "reach", p.description)),
    skill: [path("draw", "Full Draw", "impact", "Power Shot’s physical damage multiplier is 20% higher."), flow]
  },
  mage: {
    basic: [path("charged", "Charged Bolts", "impact", "+18% magic damage on the primary bolt. After Prestige, Arcstorm grants 10% more mana to allies."), reach],
    skill: [path("relay", "Arc Relay", "reach", "Chain Bolt reaches two additional targets. After Prestige, Arcstorm reaches one extra tile."),
      path("flow", "Steady Flow", "tempo", "+15% primary mana gain. After Prestige, Arcstorm lasts 15% longer.")]
  },
  breaker: {
    basic: [path("breach", "Breach Rounds", "impact", "Each direct hit shreds 25% more armor."), reach],
    skill: [path("blast", "Wide Fracture", "reach", "Shatter Bomb has a 20% larger blast radius."), flow]
  },
  blizzard: {
    basic: [path("rime", "Clinging Rime", "control", "The direct hit’s slow lasts 35% longer."), reach],
    skill: [path("deep", "Deep Winter", "control", "Frost Pulse slows enemies for 30% longer."), flow]
  },
  poison: {
    basic: [path("venom", "Dense Venom", "impact", "Hits that deposit new Poison add 20% more stacks."), reach],
    skill: [path("culture", "Virulent Culture", "impact", "Toxic Surge increases the portion of its multiplier above ×1 by 15%."), flow]
  },
  sniper: {
    basic: [path("pin", "Pinning Round", "control", "Direct hits stop the target for 0.18s instead of 0.10s."), reach],
    skill: [path("growth", "Calibrated Growth", "impact", "Each future Secondary Level grants 12% more stat growth."), flow]
  },
  peel: {
    basic: [path("link", "Lasting Link", "support", "Buffs delivered by support bolts last 25% longer."), reach],
    skill: [path("surplus", "Uplink Relay", "support", "A support bolt launched on a Core Uplink cast can visit two additional allies."), flow]
  }
};

export const STAGE_LEVEL = { basic: 5, skill: 15 };
export function chosenPath(t, stage) {
  return SPECIALIZATIONS[t.def.id]?.[stage]?.find(p => p.id === t[stage + "Path"]);
}
export function manaRate(t) { return t.skillPath === "flow" ? 1.15 : 1; }
