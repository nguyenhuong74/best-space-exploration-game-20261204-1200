"use strict";
/* Lantern Drift — game state, input, flight, scanning, landing and trade. */
window.LD = window.LD || {};

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const keys = {};
let lastFrame = 0;

function freshShip() {
  return { x: LD.STATION.x + 150, y: LD.STATION.y - 60, vx: 0, vy: 0, angle: -0.6, thrusting: false, boosting: false };
}

function newGame() {
  const game = {
    mode: "title", paused: false, help: false, frozen: false, time: 0, shake: 0,
    ship: freshShip(), cam: { x: 900, y: 900 }, zoom: 0.82,
    fuel: 100, maxFuel: 100, hull: 100, maxHull: 100,
    credits: 60, science: 0, cargo: [], solsLeft: LD.MISSION.sols,
    scanned: {}, landed: {}, derelictRead: false, discoveries: 0,
    log: [], message: "", banner: "", bannerUntil: 0,
    waypoint: null, autopilot: false, scan: null, surface: null,
    upgrades: { tank: 0, scanner: 0, plating: 0 },
    stars: LD.buildStarfield(520, 20261204), rocks: LD.buildAsteroids(777),
    particles: [], endTitle: "", endText: "", score: 0
  };
  LD.game = game;
  logEvent("Survey charter signed at Anchorlight. Six finds, then home.", "mission");
  logEvent("Fuel is the map: every burn is a choice.", "hint");
  return game;
}

function logEvent(text, kind) {
  const game = LD.game;
  game.log.unshift({ text, kind: kind || "info", sol: (LD.MISSION.sols - game.solsLeft).toFixed(1) });
  game.log = game.log.slice(0, 9);
}

function showBanner(text) {
  LD.game.banner = text;
  LD.game.bannerUntil = LD.game.time + 3.2;
}

function startSurvey() {
  const game = LD.game;
  if (game.mode === "title") {
    game.mode = "space";
    showBanner("Chart six discoveries — then dock at Anchorlight");
    LD.audio.ensureAudio();
  }
}

function restartSurvey() {
  const keepFrozen = LD.game && LD.game.frozen;
  newGame();
  LD.game.frozen = keepFrozen;
  LD.game.mode = "space";
  showBanner("New survey launched from Anchorlight");
}

function scanRange() { return 270 + LD.game.upgrades.scanner * 70; }
function cargoValue() { return LD.game.cargo.reduce((sum, item) => sum + item.value, 0); }
function discoveryCount() { return Object.keys(LD.game.landed).length + (LD.game.derelictRead ? 1 : 0); }

function nearestPlanet(maxDist) {
  const game = LD.game;
  let best = null;
  for (const planet of LD.PLANETS) {
    const d = LD.distance(game.ship.x, game.ship.y, planet.x, planet.y) - planet.radius;
    if (d < maxDist && (!best || d < best.dist)) best = { planet, dist: d };
  }
  return best;
}

function stationDistance() {
  const s = LD.game.ship;
  return LD.distance(s.x, s.y, LD.STATION.x, LD.STATION.y) - LD.STATION.radius;
}

function tryStartScan() {
  const game = LD.game;
  if (game.mode !== "space" || game.scan) return;
  const near = nearestPlanet(scanRange());
  const derelictDist = LD.distance(game.ship.x, game.ship.y, LD.DERELICT.x, LD.DERELICT.y);
  if (near && !game.scanned[near.planet.id]) {
    game.scan = { target: near.planet, progress: 0, needed: 2.4 - game.upgrades.scanner * 0.45 };
    game.message = "Scanning " + near.planet.name + " — hold position in range";
    LD.audio.scanPing();
  } else if (derelictDist < scanRange() && !game.derelictRead) {
    game.scan = { target: LD.DERELICT, progress: 0, needed: 2.0, derelict: true };
    game.message = "Reading the Silent Cartographer's beacon";
    LD.audio.scanPing();
  } else if (near) {
    game.message = near.planet.name + " already scanned — press F to land";
  } else {
    game.message = "No unscanned world in range — fly closer, then E";
  }
}

