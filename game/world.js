"use strict";
/* Lantern Drift — world data: the Veyra sector, its planets, hazards and finds. */
window.LD = window.LD || {};

LD.SECTOR = { width: 2600, height: 1750, name: "VEYRA SECTOR" };
LD.MISSION = { discoveriesNeeded: 6, sols: 14 };

/* Hand-placed survey targets. Farther worlds pay more science and samples,
   but every burn to reach them is fuel you cannot spend twice. */
LD.PLANETS = [
  { id: "ossia", name: "Ossia", kind: "shallow sea world", x: 620, y: 1180, radius: 54,
    hue: ["#7fe3d0", "#1d7f8c", "#0b3d5c"], ring: false, gravity: 26, science: 40,
    trait: "Warm shallows, glass eels under the tide",
    find: "Singing reef — tide pools hum at dawn", sample: "reef glass", sampleValue: 55 },
  { id: "brindle", name: "Brindle", kind: "amber dune world", x: 980, y: 760, radius: 46,
    hue: ["#ffd28a", "#c47b35", "#6e3c17"], ring: false, gravity: 20, science: 45,
    trait: "Dune seas, buried riverbeds, thin air",
    find: "Fossil river — stone fish in dry channels", sample: "amber silt", sampleValue: 60 },
  { id: "calyx", name: "Calyx", kind: "violet bloom world", x: 520, y: 520, radius: 50,
    hue: ["#e6a8ff", "#8b4fc4", "#3d1e6e"], ring: true, gravity: 22, science: 55,
    trait: "Spore forests that glow after rain",
    find: "Lantern grove — blossoms open toward the ship", sample: "glow pollen", sampleValue: 80 },
  { id: "tarn", name: "Tarn", kind: "iron frost world", x: 1330, y: 1240, radius: 58,
    hue: ["#d7e6f5", "#7d94ad", "#33475e"], ring: false, gravity: 30, science: 60,
    trait: "Iron snowfields over a buried ocean",
    find: "Black geyser — warm water, iron rain", sample: "frost iron", sampleValue: 85 },
  { id: "vesper", name: "Vesper", kind: "twilight orchard world", x: 1520, y: 560, radius: 52,
    hue: ["#ffb3c8", "#b84a78", "#571f3d"], ring: true, gravity: 24, science: 70,
    trait: "One face in dusk, orchards along the terminator",
    find: "Dusk orchard — fruit that ripens in shadow", sample: "dusk plum seeds", sampleValue: 95 },
  { id: "hollow", name: "Hollowmere", kind: "cavern world", x: 1900, y: 1020, radius: 48,
    hue: ["#a8f0b0", "#3f9e63", "#17452c"], ring: false, gravity: 21, science: 80,
    trait: "Sinkhole seas draining into lit caverns",
    find: "Echo cavern — the walls repeat your sonar", sample: "echo crystal", sampleValue: 110 },
  { id: "sable", name: "Sable", kind: "ash volcano world", x: 2050, y: 420, radius: 56,
    hue: ["#ffb27a", "#a83e2a", "#3d140d"], ring: false, gravity: 34, science: 95,
    trait: "Ash plains, slow lava rivers, rich vents",
    find: "Ember vent — metals bloom in the ash", sample: "ember ore", sampleValue: 135 },
  { id: "quiet", name: "Quietus", kind: "far ice world", x: 2320, y: 1400, radius: 62,
    hue: ["#cfeaff", "#6fb7e8", "#1d4e7a"], ring: true, gravity: 28, science: 120,
    trait: "Blue ice, auroras, almost no weather",
    find: "Aurora bell — ice that rings when struck", sample: "bell ice", sampleValue: 160 },
  { id: "moth", name: "Mothwing", kind: "small comet-heart", x: 1080, y: 250, radius: 34,
    hue: ["#fff3c4", "#d9a84e", "#7a5216"], ring: false, gravity: 10, science: 65,
    trait: "A captured comet, still shedding bright dust",
    find: "Dust tail harvest — ancient bright grains", sample: "comet dust", sampleValue: 100 }
];

LD.STATION = { id: "anchor", name: "Anchorlight Station", x: 330, y: 1420, radius: 44 };

/* Hazards: ion storms drain fuel and shake the hull, asteroid belts bite. */
LD.HAZARDS = [
  { id: "storm1", kind: "ion storm", x: 1180, y: 980, radius: 190 },
  { id: "storm2", kind: "ion storm", x: 2140, y: 820, radius: 210 },
  { id: "belt1", kind: "asteroid belt", x: 820, y: 330, radius: 230 },
  { id: "belt2", kind: "asteroid belt", x: 1720, y: 1420, radius: 240 }
];

LD.DERELICT = { id: "derelict", name: "the Silent Cartographer", x: 1760, y: 250, radius: 30 };

/* Small deterministic random source so every survey starts from the same sky. */
LD.makeRng = function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

LD.buildStarfield = function buildStarfield(count, seed) {
  const rng = LD.makeRng(seed);
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: rng() * LD.SECTOR.width,
      y: rng() * LD.SECTOR.height,
      r: 0.7 + rng() * 1.9,
      tw: rng() * Math.PI * 2,
      warm: rng() > 0.78
    });
  }
  return stars;
};

LD.buildAsteroids = function buildAsteroids(seed) {
  const rng = LD.makeRng(seed);
  const rocks = [];
  for (const belt of LD.HAZARDS.filter((h) => h.kind === "asteroid belt")) {
    for (let i = 0; i < 46; i += 1) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * belt.radius;
      rocks.push({
        x: belt.x + Math.cos(a) * d,
        y: belt.y + Math.sin(a) * d * 0.72,
        r: 5 + rng() * 15,
        spin: rng() * Math.PI * 2,
        drift: 2 + rng() * 7,
        seed: rng() * 100
      });
    }
  }
  return rocks;
};

/* Surface sample nodes for a landing: three finds scattered from the lander. */
LD.buildSurfaceNodes = function buildSurfaceNodes(planet) {
  const rng = LD.makeRng(planet.x * 7 + planet.y * 13);
  const labels = [planet.sample, "survey marker", "rare outcrop"];
  return labels.map((label, i) => ({
    label,
    x: 300 + rng() * 680,
    y: 400 + rng() * 170,
    taken: false,
    value: i === 2 ? planet.sampleValue : Math.round(planet.sampleValue * 0.45)
  }));
};

LD.distance = function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.hypot(dx, dy);
};

LD.clamp = function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
};
