"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const BattleSimulation = require("../js/simulation.js");

test("all participants start with identical physical attributes", () => {
  const { state } = BattleSimulation.create(1234);
  const [a, b] = state.bodies;

  assert.deepEqual([a.hp, a.radius, a.mass, a.resistance], [b.hp, b.radius, b.mass, b.resistance]);
  assert.ok(Math.abs(Math.hypot(a.vx, a.vy) - Math.hypot(b.vx, b.vy)) < 1e-9);
  assert.equal(a.hp, 100);
  assert.equal(state.spikes.length, 2);
  assert.equal(state.blades.length, 1);
  assert.equal(state.healing.length, 1);
  assert.equal(state.speedBoosts.length, 1);
  assert.equal(a.radius, 58.5);
  assert.equal(BattleSimulation.CONFIG.initialSpeed, 375);
  assert.equal(BattleSimulation.CONFIG.minimumSpeed, 200);
  assert.equal(BattleSimulation.CONFIG.maximumSpeed, 450);
  assert.ok(Math.abs(Math.hypot(a.vx, a.vy) - 375) < 1e-9);
});

test("initial positions are farther apart and headings are seeded independently", () => {
  const first = BattleSimulation.create(1234);
  const repeated = BattleSimulation.create(1234);
  const differentSeed = BattleSimulation.create(1235);
  const [a, b] = first.state.bodies;
  const separation = Math.hypot(b.x - a.x, b.y - a.y);
  const headingDot = (a.vx * b.vx + a.vy * b.vy) /
    (BattleSimulation.CONFIG.initialSpeed ** 2);

  assert.ok(separation >= a.radius + b.radius + 150);
  assert.deepEqual(
    first.state.bodies.map(body => [body.vx, body.vy]),
    repeated.state.bodies.map(body => [body.vx, body.vy])
  );
  assert.notDeepEqual(
    first.state.bodies.map(body => [body.vx, body.vy]),
    differentSeed.state.bodies.map(body => [body.vx, body.vy])
  );
  assert.ok(headingDot > -0.999);
});