function finishScan(scan) {
  const game = LD.game;
  game.scan = null;
  if (scan.derelict) {
    game.derelictRead = true;
    game.science += 90;
    game.discoveries = discoveryCount();
    logEvent("DISCOVERY: the Silent Cartographer's last chart (+90 science)", "find");
    showBanner("Discovery charted: the Silent Cartographer");
    LD.audio.discoveryChime();
    burst(game.ship.x, game.ship.y, "#ffe9a8", 26);
    return;
  }
  const planet = scan.target;
  game.scanned[planet.id] = true;
  game.science += planet.science;
  logEvent("Scanned " + planet.name + ": " + planet.trait + " (+" + planet.science + " science)", "scan");
  game.message = planet.name + " scanned — press F to land and collect " + planet.sample;
  showBanner(planet.name + " scanned — " + planet.kind);
  LD.audio.discoveryChime();
  burst(planet.x, planet.y, planet.hue[0], 22);
}

function tryLandOrDock() {
  const game = LD.game;
  if (game.mode === "surface") { launchFromSurface(); return; }
  if (game.mode === "docked") { undockFromStation(); return; }
  if (game.mode !== "space") return;
  if (stationDistance() < 130) { dockAtStation(); return; }
  const near = nearestPlanet(120);
  if (!near) { game.message = "Nothing to land on here — approach a scanned planet"; return; }
  if (!game.scanned[near.planet.id]) { game.message = "Scan " + near.planet.name + " first (E), then land (F)"; return; }
  landOnPlanet(near.planet);
}

function landOnPlanet(planet) {
  const game = LD.game;
  game.mode = "surface";
  game.scan = null;
  game.autopilot = false;
  game.surface = {
    planet,
    rover: { x: 210, y: 560, angle: 0 },
    nodes: LD.buildSurfaceNodes(planet)
  };
  if (!game.landed[planet.id]) {
    game.landed[planet.id] = true;
    game.discoveries = discoveryCount();
    logEvent("DISCOVERY on " + planet.name + ": " + planet.find, "find");
    showBanner("Discovery: " + planet.find);
    LD.audio.discoveryChime();
  } else {
    logEvent("Landed again on " + planet.name + " to gather more samples.", "info");
  }
  game.message = "Drive the rover (WASD) over sample nodes — F to launch";
}

function launchFromSurface() {
  const game = LD.game;
  const planet = game.surface.planet;
  game.mode = "space";
  game.surface = null;
  game.ship.x = planet.x + planet.radius + 90;
  game.ship.y = planet.y - 40;
  game.ship.vx = 26; game.ship.vy = -12;
  game.fuel = Math.max(0, game.fuel - 4);
  logEvent("Launched from " + planet.name + " (ascent burn -4 fuel).", "info");
  game.message = discoveryCount() >= LD.MISSION.discoveriesNeeded
    ? "Charter complete — dock at Anchorlight Station to win"
    : "Finds charted: " + discoveryCount() + " / " + LD.MISSION.discoveriesNeeded;
}

function dockAtStation() {
  const game = LD.game;
  game.mode = "docked";
  game.autopilot = false;
  game.ship.vx = 0; game.ship.vy = 0;
  LD.audio.dockClunk();
  if (discoveryCount() >= LD.MISSION.discoveriesNeeded) { winSurvey(); return; }
  logEvent("Docked at Anchorlight. Sell samples, refuel, upgrade.", "info");
  game.message = "Docked — trade with keys 1-7 or click, F to undock";
}

function undockFromStation() {
  const game = LD.game;
  game.mode = "space";
  game.ship.x = LD.STATION.x + 150;
  game.ship.y = LD.STATION.y - 60;
  game.message = "Undocked. The far worlds pay best — if fuel allows.";
}

function sellCargo() {
  const game = LD.game;
  if (!game.cargo.length) { game.message = "Cargo hold is empty — land and collect samples"; return; }
  const value = cargoValue();
  game.credits += value;
  logEvent("Sold " + game.cargo.length + " samples for " + value + " credits.", "trade");
  game.cargo = [];
  game.message = "Samples sold for " + value + " credits";
  LD.audio.tradeCoin();
}

function buyFuel() {
  const game = LD.game;
  const amount = Math.min(25, game.maxFuel - game.fuel, game.credits);
  if (amount <= 0) { game.message = game.fuel >= game.maxFuel ? "Tank already full" : "No credits for fuel — sell samples"; return; }
  game.fuel += amount; game.credits -= amount;
  game.message = "Refuelled +" + Math.round(amount) + " for " + Math.round(amount) + " credits";
  LD.audio.tradeCoin();
}

