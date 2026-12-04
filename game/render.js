"use strict";
/* Lantern Drift — all drawing: sector map, planets, ship, surface, HUD, log. */
window.LD = window.LD || {};
LD.clickZones = [];

const VIEW = { w: 1280, h: 720, playW: 948, hudH: 62, cx: 474, cy: 392 };
const INK = "#eaf2ff";
const DIM = "#9fb4d8";
const GOLD = "#ffd27a";
const TEAL = "#7fe3d0";

function worldToScreen(game, x, y) {
  return { x: VIEW.cx + (x - game.cam.x) * game.zoom, y: VIEW.cy + (y - game.cam.y) * game.zoom };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill) {
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill || "rgba(10,16,34,0.88)";
  ctx.fill();
  ctx.strokeStyle = "rgba(140,180,255,0.35)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function label(ctx, text, x, y, size, color, align, weight) {
  ctx.font = (weight || "600") + " " + size + "px Verdana, Geneva, sans-serif";
  ctx.fillStyle = color || INK;
  ctx.textAlign = align || "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(" ");
  let line = "";
  let lines = 0;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      line = word;
      if (lines >= maxLines) return lines;
    } else line = trial;
  }
  if (line && lines < maxLines) { ctx.fillText(line, x, y + lines * lineHeight); lines += 1; }
  return lines;
}

function drawBackdrop(ctx, game) {
  const grad = ctx.createLinearGradient(0, 0, VIEW.w, VIEW.h);
  grad.addColorStop(0, "#070b1e");
  grad.addColorStop(0.55, "#0a1030");
  grad.addColorStop(1, "#04141c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const nebulas = [
    { x: 260, y: 180, r: 330, c: "rgba(96,64,180,0.20)" },
    { x: 760, y: 560, r: 380, c: "rgba(16,120,130,0.18)" },
    { x: 620, y: 120, r: 240, c: "rgba(190,80,120,0.12)" }
  ];
  for (const n of nebulas) {
    const px = n.x - (game.cam.x - 1200) * 0.03;
    const py = n.y - (game.cam.y - 850) * 0.03;
    const g = ctx.createRadialGradient(px, py, 0, px, py, n.r);
    g.addColorStop(0, n.c);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(px - n.r, py - n.r, n.r * 2, n.r * 2);
  }
}