test("non-boundary impacts damage once per contact and all rebounds accelerate", () => {
  function isolatedSimulation() {
    const simulation = BattleSimulation.create(1234);
    const { state } = simulation;
    state.healing.length = 0;
    state.speedBoosts.length = 0;
    return simulation;
  }

  const wall = isolatedSimulation();
  wall.state.spikes.length = 0;
  wall.state.blades.length = 0;
  wall.state.bodies[1].alive = false;
  const wallBody = wall.state.bodies[0];
  wallBody.x = wall.state.arenaRadius - wallBody.radius - 1;
  wallBody.y = 0;
  wallBody.vx = BattleSimulation.CONFIG.initialSpeed;
  wallBody.vy = 0;
  wall.step();
  assert.ok(Math.abs(Math.hypot(wallBody.vx, wallBody.vy) - 379.5) < 1e-9);
  assert.equal(wallBody.hp, 100);
  assert.equal(wall.state.events.length, 0);

  const cappedWall = isolatedSimulation();
  cappedWall.state.spikes.length = 0;
  cappedWall.state.blades.length = 0;
  cappedWall.state.bodies[1].alive = false;
  const cappedBody = cappedWall.state.bodies[0];
  cappedBody.x = cappedWall.state.arenaRadius - cappedBody.radius - 1;
  cappedBody.y = 0;
  cappedBody.vx = BattleSimulation.CONFIG.maximumSpeed;
  cappedBody.vy = 0;
  cappedWall.step();
  assert.equal(Math.hypot(cappedBody.vx, cappedBody.vy), BattleSimulation.CONFIG.maximumSpeed);

  const spike = isolatedSimulation();
  const spikeBody = spike.state.bodies[0];
  spike.state.bodies[1].alive = false;
  const spikeObstacle = spike.state.spikes[0];
  spike.state.spikes.splice(1);
  spike.state.blades.length = 0;
  const spikeDistance = Math.hypot(spikeObstacle.x, spikeObstacle.y);
  const spikeNormalX = spikeObstacle.x / spikeDistance;
  const spikeNormalY = spikeObstacle.y / spikeDistance;
  spikeBody.x = spikeObstacle.x - spikeNormalX * (spikeBody.radius + spikeObstacle.radius + 1);
  spikeBody.y = spikeObstacle.y - spikeNormalY * (spikeBody.radius + spikeObstacle.radius + 1);
  spikeBody.vx = spikeNormalX * BattleSimulation.CONFIG.initialSpeed;
  spikeBody.vy = spikeNormalY * BattleSimulation.CONFIG.initialSpeed;
  spike.step();
  assert.ok(Math.abs(Math.hypot(spikeBody.vx, spikeBody.vy) - 338.25) < 1e-9);
  assert.equal(spikeBody.hp, 90);
  assert.equal(spikeBody.hitFlashType, "spike");
  assert.equal(spike.state.events.filter(event => event.type === "spike").length, 1);
  spikeBody.x = 0;
  spikeBody.y = 0;
  spikeBody.vx = 0;
  spikeBody.vy = 0;
  spike.step();
  spikeBody.x = spikeObstacle.x - spikeNormalX * (spikeBody.radius + spikeObstacle.radius + 1);
  spikeBody.y = spikeObstacle.y - spikeNormalY * (spikeBody.radius + spikeObstacle.radius + 1);
  spikeBody.vx = spikeNormalX * BattleSimulation.CONFIG.initialSpeed;
  spikeBody.vy = spikeNormalY * BattleSimulation.CONFIG.initialSpeed;
  spike.step();
  assert.equal(spikeBody.hp, 80);
  assert.ok(spike.state.time < 7.5);

  const blade = isolatedSimulation();
  const bladeBody = blade.state.bodies[0];
  blade.state.bodies[1].alive = false;
  blade.state.spikes.length = 0;
  const bladeObstacle = blade.state.blades[0];
  const bladeDistance = Math.hypot(bladeObstacle.x, bladeObstacle.y);
  const bladeNormalX = bladeObstacle.x / bladeDistance;
  const bladeNormalY = bladeObstacle.y / bladeDistance;
  bladeBody.x = bladeObstacle.x + bladeNormalX * (bladeBody.radius + bladeObstacle.radius + 1);
  bladeBody.y = bladeObstacle.y + bladeNormalY * (bladeBody.radius + bladeObstacle.radius + 1);
  bladeBody.vx = -bladeNormalX * BattleSimulation.CONFIG.initialSpeed;
  bladeBody.vy = -bladeNormalY * BattleSimulation.CONFIG.initialSpeed;
  blade.step();
  assert.ok(Math.hypot(bladeBody.vx, bladeBody.vy) > 365);
  assert.equal(bladeBody.hp, 90);
  assert.equal(bladeBody.hitFlashType, "blade");
  assert.equal(blade.state.events.filter(event => event.type === "blade").length, 1);
  bladeBody.x = 0;
  bladeBody.y = 0;
  bladeBody.vx = 0;
  bladeBody.vy = 0;
  blade.step();
  bladeBody.x = bladeObstacle.x + bladeNormalX * (bladeBody.radius + bladeObstacle.radius + 1);
  bladeBody.y = bladeObstacle.y + bladeNormalY * (bladeBody.radius + bladeObstacle.radius + 1);
  bladeBody.vx = -bladeNormalX * BattleSimulation.CONFIG.initialSpeed;
  bladeBody.vy = -bladeNormalY * BattleSimulation.CONFIG.initialSpeed;
  blade.step();
  assert.equal(bladeBody.hp, 80);
  assert.ok(blade.state.time < 7.5);

  const collision = isolatedSimulation();
  const [a, b] = collision.state.bodies;
  collision.state.spikes.length = 0;
  collision.state.blades.length = 0;
  a.x = -62;
  a.y = 0;
  b.x = 62;
  b.y = 0;
  a.vx = BattleSimulation.CONFIG.initialSpeed;
  a.vy = 0;
  b.vx = -BattleSimulation.CONFIG.initialSpeed;
  b.vy = 0;
  collision.step();
  assert.ok(Math.abs(Math.hypot(a.vx, a.vy) - 363) < 1e-9);
  assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - 363) < 1e-9);
  assert.deepEqual([a.hp, b.hp], [95, 95]);
  a.x = -70;
  b.x = 70;
  a.vx = 0;
  b.vx = 0;
  collision.step();
  assert.equal(collision.state.pairSeparated, true);
  a.x = -62;
  b.x = 62;
  a.vx = BattleSimulation.CONFIG.initialSpeed;
  b.vx = -BattleSimulation.CONFIG.initialSpeed;
  collision.step();
  assert.deepEqual([a.hp, b.hp], [90, 90]);
  assert.ok(collision.state.time < 3.5);
});