function buyRepairs() {
  const game = LD.game;
  const amount = Math.min(25, game.maxHull - game.hull, Math.floor(game.credits / 2));
  if (amount <= 0) { game.message = game.hull >= game.maxHull ? "Hull already sound" : "Repairs cost 2 credits per point"; return; }
  game.hull += amount; game.credits -= amount * 2;
  game.message = "Hull repaired +" + Math.round(amount);
  LD.audio.tradeCoin();
}

function upgradeShip(kind) {
  const game = LD.game;
  const prices = { tank: 120, scanner: 100, plating: 110 };
  const names = { tank: "Long-haul tank (+40 fuel)", scanner: "Deep scanner (+range, faster)", plating: "Hull plating (+35 hull)" };
  if (game.upgrades[kind] >= 2) { game.message = names[kind] + " already at maximum"; return; }
  if (game.credits < prices[kind]) { game.message = names[kind] + " costs " + prices[kind] + " credits"; return; }
  game.credits -= prices[kind];
  game.upgrades[kind] += 1;
  if (kind === "tank") { game.maxFuel += 40; game.fuel += 40; }
  if (kind === "plating") { game.maxHull += 35; game.hull += 35; }
  logEvent("Upgrade fitted: " + names[kind] + ".", "trade");
  game.message = "Fitted: " + names[kind];
  LD.audio.tradeCoin();
}

function dockAction(index) {
  if (LD.game.mode !== "docked") return;
  if (index === 1) sellCargo();
  if (index === 2) buyFuel();
  if (index === 3) buyRepairs();
  if (index === 4) upgradeShip("tank");
  if (index === 5) upgradeShip("scanner");
  if (index === 6) upgradeShip("plating");
  if (index === 7) undockFromStation();
}

function burst(x, y, color, count) {
  const game = LD.game;
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 24 + Math.random() * 90;
    game.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.9, color, r: 2 + Math.random() * 2.5 });
  }
}

function endSurvey(won, title, text) {
  const game = LD.game;
  game.mode = won ? "won" : "lost";
  game.endTitle = title;
  game.endText = text;
  game.score = Math.round(game.science * 2 + discoveryCount() * 150 + game.credits + game.fuel * 2 + game.hull);
  logEvent(title + " — final score " + game.score + ".", won ? "find" : "danger");
  if (won) LD.audio.discoveryChime(); else LD.audio.alarmBuzz();
}

function winSurvey() {
  endSurvey(true, "Charter complete — the Veyra Survey returns",
    "Six finds charted and the Lantern is home. Anchorlight names a reading room after your crew.");
}

function checkMissionEnd() {
  const game = LD.game;
  if (game.mode === "won" || game.mode === "lost") return;
  if (game.hull <= 0) endSurvey(false, "Hull breached — the Lantern goes dark", "The sector keeps its secrets this time. Press R to fly a new survey.");
  else if (game.solsLeft <= 0) endSurvey(false, "Charter expired", "Fourteen sols gone. The finds you charted still count in the log. Press R to retry.");
}

function thrustVector() {
  let x = 0; let y = 0;
  if (keys.a || keys.arrowleft) x -= 1;
  if (keys.d || keys.arrowright) x += 1;
  if (keys.w || keys.arrowup) y -= 1;
  if (keys.s || keys.arrowdown) y += 1;
  const len = Math.hypot(x, y);
  return len ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

function updateAutopilot(dt) {
  const game = LD.game;
  if (!game.autopilot || !game.waypoint) return { x: 0, y: 0 };
  const dx = game.waypoint.x - game.ship.x;
  const dy = game.waypoint.y - game.ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 70) { game.autopilot = false; game.message = "Waypoint reached — autopilot off"; return { x: 0, y: 0 }; }
  const desired = Math.min(150, dist * 0.55);
  const dvx = (dx / dist) * desired - game.ship.vx;
  const dvy = (dy / dist) * desired - game.ship.vy;
  const len = Math.hypot(dvx, dvy);
  if (len < 12) return { x: 0, y: 0 };
  return { x: dvx / len, y: dvy / len, gentle: true };
}

