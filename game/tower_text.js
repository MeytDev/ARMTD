// Ability formulas supply already-formatted numeric values and their scaling stat.
const labels = { magic: "Scales with Magic", attack: "Attack Damage contribution", speed: "Scales with Attack Speed" };
export function statValue(value, stat) {
  return '<span class="scale-' + stat + '" title="' + labels[stat] + '">' + value + '</span>';
}
