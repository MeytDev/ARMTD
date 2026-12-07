// Unit-space silhouettes are shared by the battlefield and the field guide.
const units = {
  runner: { size: 0.19, fill: "#ed467b", edge: "#ffd1db", points: [[-1,-.74],[1.12,0],[-1,.74],[-.54,0]] },
  tank: { size: 0.31, fill: "#536982", edge: "#d5e1ec", points: [[-.65,-.84],[.65,-.84],[1,-.43],[1,.43],[.65,.84],[-.65,.84],[-1,.43],[-1,-.43]] },
  siphon: { size: 0.25, fill: "#008baa", edge: "#a9f4ff", points: [[0,-1.14],[.82,0],[0,1.14],[-.82,0]] },
  boss: { size: 0.43, fill: "#b47a24", edge: "#fff0a3", points: [[-1,-.66],[-.44,-.34],[0,-1],[.44,-.34],[1,-.66],[.83,.51],[0,1],[-.83,.51]] }
};
export function enemyRadius(id, tile) { return (units[id] || units.runner).size * tile; }
export function drawEnemyBody(ctx, id, x, y, r, angle = 0) {
  const unit = units[id] || units.runner;
  ctx.save();
  ctx.translate(x, y);
  if (id === "runner") ctx.rotate(angle);
  ctx.scale(r, r);
  ctx.beginPath();
  unit.points.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#111c2d";
  ctx.lineWidth = .28;
  ctx.stroke();
  ctx.fillStyle = unit.fill;
  ctx.fill();
  ctx.strokeStyle = unit.edge;
  ctx.lineWidth = .085;
  ctx.stroke();
  ctx.restore();
}

const crystal = Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)]);
export function drawFrostbite(ctx, x, y, r, rooted) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.strokeStyle = rooted ? "#ecffff" : "#83dee9";
  ctx.lineWidth = rooted ? .13 : .08;
  ctx.beginPath();
  for (const [dx, dy] of crystal) {
    ctx.moveTo(dx * .85, dy * .85);
    ctx.lineTo(dx * 1.38, dy * 1.38);
    if (rooted) {
      ctx.moveTo(dx * 1.02 - dy * .18, dy * 1.02 + dx * .18);
      ctx.lineTo(dx * 1.22, dy * 1.22);
      ctx.lineTo(dx * 1.02 + dy * .18, dy * 1.02 - dx * .18);
    }
  }
  ctx.stroke();
  ctx.restore();
}