function applyGravityAndHazards(dt) {
  const game = LD.game;
  const ship = game.ship;
  for (const planet of LD.PLANETS) {
    const dx = planet.x - ship.x; const dy = planet.y - ship.y;
    const d = Math.max(planet.radius + 26, Math.hypot(dx, dy));
    if (d < planet.radius + 300) {
      const pull = planet.gravity * 900 / (d * d) * 60;
      ship.vx += (dx / d) * pull * dt;
      ship.vy += (dy / d) * pull * dt;
    }
    if (Math.hypot(dx, dy) < planet.radius + 16) {
      ship.hullHit = true;
      game.hull -= 9 * dt;
      ship.vx -= (dx / d) * 130 * dt;
      ship.vy -= (dy / d) * 130 * dt;
      game.message = "Hull scraping " + planet.name + "'s upper air — thrust away";
    }
  }
  for (const hazard of LD.HAZARDS) {
    const d = LD.distance(ship.x, ship.y, hazard.x, hazard.y);
    if (d < hazard.radius) {
      if (hazard.kind === "ion storm") {
        game.fuel = Math.max(0, game.fuel - 3.4 * dt);
        game.hull -= 1.6 * dt;
        ship.vx += Math.sin(game.time * 7 + hazard.x) * 26 * dt;
        ship.vy += Math.cos(game.time * 6 + hazard.y) * 26 * dt;
        game.message = "Ion storm — fuel bleeding, hull shaking";
        game.shake = Math.max(game.shake, 2.2);
      } else {
        game.hull -= 3.2 * dt;
        game.message = "Asteroid belt — rocks are chewing the hull";
        game.shake = Math.max(game.shake, 1.6);
      }
    }
  }
}

function updateSpace(dt) {
  const game = LD.game;
  const ship = game.ship;
  let thrust = thrustVector();
  if (!thrust.x && !thrust.y) thrust = updateAutopilot(dt);
  ship.boosting = Boolean(keys.shift) && (thrust.x || thrust.y);
  ship.thrusting = Boolean((thrust.x || thrust.y) && game.fuel > 0);
  if (ship.thrusting) {
    const power = ship.boosting ? 235 : 138;
    ship.vx += thrust.x * power * dt;
    ship.vy += thrust.y * power * dt;
    ship.angle = Math.atan2(thrust.y, thrust.x);
    game.fuel = Math.max(0, game.fuel - (ship.boosting ? 5.2 : 2.1) * (thrust.gentle ? 0.55 : 1) * dt);
    if (Math.random() < 0.75) {
      game.particles.push({
        x: ship.x - thrust.x * 20, y: ship.y - thrust.y * 20,
        vx: -thrust.x * 95 + ship.vx * 0.25, vy: -thrust.y * 95 + ship.vy * 0.25,
        life: 0.45, color: ship.boosting ? "#ffd27a" : "#8fd8ff", r: ship.boosting ? 3.4 : 2.4
      });
    }
  } else if (game.fuel <= 0) {
    game.fuel = Math.min(6, game.fuel + 0.35 * dt);
    game.message = "Tanks dry — solar trickle charging. Drift home or restart (R)";
  }
  if (keys[" "] && game.fuel > 0) {
    const damp = Math.max(0, 1 - 2.4 * dt);
    ship.vx *= damp; ship.vy *= damp;
    game.fuel = Math.max(0, game.fuel - 1.1 * dt);
  }
  applyGravityAndHazards(dt);
  ship.x = LD.clamp(ship.x + ship.vx * dt, 30, LD.SECTOR.width - 30);
  ship.y = LD.clamp(ship.y + ship.vy * dt, 30, LD.SECTOR.height - 30);
  if (Math.hypot(ship.vx, ship.vy) > 24 && !ship.thrusting) {
    ship.angle = Math.atan2(ship.vy, ship.vx);
  }
  if (game.scan) {
    const target = game.scan.target;
    const d = LD.distance(ship.x, ship.y, target.x, target.y) - (target.radius || 0);
    if (d < scanRange()) {
      game.scan.progress += dt;
      if (Math.random() < 0.3) LD.audio.scanPing();
      if (game.scan.progress >= game.scan.needed) finishScan(game.scan);
    } else {
      game.scan.progress = Math.max(0, game.scan.progress - dt * 1.6);
      game.message = "Scan fading — return within range of " + target.name;
    }
  }
}