function drawStars(ctx, game) {
  for (const star of game.stars) {
    const p = worldToScreen(game, star.x, star.y);
    if (p.x < -4 || p.x > VIEW.playW + 4 || p.y < VIEW.hudH - 4 || p.y > VIEW.h + 4) continue;
    const twinkle = 0.55 + 0.45 * Math.sin(game.time * 2 + star.tw);
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = star.warm ? "#ffe9b8" : "#dcecff";
    ctx.beginPath();
    ctx.arc(p.x, p.y, star.r * Math.max(0.55, game.zoom), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSectorFrame(ctx, game) {
  const a = worldToScreen(game, 0, 0);
  const b = worldToScreen(game, LD.SECTOR.width, LD.SECTOR.height);
  ctx.strokeStyle = "rgba(127,227,208,0.28)";
  ctx.lineWidth = 1.6;
  ctx.setLineDash([8, 7]);
  ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  ctx.setLineDash([]);
  label(ctx, LD.SECTOR.name, a.x + 12, a.y + 18, 15, "rgba(127,227,208,0.8)", "left", "700");
}

function drawHazard(ctx, game, hazard) {
  const p = worldToScreen(game, hazard.x, hazard.y);
  const r = hazard.radius * game.zoom;
  if (p.x + r < 0 || p.x - r > VIEW.playW || p.y + r < VIEW.hudH || p.y - r > VIEW.h) return;
  const storm = hazard.kind === "ion storm";
  const g = ctx.createRadialGradient(p.x, p.y, r * 0.1, p.x, p.y, r);
  g.addColorStop(0, storm ? "rgba(150,90,255,0.30)" : "rgba(200,160,110,0.13)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  if (storm) {
    ctx.strokeStyle = "rgba(190,150,255,0.55)";
    for (let i = 0; i < 3; i += 1) {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * (0.35 + i * 0.22), game.time * (0.5 + i * 0.2) + i * 2, game.time * (0.5 + i * 0.2) + i * 2 + 3.6);
      ctx.stroke();
    }
  }
  label(ctx, hazard.kind.toUpperCase(), p.x, p.y + r * 0.72, 13, storm ? "#cdb2ff" : "#e0c39a", "center", "700");
}

function drawAsteroids(ctx, game) {
  for (const rock of game.rocks) {
    const wobble = Math.sin(game.time * 0.4 + rock.seed) * rock.drift;
    const p = worldToScreen(game, rock.x + wobble, rock.y + wobble * 0.4);
    const r = rock.r * game.zoom;
    if (p.x < -30 || p.x > VIEW.playW + 30 || p.y < VIEW.hudH - 30 || p.y > VIEW.h + 30) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(rock.spin + game.time * 0.05);
    ctx.fillStyle = "#8a7a68";
    ctx.strokeStyle = "#57493a";
    ctx.beginPath();
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      const rr = r * (0.72 + 0.28 * Math.sin(rock.seed + i * 2.4));
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

function planetSeed(planet) {
  let sum = 0;
  for (const ch of planet.id) sum += ch.charCodeAt(0) * 17;
  return sum;
}

function drawPlanet(ctx, game, planet) {
  const p = worldToScreen(game, planet.x, planet.y);
  const r = planet.radius * game.zoom;
  if (p.x + r * 2 < 0 || p.x - r * 2 > VIEW.playW || p.y + r * 2 < VIEW.hudH || p.y - r * 2 > VIEW.h) return;
  const glow = ctx.createRadialGradient(p.x, p.y, r * 0.7, p.x, p.y, r * 1.9);
  glow.addColorStop(0, planet.hue[0] + "55");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2); ctx.fill();
  if (planet.ring) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-0.32);
    ctx.strokeStyle = "rgba(255,230,190,0.65)";
    ctx.lineWidth = Math.max(2, r * 0.13);
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.65, r * 0.42, 0, Math.PI * 0.95, Math.PI * 1.95); ctx.stroke();
    ctx.restore();
  }
  const body = ctx.createRadialGradient(p.x - r * 0.38, p.y - r * 0.42, r * 0.15, p.x, p.y, r * 1.05);
  body.addColorStop(0, planet.hue[0]);
  body.addColorStop(0.55, planet.hue[1]);
  body.addColorStop(1, planet.hue[2]);
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.clip();
  const rng = LD.makeRng(planetSeed(planet));
  ctx.fillStyle = "rgba(255,255,255,0.20)";
  for (let i = 0; i < 5; i += 1) {
    const bx = p.x + (rng() - 0.5) * r * 1.5;
    const by = p.y + (rng() - 0.5) * r * 1.5;
    ctx.beginPath(); ctx.ellipse(bx, by, r * (0.22 + rng() * 0.3), r * 0.1, rng() * 0.8 - 0.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "rgba(0,0,0,0.20)";
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(p.x + (rng() - 0.5) * r * 1.4, p.y + (rng() - 0.5) * r * 1.4, r * (0.08 + rng() * 0.13), 0, Math.PI * 2);
    ctx.fill();
  }
  const shade = ctx.createLinearGradient(p.x - r, p.y, p.x + r, p.y);
  shade.addColorStop(0.55, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,10,0.45)");
  ctx.fillStyle = shade;
  ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  ctx.restore();
  if (planet.ring) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-0.32);
    ctx.strokeStyle = "rgba(255,236,200,0.85)";
    ctx.lineWidth = Math.max(2, r * 0.13);
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.65, r * 0.42, 0, Math.PI * -0.05, Math.PI * 0.95); ctx.stroke();
    ctx.restore();
  }
  const scanned = game.scanned[planet.id];
  const landed = game.landed[planet.id];
  label(ctx, planet.name, p.x, p.y + r + 17, 17, INK, "center", "700");
  label(ctx, landed ? "✓ charted" : scanned ? "scanned · F to land" : planet.kind,
    p.x, p.y + r + 36, 12.5, landed ? TEAL : scanned ? GOLD : DIM, "center", "600");
}