test("healing and speed pickups share a five-second cooldown", () => {
  const healing = BattleSimulation.create(1234);
  const healingBody = healing.state.bodies[0];
  const healingPickup = healing.state.healing[0];
  healing.state.bodies[1].alive = false;
  healing.state.spikes.length = 0;
  healing.state.blades.length = 0;
  healing.state.speedBoosts.length = 0;
  healingBody.x = healingPickup.x;
  healingBody.y = healingPickup.y;
  healingBody.vx = 0;
  healingBody.vy = 0;
  healingBody.hp = 90;
  healing.step();
  assert.equal(healingPickup.active, false);
  assert.equal(healingBody.hitFlashType, "heal");
  assert.equal(healingPickup.respawnAt, healing.state.time + BattleSimulation.CONFIG.pickupCooldown);

  const acceleration = BattleSimulation.create(5678);
  const accelerationBody = acceleration.state.bodies[0];
  const speedPickup = acceleration.state.speedBoosts[0];
  acceleration.state.bodies[1].alive = false;
  acceleration.state.spikes.length = 0;
  acceleration.state.blades.length = 0;
  acceleration.state.healing.length = 0;
  accelerationBody.x = speedPickup.x;
  accelerationBody.y = speedPickup.y;
  accelerationBody.vx = BattleSimulation.CONFIG.initialSpeed;
  accelerationBody.vy = 0;
  acceleration.step();
  assert.equal(speedPickup.active, false);
  assert.equal(accelerationBody.hitFlashType, "boost");
  assert.equal(speedPickup.respawnAt, acceleration.state.time + BattleSimulation.CONFIG.pickupCooldown);
});

test("a seed reproduces the same simulation result", () => {
  const first = BattleSimulation.create(987654321).runToEnd();
  const second = BattleSimulation.create(987654321).runToEnd();

  assert.deepEqual(first, second);
});

test("1000 seeded battles finish promptly and have no systematic side winner", () => {
  const wins = { A: 0, B: 0 };
  const eventTotals = {};
  let totalDuration = 0;
  let overtimeBattles = 0;

  for (let seed = 1; seed <= 1000; seed += 1) {
    const simulation = BattleSimulation.create(seed);
    const result = simulation.runToEnd();
    const [a, b] = simulation.state.bodies;

    assert.ok(result.duration > 0 && result.duration <= 30);
    assert.equal(result.winner === "A" ? a.hp : b.hp, result.remainingHp);
    assert.equal(result.winner === "A" ? b.hp : a.hp, 0);
    assert.ok(a.hp >= 0 && a.hp <= 100);
    assert.ok(b.hp >= 0 && b.hp <= 100);
    wins[result.winner] += 1;
    totalDuration += result.duration;
    if (result.reason === "overtime") overtimeBattles += 1;
    for (const event of simulation.state.events) {
      eventTotals[event.type] = (eventTotals[event.type] || 0) + 1;
    }
    for (const event of simulation.state.events) {
      if (event.type === "collision") assert.equal(event.amount, 5);
      if (event.type === "spike" || event.type === "blade") assert.equal(event.amount, 10);
    }
  }

  assert.ok(Math.abs(wins.A - wins.B) <= 100, `A/B wins: ${wins.A}/${wins.B}`);
  assert.ok(totalDuration / 1000 >= 10 && totalDuration / 1000 <= 20);
  assert.ok(overtimeBattles <= 500);
  assert.ok(eventTotals.collision > 1000);
  assert.ok(eventTotals.spike > 1000);
  assert.ok(eventTotals.blade > 1000);
  assert.ok(eventTotals.heal > 0);
  assert.ok(eventTotals.boost > 0);
});

test("mirroring the starting positions does not favor one participant", () => {
  const winsByStartSide = {
    positive: { A: 0, B: 0 },
    negative: { A: 0, B: 0 },
  };

  for (let seed = 1; seed <= 500; seed += 1) {
    const positive = BattleSimulation.create(seed, {
      startAngle: 0.125,
      startSide: 1,
    }).runToEnd();
    const negative = BattleSimulation.create(seed, {
      startAngle: 0.125,
      startSide: -1,
    }).runToEnd();
    winsByStartSide.positive[positive.winner] += 1;
    winsByStartSide.negative[negative.winner] += 1;
  }

  assert.ok(
    Math.abs(winsByStartSide.positive.A - winsByStartSide.negative.A) <= 40,
    JSON.stringify(winsByStartSide)
  );
});

test("participants never leave the arena or remain overlapped during a live simulation", () => {
  for (let seed = 1001; seed <= 1020; seed += 1) {
    const simulation = BattleSimulation.create(seed);
    while (!simulation.state.ended) {
      simulation.step();
      const { bodies, arenaRadius } = simulation.state;
      for (const body of bodies) {
        if (!body.alive) continue;
        assert.ok(Math.hypot(body.x, body.y) <= arenaRadius - body.radius + 0.01);
        assert.ok(Math.hypot(body.vx, body.vy) <= BattleSimulation.CONFIG.maximumSpeed + 0.01);
      }
      if (bodies[0].alive && bodies[1].alive) {
        assert.ok(
          Math.hypot(bodies[0].x - bodies[1].x, bodies[0].y - bodies[1].y) >=
            bodies[0].radius + bodies[1].radius - 0.01
        );
      }
    }
  }
});