function updateSurface(dt) {
  const game = LD.game;
  const surface = game.surface;
  const move = thrustVector();
  if (move.x || move.y) {
    surface.rover.x = LD.clamp(surface.rover.x + move.x * 185 * dt, 70, 900);
    surface.rover.y = LD.clamp(surface.rover.y + move.y * 185 * dt, 360, 640);
    surface.rover.angle = Math.atan2(move.y, move.x);
  }
  for (const node of surface.nodes) {
    if (!node.taken && LD.distance(surface.rover.x, surface.rover.y, node.x, node.y) < 42) {
      if (game.cargo.length >= 8) { game.message = "Cargo hold full (8) — sell at Anchorlight"; continue; }
      node.taken = true;
      game.cargo.push({ label: node.label + " (" + surface.planet.name + ")", value: node.value });
      logEvent("Collected " + node.label + " on " + surface.planet.name + " (worth " + node.value + " credits).", "find");
      game.message = "Sample aboard: " + node.label + " — cargo " + game.cargo.length + "/8";
      LD.audio.sampleBlip();
    }
  }
}

function updateGame(dt) {
  const game = LD.game;
  if (game.frozen || game.paused || game.help) return;
  game.time += dt;
  game.shake = Math.max(0, game.shake - dt * 6);
  for (const p of game.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  game.particles = game.particles.filter((p) => p.life > 0);
  if (game.mode === "space" || game.mode === "surface") {
    game.solsLeft -= dt / 75;
    if (game.mode === "space") updateSpace(dt); else updateSurface(dt);
    checkMissionEnd();
  }
  const focus = game.mode === "surface" ? game.surface.planet : game.ship;
  game.cam.x += (focus.x - game.cam.x) * Math.min(1, dt * 3.2);
  game.cam.y += (focus.y - game.cam.y) * Math.min(1, dt * 3.2);
}

function frame(now) {
  const dt = Math.min(0.05, lastFrame ? (now - lastFrame) / 1000 : 0.016);
  lastFrame = now;
  updateGame(dt);
  LD.drawGame(ctx, LD.game);
  requestAnimationFrame(frame);
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height)
  };
}

function screenToWorld(point) {
  const game = LD.game;
  return {
    x: game.cam.x + (point.x - 474) / game.zoom,
    y: game.cam.y + (point.y - 392) / game.zoom
  };
}

canvas.addEventListener("pointerdown", (event) => {
  LD.audio.ensureAudio();
  const point = canvasPoint(event);
  const game = LD.game;
  for (const zone of LD.clickZones || []) {
    if (point.x >= zone.x && point.x <= zone.x + zone.w && point.y >= zone.y && point.y <= zone.y + zone.h) {
      LD.handleAction(zone.action);
      return;
    }
  }
  if (game.mode === "title") { startSurvey(); return; }
  if (game.mode === "space" && point.x < 948 && point.y > 62) {
    game.waypoint = screenToWorld(point);
    game.autopilot = true;
    game.message = "Course plotted — autopilot burning gently (C cancels)";
  }
});

canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  LD.game.zoom = LD.clamp(LD.game.zoom * (event.deltaY < 0 ? 1.1 : 0.9), 0.42, 1.5);
}, { passive: false });

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  keys[key] = true;
  if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) event.preventDefault();
  const game = LD.game;
  if (key === "enter" && game.mode === "title") startSurvey();
  else if (key === "r" && game.mode !== "title") restartSurvey();
  else if (key === "p") game.paused = !game.paused;
  else if (key === "h") game.help = !game.help;
  else if (key === "m") { LD.audio.muted = !LD.audio.muted; game.message = LD.audio.muted ? "Sound muted" : "Sound on"; }
  else if (key === "e") tryStartScan();
  else if (key === "f") tryLandOrDock();
  else if (key === "c" && game.mode === "space") {
    game.autopilot = !game.autopilot && Boolean(game.waypoint);
    game.message = game.autopilot ? "Autopilot engaged" : "Autopilot off — manual drift";
  } else if (key === "+" || key === "=") game.zoom = LD.clamp(game.zoom * 1.12, 0.42, 1.5);
  else if (key === "-") game.zoom = LD.clamp(game.zoom * 0.89, 0.42, 1.5);
  else if (/^[1-7]$/.test(key)) dockAction(Number(key));
});
window.addEventListener("keyup", (event) => { keys[event.key.toLowerCase()] = false; });