function drawStation(ctx, game) {
  const st = LD.STATION;
  const p = worldToScreen(game, st.x, st.y);
  const r = st.radius * game.zoom;
  const glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, r * 2.4);
  glow.addColorStop(0, "rgba(255,210,122,0.4)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.strokeStyle = "#d9e6ff";
  ctx.lineWidth = Math.max(2.5, r * 0.09);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2); ctx.stroke();
  ctx.rotate(game.time * 0.12);
  for (let i = 0; i < 4; i += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "#3d5a8a";
    ctx.fillRect(r * 0.78, -r * 0.16, r * 0.85, r * 0.32);
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(r * 1.62, 0, Math.max(2.5, r * 0.09), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "#fff3d6";
  ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(4, r * 0.2), 0, Math.PI * 2); ctx.fill();
  label(ctx, "Anchorlight Station", p.x, p.y + r + 24, 16, GOLD, "center", "700");
  label(ctx, "dock · trade · refuel", p.x, p.y + r + 43, 12.5, DIM, "center", "600");
}

function drawDerelict(ctx, game) {
  const d = LD.DERELICT;
  const p = worldToScreen(game, d.x, d.y);
  if (p.x < -60 || p.x > VIEW.playW + 60 || p.y < VIEW.hudH - 60 || p.y > VIEW.h + 60) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(0.7 + Math.sin(game.time * 0.3) * 0.05);
  ctx.fillStyle = "#6d7d94";
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.lineTo(-6, -11); ctx.lineTo(-26, -22); ctx.lineTo(-18, 0);
  ctx.lineTo(-26, 22); ctx.lineTo(-6, 11); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#39465c";
  ctx.fillRect(-4, -6, 20, 12);
  ctx.restore();
  if (!game.derelictRead && Math.sin(game.time * 3) > 0) {
    ctx.fillStyle = "#ff8f8f";
    ctx.beginPath(); ctx.arc(p.x + 18, p.y - 14, 4, 0, Math.PI * 2); ctx.fill();
  }
  label(ctx, game.derelictRead ? "Silent Cartographer ✓" : "derelict signal", p.x, p.y + 42, 13, DIM, "center", "600");
}