LD.handleAction = function handleAction(action) {
  if (action === "start") startSurvey();
  else if (action === "restart") restartSurvey();
  else if (action === "help") LD.game.help = !LD.game.help;
  else if (action.startsWith("dock")) dockAction(Number(action.slice(4)));
};

LD.helpers = { nearestPlanet, stationDistance, scanRange, cargoValue, discoveryCount };

/* Seeded still-life states for screenshots: real renders of the same code. */
function seedDemoState(name) {
  const game = newGame();
  game.frozen = true;
  game.time = 12.3;
  game.mode = "space";
  game.fuel = 68; game.hull = 84; game.credits = 145; game.science = 235;
  game.solsLeft = 9.4;
  game.scanned = { ossia: true, brindle: true, calyx: true, vesper: true };
  game.landed = { ossia: true, brindle: true, calyx: true };
  game.discoveries = 3;
  game.cargo = [
    { label: "reef glass (Ossia)", value: 55 },
    { label: "glow pollen (Calyx)", value: 80 },
    { label: "amber silt (Brindle)", value: 60 }
  ];
  game.log = [
    { text: "DISCOVERY on Calyx: Lantern grove — blossoms open toward the ship", kind: "find", sol: "4.1" },
    { text: "Collected glow pollen on Calyx (worth 80 credits).", kind: "find", sol: "4.1" },
    { text: "Scanned Vesper: One face in dusk, orchards along the terminator", kind: "scan", sol: "4.4" },
    { text: "Ion storm skirted — fuel bleeding, hull shaking", kind: "danger", sol: "4.5" },
    { text: "Survey charter signed at Anchorlight. Six finds, then home.", kind: "mission", sol: "0.0" }
  ];
  const vesper = LD.PLANETS.find((p) => p.id === "vesper");
  if (name === "map") {
    game.ship = { x: 1240, y: 700, vx: 62, vy: -28, angle: -0.42, thrusting: true, boosting: false };
    game.cam = { x: 1250, y: 950 };
    game.zoom = 0.44;
    game.waypoint = { x: vesper.x, y: vesper.y };
    game.autopilot = true;
    game.message = "Course plotted for Vesper — autopilot burning gently";
  } else if (name === "scan") {
    game.scanned = { ossia: true, brindle: true, calyx: true };
    game.log[2] = { text: "Course set for Vesper — dusk world, orchards rumoured", kind: "scan", sol: "4.4" };
    game.ship = { x: vesper.x - 235, y: vesper.y + 120, vx: 18, vy: -8, angle: -0.45, thrusting: false, boosting: false };
    game.cam = { x: vesper.x - 90, y: vesper.y + 85 };
    game.zoom = 0.95;
    game.scan = { target: vesper, progress: 1.63, needed: 2.4 };
    game.message = "Scanning Vesper — hold position in range";
  } else if (name === "surface") {
    landOnPlanet(vesper);
    game.frozen = true;
    game.surface.rover = { x: 425, y: 545, angle: -0.3 };
    game.surface.nodes = [
      { label: "dusk plum seeds", x: 595, y: 500, taken: false, value: 43 },
      { label: "survey marker", x: 760, y: 585, taken: false, value: 43 },
      { label: "rare outcrop", x: 330, y: 455, taken: true, value: 95 }
    ];
    game.cargo.push({ label: "rare outcrop (Vesper)", value: 95 });
    game.message = "Drive the rover (WASD) over sample nodes — F to launch";
    game.banner = "Discovery: Dusk orchard — fruit that ripens in shadow";
    game.bannerUntil = 99;
  } else if (name === "station") {
    game.ship = { x: LD.STATION.x + 90, y: LD.STATION.y - 40, vx: 0, vy: 0, angle: 0.4, thrusting: false, boosting: false };
    game.cam = { x: LD.STATION.x + 430, y: LD.STATION.y - 210 };
    game.zoom = 0.78;
    game.mode = "docked";
    game.fuel = 34; game.hull = 71;
    game.message = "Docked — trade with keys 1-7 or click, F to undock";
  }
}

const shotMatch = /shot=(map|scan|surface|station)/.exec(window.location.hash || "");
if (shotMatch) seedDemoState(shotMatch[1]); else newGame();
requestAnimationFrame(frame);