function drawShipShape(ctx, x, y, angle, scale, thrusting, boosting) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  if (thrusting) {
    const flame = boosting ? 46 : 32;
    const fg = ctx.createLinearGradient(-18, 0, -18 - flame, 0);
    fg.addColorStop(0, "rgba(255,240,190,0.95)");
    fg.addColorStop(0.4, boosting ? "rgba(255,160,60,0.85)" : "rgba(110,200,255,0.85)");
    fg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-17, -7); ctx.lineTo(-18 - flame, 0); ctx.lineTo(-17, 7); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = "#c8553d";
  ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(-24, -24); ctx.lineTo(-26, -5); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-8, 6); ctx.lineTo(-24, 24); ctx.lineTo(-26, 5); ctx.closePath(); ctx.fill();
  const hull = ctx.createLinearGradient(0, -14, 0, 14);
  hull.addColorStop(0, "#f4ead8");
  hull.addColorStop(0.55, "#d8c9a8");
  hull.addColorStop(1, "#9a8a68");
  ctx.fillStyle = hull;
  ctx.strokeStyle = "#5c4f38";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(34, 0); ctx.quadraticCurveTo(16, -13, -6, -12);
  ctx.lineTo(-20, -7); ctx.lineTo(-20, 7); ctx.lineTo(-6, 12);
  ctx.quadraticCurveTo(16, 13, 34, 0);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#2a6f8e";
  ctx.beginPath(); ctx.ellipse(12, 0, 10, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath(); ctx.ellipse(15, -2.4, 4.5, 2.2, -0.3, 0, Math.PI * 2); ctx.fill();
  const lamp = ctx.createRadialGradient(36, 0, 1, 36, 0, 20);
  lamp.addColorStop(0, "rgba(255,226,150,0.95)");
  lamp.addColorStop(1, "rgba(255,226,150,0)");
  ctx.fillStyle = lamp;
  ctx.beginPath(); ctx.arc(36, 0, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(35, 0, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawRouteAndScan(ctx, game) {
  const shipP = worldToScreen(game, game.ship.x, game.ship.y);
  if (game.waypoint && game.mode === "space") {
    const wp = worldToScreen(game, game.waypoint.x, game.waypoint.y);
    ctx.strokeStyle = "rgba(255,210,122,0.75)";
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath(); ctx.moveTo(shipP.x, shipP.y); ctx.lineTo(wp.x, wp.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = GOLD;
    ctx.beginPath(); ctx.arc(wp.x, wp.y, 11 + Math.sin(game.time * 4) * 2, 0, Math.PI * 2); ctx.stroke();
    label(ctx, "course", wp.x, wp.y - 22, 12, GOLD, "center", "700");
  }
  if (game.scan) {
    const target = game.scan.target;
    const tp = worldToScreen(game, target.x, target.y);
    const frac = LD.clamp(game.scan.progress / game.scan.needed, 0, 1);
    ctx.strokeStyle = "rgba(127,227,208,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(shipP.x, shipP.y, LD.helpers.scanRange() * game.zoom, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(shipP.x, shipP.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
    const ringR = (target.radius || 30) * game.zoom + 22;
    ctx.lineWidth = 7;
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.beginPath(); ctx.arc(tp.x, tp.y, ringR, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = TEAL;
    ctx.beginPath(); ctx.arc(tp.x, tp.y, ringR, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke();
    panel(ctx, 26, 84, 330, 92, "rgba(8,20,26,0.9)");
    label(ctx, "SCANNING " + target.name.toUpperCase() + "  " + Math.round(frac * 100) + "%", 44, 108, 17, TEAL, "left", "700");
    ctx.font = "600 14px Verdana, Geneva, sans-serif";
    ctx.fillStyle = INK; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    wrapText(ctx, target.trait || "A dead survey ship, beacon still warm.", 44, 134, 296, 19, 2);
  }
}

function drawParticles(ctx, game) {
  for (const p of game.particles) {
    const s = worldToScreen(game, p.x, p.y);
    ctx.globalAlpha = LD.clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSpaceScene(ctx, game) {
  ctx.save();
  ctx.beginPath(); ctx.rect(0, VIEW.hudH, VIEW.playW, VIEW.h - VIEW.hudH); ctx.clip();
  if (game.shake > 0) ctx.translate((Math.random() - 0.5) * game.shake * 2, (Math.random() - 0.5) * game.shake * 2);
  drawStars(ctx, game);
  drawSectorFrame(ctx, game);
  for (const hazard of LD.HAZARDS) drawHazard(ctx, game, hazard);
  drawAsteroids(ctx, game);
  drawDerelict(ctx, game);
  drawStation(ctx, game);
  for (const planet of LD.PLANETS) drawPlanet(ctx, game, planet);
  drawRouteAndScan(ctx, game);
  drawParticles(ctx, game);
  const shipP = worldToScreen(game, game.ship.x, game.ship.y);
  drawShipShape(ctx, shipP.x, shipP.y, game.ship.angle, Math.max(0.72, game.zoom), game.ship.thrusting, game.ship.boosting);
  label(ctx, "Lantern", shipP.x, shipP.y - 34, 13, "#ffe9b8", "center", "700");
  ctx.restore();
}

function drawSurfaceScene(ctx, game) {
  const planet = game.surface.planet;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, VIEW.hudH, VIEW.playW, VIEW.h - VIEW.hudH); ctx.clip();
  const sky = ctx.createLinearGradient(0, VIEW.hudH, 0, 470);
  sky.addColorStop(0, planet.hue[2]);
  sky.addColorStop(0.7, planet.hue[1]);
  sky.addColorStop(1, planet.hue[0]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, VIEW.hudH, VIEW.playW, 430);
  for (let i = 0; i < 70; i += 1) {
    const rng = LD.makeRng(i * 31 + planetSeed(planet));
    ctx.globalAlpha = 0.35 + rng() * 0.6;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(rng() * VIEW.playW, VIEW.hudH + rng() * 210, 1 + rng() * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const moon = ctx.createRadialGradient(790, 150, 8, 790, 150, 62);
  moon.addColorStop(0, "#fff6dd"); moon.addColorStop(1, "rgba(255,246,221,0)");
  ctx.fillStyle = moon;
  ctx.beginPath(); ctx.arc(790, 150, 62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f7ead0";
  ctx.beginPath(); ctx.arc(790, 150, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.14)";
  ctx.beginPath(); ctx.arc(778, 140, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(802, 162, 6, 0, Math.PI * 2); ctx.fill();
  label(ctx, planet.name.toUpperCase() + " — " + planet.kind, 30, 164, 24, "#ffffff", "left", "700");
  label(ctx, planet.find, 30, 192, 15, "#ffe9b8", "left", "600");
  const layers = [
    { base: 430, amp: 74, color: "rgba(20,16,40,0.55)", seed: 3 },
    { base: 478, amp: 56, color: "rgba(16,20,34,0.8)", seed: 9 }
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(0, VIEW.h);
    for (let x = 0; x <= VIEW.playW; x += 24) {
      const y = layer.base - Math.abs(Math.sin(x * 0.011 + layer.seed)) * layer.amp - Math.sin(x * 0.03 + layer.seed) * 12;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW.playW, VIEW.h);
    ctx.closePath(); ctx.fill();
  }
  const ground = ctx.createLinearGradient(0, 470, 0, VIEW.h);
  ground.addColorStop(0, planet.hue[1]);
  ground.addColorStop(1, "#14101e");
  ctx.fillStyle = ground;
  ctx.beginPath();
  ctx.moveTo(0, VIEW.h);
  for (let x = 0; x <= VIEW.playW + 24; x += 24) ctx.lineTo(x, 512 + Math.sin(x * 0.014 + 2) * 16);
  ctx.lineTo(VIEW.playW, VIEW.h);
  ctx.closePath(); ctx.fill();
  const rng = LD.makeRng(planetSeed(planet) + 5);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  for (let i = 0; i < 46; i += 1) {
    ctx.beginPath();
    ctx.ellipse(rng() * VIEW.playW, 530 + rng() * 165, 4 + rng() * 16, 2 + rng() * 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawShipShape(ctx, 150, 548, -0.12, 1.25, false, false);
  ctx.strokeStyle = "#d8c9a8"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(128, 566); ctx.lineTo(112, 596); ctx.moveTo(176, 566); ctx.lineTo(196, 596); ctx.stroke();
  label(ctx, "Lantern (landed)", 150, 622, 13, "#ffe9b8", "center", "700");
  for (const node of game.surface.nodes) {
    if (node.taken) {
      label(ctx, "✓ " + node.label, node.x, node.y, 13, TEAL, "center", "700");
      continue;
    }
    const pulse = 1 + Math.sin(game.time * 4 + node.x) * 0.14;
    const glow = ctx.createRadialGradient(node.x, node.y, 2, node.x, node.y, 46 * pulse);
    glow.addColorStop(0, "rgba(255,233,168,0.75)");
    glow.addColorStop(1, "rgba(255,233,168,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(node.x, node.y, 46 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(node.x, node.y - 24 * pulse); ctx.lineTo(node.x + 13, node.y);
    ctx.lineTo(node.x, node.y + 20); ctx.lineTo(node.x - 13, node.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff6dd";
    ctx.beginPath(); ctx.arc(node.x, node.y - 4, 5, 0, Math.PI * 2); ctx.fill();
    label(ctx, node.label + " · " + node.value + "cr", node.x, node.y + 38, 14, "#ffffff", "center", "700");
  }
  const rover = game.surface.rover;
  ctx.save();
  ctx.translate(rover.x, rover.y);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.ellipse(0, 22, 42, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e8ddc4";
  ctx.strokeStyle = "#5c4f38"; ctx.lineWidth = 2;
  roundRect(ctx, -34, -16, 68, 30, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#2a6f8e";
  roundRect(ctx, -16, -34, 36, 22, 6); ctx.fill();
  ctx.strokeStyle = "#d8c9a8"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(24, -30); ctx.lineTo(40, -58); ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(42, -60, 6, 0, Math.PI * 2); ctx.fill();
  for (const wx of [-26, 0, 26]) {
    ctx.fillStyle = "#2b2b33";
    ctx.beginPath(); ctx.arc(wx, 18, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#9fb4d8";
    ctx.beginPath(); ctx.arc(wx, 18, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  label(ctx, "rover", rover.x, rover.y - 78, 13, "#ffffff", "center", "700");
  ctx.restore();
}

function resourceBar(ctx, x, y, w, frac, color) {
  roundRect(ctx, x, y, w, 13, 6);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fill();
  if (frac > 0) {
    roundRect(ctx, x, y, Math.max(10, w * LD.clamp(frac, 0, 1)), 13, 6);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

function drawHud(ctx, game) {
  ctx.fillStyle = "rgba(7,11,26,0.96)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.hudH);
  ctx.strokeStyle = "rgba(140,180,255,0.3)";
  ctx.beginPath(); ctx.moveTo(0, VIEW.hudH); ctx.lineTo(VIEW.w, VIEW.hudH); ctx.stroke();
  label(ctx, "LANTERN DRIFT", 18, 20, 17, GOLD, "left", "700");
  label(ctx, "The Veyra Survey", 18, 43, 12, DIM, "left", "600");
  const items = [
    { name: "FUEL", value: Math.ceil(game.fuel) + " / " + game.maxFuel, frac: game.fuel / game.maxFuel, color: game.fuel < 22 ? "#ff8f8f" : "#ffb35c", bar: true },
    { name: "HULL", value: Math.ceil(game.hull) + " / " + game.maxHull, frac: game.hull / game.maxHull, color: game.hull < 30 ? "#ff8f8f" : TEAL, bar: true },
    { name: "CREDITS", value: String(Math.floor(game.credits)), bar: false },
    { name: "SCIENCE", value: String(game.science), bar: false },
    { name: "CARGO", value: game.cargo.length + "/8 · " + LD.helpers.cargoValue() + "cr", bar: false },
    { name: "FINDS", value: LD.helpers.discoveryCount() + " / " + LD.MISSION.discoveriesNeeded, bar: false },
    { name: "SOLS LEFT", value: Math.max(0, game.solsLeft).toFixed(1), bar: false }
  ];
  let x = 196;
  for (const item of items) {
    const w = item.bar ? 148 : 104;
    label(ctx, item.name, x, 18, 11.5, DIM, "left", "700");
    label(ctx, item.value, x, item.bar ? 38 : 41, item.bar ? 15 : 19, INK, "left", "700");
    if (item.bar) resourceBar(ctx, x + 62, 31, 78, item.frac, item.color);
    x += w;
  }
}

function drawLogPanel(ctx, game) {
  const x = 960;
  panel(ctx, x, VIEW.hudH + 12, 308, VIEW.h - VIEW.hudH - 24, "rgba(9,14,30,0.94)");
  label(ctx, "DISCOVERY LOG", x + 18, VIEW.hudH + 38, 17, GOLD, "left", "700");
  label(ctx, "objective: 6 finds, then dock home", x + 18, VIEW.hudH + 62, 12.5, DIM, "left", "600");
  ctx.strokeStyle = "rgba(140,180,255,0.25)";
  ctx.beginPath(); ctx.moveTo(x + 18, VIEW.hudH + 78); ctx.lineTo(x + 290, VIEW.hudH + 78); ctx.stroke();
  let y = VIEW.hudH + 102;
  const colors = { find: "#ffe9a8", scan: TEAL, danger: "#ff9d9d", trade: "#b8e6a0", mission: "#cdb2ff", hint: DIM, info: INK };
  for (const entry of game.log.slice(0, 6)) {
    ctx.fillStyle = colors[entry.kind] || INK;
    ctx.beginPath(); ctx.arc(x + 24, y - 1, 4, 0, Math.PI * 2); ctx.fill();
    ctx.font = "600 13.5px Verdana, Geneva, sans-serif";
    ctx.fillStyle = INK; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const used = wrapText(ctx, entry.text, x + 38, y, 248, 18, 3);
    y += used * 18 + 13;
    if (y > 548) break;
  }
  ctx.strokeStyle = "rgba(140,180,255,0.25)";
  ctx.beginPath(); ctx.moveTo(x + 18, 566); ctx.lineTo(x + 290, 566); ctx.stroke();
  label(ctx, "CONTROLS", x + 18, 586, 13, GOLD, "left", "700");
  ctx.font = "600 12.5px Verdana, Geneva, sans-serif";
  ctx.fillStyle = DIM; ctx.textAlign = "left";
  const lines = [
    "WASD thrust · Shift boost · Space brake",
    "Click map: course + autopilot (C off)",
    "E scan · F land / dock / launch",
    "Wheel zoom · P pause · H help · R restart"
  ];
  lines.forEach((line, i) => ctx.fillText(line, x + 18, 608 + i * 19));
}

function drawMinimap(ctx, game) {
  if (game.mode !== "space") return;
  const x = 18; const y = 540; const w = 224; const h = 152;
  panel(ctx, x, y, w, h, "rgba(8,13,28,0.88)");
  label(ctx, "SECTOR CHART", x + 12, y + 16, 11.5, DIM, "left", "700");
  const sx = (wx) => x + 10 + (wx / LD.SECTOR.width) * (w - 20);
  const sy = (wy) => y + 28 + (wy / LD.SECTOR.height) * (h - 40);
  for (const hazard of LD.HAZARDS) {
    ctx.fillStyle = hazard.kind === "ion storm" ? "rgba(170,120,255,0.4)" : "rgba(220,180,120,0.35)";
    ctx.beginPath(); ctx.arc(sx(hazard.x), sy(hazard.y), hazard.radius / LD.SECTOR.width * (w - 20), 0, Math.PI * 2); ctx.fill();
  }
  for (const planet of LD.PLANETS) {
    ctx.fillStyle = planet.hue[0];
    ctx.beginPath(); ctx.arc(sx(planet.x), sy(planet.y), 4.5, 0, Math.PI * 2); ctx.fill();
    if (game.landed[planet.id]) {
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(sx(planet.x), sy(planet.y), 7.5, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(sx(LD.STATION.x), sy(LD.STATION.y), 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(sx(game.ship.x), sy(game.ship.y), 4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(sx(game.ship.x), sy(game.ship.y), 8 + Math.sin(game.time * 4) * 1.5, 0, Math.PI * 2); ctx.stroke();
}

function drawMessageAndBanner(ctx, game) {
  if (game.message && game.mode !== "title") {
    panel(ctx, 256, 662, 676, 42, "rgba(8,13,28,0.9)");
    label(ctx, game.message, 594, 683, 15.5, INK, "center", "600");
  }
  if (game.banner && game.time < game.bannerUntil && game.mode !== "title") {
    ctx.font = "700 25px Georgia, serif";
    const w = Math.min(880, ctx.measureText(game.banner).width + 56);
    panel(ctx, (VIEW.playW - w) / 2, 80, w, 52, "rgba(20,16,8,0.88)");
    ctx.fillStyle = "#ffe9a8";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(game.banner, VIEW.playW / 2, 107);
  }
}

function button(ctx, x, y, w, h, text, action, accent) {
  roundRect(ctx, x, y, w, h, 9);
  ctx.fillStyle = accent ? "rgba(255,210,122,0.92)" : "rgba(28,42,72,0.95)";
  ctx.fill();
  ctx.strokeStyle = accent ? "#ffe9a8" : "rgba(140,180,255,0.5)";
  ctx.stroke();
  label(ctx, text, x + w / 2, y + h / 2, 15, accent ? "#2a1e08" : INK, "center", "700");
  LD.clickZones.push({ x, y, w, h, action });
}

function drawTitleOverlay(ctx, game) {
  ctx.fillStyle = "rgba(3,6,16,0.45)";
  ctx.fillRect(0, VIEW.hudH, VIEW.playW, VIEW.h - VIEW.hudH);
  panel(ctx, 92, 118, 764, 486, "rgba(8,13,30,0.94)");
  ctx.font = "700 54px Georgia, serif";
  ctx.fillStyle = "#ffe9a8"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("Lantern Drift", 474, 182);
  label(ctx, "THE VEYRA SURVEY", 474, 224, 17, TEAL, "center", "700");
  ctx.font = "600 17px Verdana, Geneva, sans-serif";
  ctx.fillStyle = INK; ctx.textAlign = "center";
  wrapText(ctx, "Pilot the survey ship Lantern across one uncharted sector. Scan strange worlds, land your rover, gather samples, dodge ion storms — and bring six discoveries home to Anchorlight before fuel, hull or sols run out.", 474, 268, 660, 25, 4);
  ctx.font = "600 15px Verdana, Geneva, sans-serif";
  ctx.fillStyle = DIM;
  const lines = [
    "WASD / arrows — thrust and drift      Shift — boost      Space — brake",
    "Click the map — plot a course, autopilot burns gently",
    "E — scan a world      F — land, dock or launch      Wheel — zoom"
  ];
  lines.forEach((line, i) => ctx.fillText(line, 474, 392 + i * 27));
  button(ctx, 354, 492, 240, 54, "Begin the survey", "start", true);
  label(ctx, "Far worlds pay best. Fuel is the map.", 474, 574, 14, GOLD, "center", "600");
}

function drawDockPanel(ctx, game) {
  panel(ctx, 150, 104, 648, 528, "rgba(8,15,30,0.96)");
  ctx.font = "700 32px Georgia, serif";
  ctx.fillStyle = "#ffe9a8"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("Anchorlight Station", 474, 144);
  label(ctx, "Trade samples, refuel, repair and upgrade — then fly farther.", 474, 178, 15, DIM, "center", "600");
  const rows = [
    ["1 · Sell samples (" + game.cargo.length + " aboard, " + LD.helpers.cargoValue() + "cr)", "dock1"],
    ["2 · Refuel +25  (1 credit per unit)", "dock2"],
    ["3 · Repair hull +25  (2 credits per point)", "dock3"],
    ["4 · Long-haul tank +40 fuel  · 120cr  (level " + game.upgrades.tank + "/2)", "dock4"],
    ["5 · Deep scanner, faster + longer  · 100cr  (level " + game.upgrades.scanner + "/2)", "dock5"],
    ["6 · Hull plating +35  · 110cr  (level " + game.upgrades.plating + "/2)", "dock6"],
    ["7 · Undock and fly", "dock7"]
  ];
  rows.forEach((row, i) => {
    button(ctx, 216, 208 + i * 56, 516, 44, row[0], row[1], i === 6);
  });
}

function drawEndOverlay(ctx, game) {
  ctx.fillStyle = "rgba(3,6,16,0.55)";
  ctx.fillRect(0, VIEW.hudH, VIEW.playW, VIEW.h - VIEW.hudH);
  panel(ctx, 142, 168, 664, 360, "rgba(8,13,30,0.96)");
  ctx.font = "700 34px Georgia, serif";
  ctx.fillStyle = game.mode === "won" ? "#ffe9a8" : "#ff9d9d";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  wrapText(ctx, game.endTitle, 474, 226, 590, 40, 2);
  ctx.font = "600 16.5px Verdana, Geneva, sans-serif";
  ctx.fillStyle = INK;
  wrapText(ctx, game.endText, 474, 316, 560, 24, 3);
  label(ctx, "Science " + game.science + "   ·   Finds " + LD.helpers.discoveryCount() + "/" + LD.MISSION.discoveriesNeeded +
    "   ·   Credits " + Math.floor(game.credits) + "   ·   Score " + game.score, 474, 408, 17, TEAL, "center", "700");
  button(ctx, 354, 448, 240, 52, "Fly a new survey (R)", "restart", true);
}

function drawHelpOverlay(ctx) {
  ctx.fillStyle = "rgba(3,6,16,0.6)";
  ctx.fillRect(0, VIEW.hudH, VIEW.playW, VIEW.h - VIEW.hudH);
  panel(ctx, 132, 110, 684, 500, "rgba(8,15,30,0.97)");
  ctx.font = "700 32px Georgia, serif";
  ctx.fillStyle = "#ffe9a8"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("Surveyor's handbook", 474, 152);
  ctx.font = "600 15.5px Verdana, Geneva, sans-serif";
  ctx.fillStyle = INK; ctx.textAlign = "left";
  const lines = [
    "Goal — chart 6 discoveries (landings, or the derelict), then dock at Anchorlight.",
    "Flight — WASD thrusts, the ship drifts; Shift boosts, Space brakes. Both burn fuel.",
    "Course — click the map for a waypoint; autopilot burns gently. C toggles it.",
    "Scan — fly within range and press E; hold position until the ring closes.",
    "Land — press F near a scanned planet, drive the rover over sample nodes, F launches.",
    "Trade — dock at Anchorlight (F) to sell samples, refuel, repair and upgrade.",
    "Hazards — ion storms bleed fuel, asteroid belts chew hull, gravity pulls you in.",
    "Route — near worlds are safe and cheap; far worlds pay far more science and credits.",
    "Keys — wheel zoom, P pause, M mute, H help, R restart."
  ];
  lines.forEach((line, i) => wrapText(ctx, line, 176, 204 + i * 42, 596, 21, 2));
  button(ctx, 394, 540, 160, 46, "Close (H)", "help", true);
}

LD.drawGame = function drawGame(ctx, game) {
  LD.clickZones = [];
  drawBackdrop(ctx, game);
  if (game.mode === "surface") drawSurfaceScene(ctx, game);
  else drawSpaceScene(ctx, game);
  drawMinimap(ctx, game);
  drawHud(ctx, game);
  drawLogPanel(ctx, game);
  drawMessageAndBanner(ctx, game);
  if (game.mode === "title") drawTitleOverlay(ctx, game);
  if (game.mode === "docked") drawDockPanel(ctx, game);
  if (game.mode === "won" || game.mode === "lost") drawEndOverlay(ctx, game);
  if (game.help) drawHelpOverlay(ctx);
  if (game.paused && !game.help) {
    panel(ctx, 374, 318, 200, 64, "rgba(8,13,30,0.94)");
    label(ctx, "PAUSED (P)", 474, 350, 22, GOLD, "center", "700");
  }
};
