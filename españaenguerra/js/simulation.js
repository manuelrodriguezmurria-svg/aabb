// ============================================================
// ESPAÑA EN GUERRA — Simulación física determinista
// ============================================================

(function (root, factory) {
  const BattleSimulation = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = BattleSimulation;
  }
  if (root) root.BattleSimulation = BattleSimulation;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STEP = 1 / 60;
  const TAU = Math.PI * 2;
  const CONFIG = Object.freeze({
    arenaRadius: 330,
    ballRadius: 58.5,
    initialSpeed: 375,
    minimumSpeed: 200,
    maximumSpeed: 450,
    maximumSeconds: 45,
    pickupCooldown: 5,
    ballDamage: 5,
    spikeDamage: 10,
    bladeDamage: 10,
    healAmount: 10,
  });

  function createRandom(seed) {
    let value = seed >>> 0;
    return function random() {
      value += 0x6D2B79F5;
      let next = value;
      next = Math.imul(next ^ (next >>> 15), next | 1);
      next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
      return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function distanceSquared(ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    return dx * dx + dy * dy;
  }

  function createBody(index, x, y, angle, radius) {
    return {
      index,
      x,
      y,
      vx: Math.cos(angle) * CONFIG.initialSpeed,
      vy: Math.sin(angle) * CONFIG.initialSpeed,
      hp: 100,
      radius,
      mass: 1,
      resistance: 1,
      alive: true,
      hitFlash: 0,
      hitFlashType: null,
      slowSeconds: 0,
      contacts: new Set(),
    };
  }

  function create(seed, options = {}) {
    const random = createRandom(seed);
    const arenaRadius = Number.isFinite(options.arenaRadius) && options.arenaRadius > 100
      ? options.arenaRadius
      : CONFIG.arenaRadius;
    const radius = Number.isFinite(options.ballRadius) && options.ballRadius > 0
      ? options.ballRadius
      : CONFIG.ballRadius;
    const angle = Number.isFinite(options.startAngle) ? options.startAngle : random() * TAU;
    const startSide = options.startSide === -1 || options.startSide === 1
      ? options.startSide
      : random() < 0.5 ? -1 : 1;
    const spawnDistance = arenaRadius * 0.45;
    const aHeading = random() * TAU;
    const bHeading = random() * TAU;
    const axisX = Math.cos(angle) * startSide;
    const axisY = Math.sin(angle) * startSide;
    const bodies = [
      createBody(0, -axisX * spawnDistance, -axisY * spawnDistance, aHeading, radius),
      createBody(1, axisX * spawnDistance, axisY * spawnDistance, bHeading, radius),
    ];

    const obstaclePhase = random() * TAU;
    const spikes = Array.from({ length: 2 }, (_, index) => {
      const spikeAngle = obstaclePhase + index * Math.PI;
      const position = arenaRadius * 0.68;
      return {
        id: `spike-${index}`,
        x: Math.cos(spikeAngle) * position,
        y: Math.sin(spikeAngle) * position,
        radius: 13,
      };
    });

    const blades = [
      {
        id: "blade-0",
        x: Math.cos(obstaclePhase) * arenaRadius * 0.42,
        y: Math.sin(obstaclePhase) * arenaRadius * 0.42,
        angle: obstaclePhase + Math.PI / 2,
        omega: 0.92,
        length: arenaRadius * 0.16,
        radius: 6,
      },
    ];

    const healAngle = angle + Math.PI / 2;
    const healDistance = arenaRadius * 0.22;
    const healing = [
      { id: "heal-0", x: Math.cos(healAngle) * healDistance, y: Math.sin(healAngle) * healDistance, radius: 15, active: true, respawnAt: 0, uses: 0 },
    ];
    const speedBoosts = [
      { id: "boost-0", x: 0, y: 0, radius: 24, active: true, respawnAt: 0, uses: 0 },
    ];

    const state = {
      seed: seed >>> 0,
      time: 0,
      step: 0,
      arenaRadius,
      bodies,
      spikes,
      blades,
      healing,
      speedBoosts,
      events: [],
      eventId: 0,
      ended: false,
      winner: null,
      result: null,
      pairSeparated: true,
      startSide,
      spawnAxisX: axisX,
      spawnAxisY: axisY,
    };

    function emit(type, body, amount, x = body.x, y = body.y) {
      const event = {
        id: ++state.eventId,
        type,
        side: body.index === 0 ? "A" : "B",
        amount,
        x,
        y,
        time: state.time,
      };
      state.events.push(event);
      if (state.events.length > 120) state.events.shift();
    }

    function accelerateOnRebound(body) {
      const speed = Math.hypot(body.vx, body.vy);
      if (speed <= 0) return;
      const acceleratedSpeed = Math.min(CONFIG.maximumSpeed, speed * 1.1);
      const scale = acceleratedSpeed / speed;
      body.vx *= scale;
      body.vy *= scale;
    }

    function takeDamage(body, amount, type, x, y) {
      if (!body.alive || body.hp <= 0) return;
      body.hp = Math.max(0, body.hp - amount * body.resistance);
      body.hitFlash = 0.24;
      body.hitFlashType = type;
      emit(type, body, amount, x, y);
    }

    function heal(body, amount, x, y) {
      if (!body.alive || body.hp >= 100) return false;
      const recovered = Math.min(amount, 100 - body.hp);
      body.hp += recovered;
      body.hitFlash = 0.18;
      body.hitFlashType = "heal";
      emit("heal", body, recovered, x, y);
      return true;
    }

    function finish() {
      if (state.ended) return;

      const [a, b] = state.bodies;
      if (a.hp <= 0 && b.hp <= 0) {
        const survivor = random() < 0.5 ? a : b;
        const eliminated = survivor === a ? b : a;
        survivor.hp = 1;
        survivor.alive = true;
        eliminated.hp = 0;
        eliminated.alive = false;
        emit("last-stand", survivor, 0);
      } else if (a.hp <= 0) {
        a.hp = 0;
        a.alive = false;
      } else if (b.hp <= 0) {
        b.hp = 0;
        b.alive = false;
      } else {
        return;
      }

      state.winner = a.alive ? "A" : "B";
      state.ended = true;
      state.result = {
        winner: state.winner,
        remainingHp: a.alive ? a.hp : b.hp,
        duration: state.time,
        seed: state.seed,
        reason: state.time >= CONFIG.maximumSeconds ? "overtime" : "elimination",
      };
    }

    function keepInsideArena(body) {
      const maximumDistance = arenaRadius - body.radius;
      const distance = Math.hypot(body.x, body.y);
      if (distance <= maximumDistance) return;

      const normalX = body.x / distance;
      const normalY = body.y / distance;
      body.x = normalX * maximumDistance;
      body.y = normalY * maximumDistance;
      const outwardSpeed = body.vx * normalX + body.vy * normalY;
      if (outwardSpeed > 0) {
        body.vx -= 1.92 * outwardSpeed * normalX;
        body.vy -= 1.92 * outwardSpeed * normalY;
        accelerateOnRebound(body);
      }
    }

    function resolveBallCollision() {
      const [a, b] = state.bodies;
      if (!a.alive || !b.alive) return;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minimumDistance = a.radius + b.radius;
      const distance = Math.hypot(dx, dy);
      if (distance >= minimumDistance) {
        if (distance > minimumDistance + 3) state.pairSeparated = true;
        return;
      }

      const normalX = distance > 0.001 ? dx / distance : state.spawnAxisX;
      const normalY = distance > 0.001 ? dy / distance : state.spawnAxisY;
      const overlap = minimumDistance - distance;
      a.x -= normalX * overlap * 0.5;
      a.y -= normalY * overlap * 0.5;
      b.x += normalX * overlap * 0.5;
      b.y += normalY * overlap * 0.5;

      const relativeSpeed = (b.vx - a.vx) * normalX + (b.vy - a.vy) * normalY;
      if (relativeSpeed < 0) {
        const impulse = -(1 + 0.88) * relativeSpeed / (1 / a.mass + 1 / b.mass);
        a.vx -= impulse * normalX / a.mass;
        a.vy -= impulse * normalY / a.mass;
        b.vx += impulse * normalX / b.mass;
        b.vy += impulse * normalY / b.mass;
        accelerateOnRebound(a);
        accelerateOnRebound(b);

        if (state.pairSeparated) {
          takeDamage(a, CONFIG.ballDamage, "collision");
          takeDamage(b, CONFIG.ballDamage, "collision");
          state.pairSeparated = false;
        }
      }
    }

    function resolveSpike(body, spike) {
      if (!body.alive) return;
      const dx = body.x - spike.x;
      const dy = body.y - spike.y;
      const minimumDistance = body.radius + spike.radius;
      const distance = Math.hypot(dx, dy);
      if (distance >= minimumDistance) {
        body.contacts.delete(spike.id);
        return;
      }

      const spikeDistance = Math.hypot(spike.x, spike.y);
      const normalX = distance > 0.001 ? dx / distance : spike.x / spikeDistance;
      const normalY = distance > 0.001 ? dy / distance : spike.y / spikeDistance;
      body.x = spike.x + normalX * minimumDistance;
      body.y = spike.y + normalY * minimumDistance;
      const inwardSpeed = body.vx * normalX + body.vy * normalY;
      if (inwardSpeed < 0) {
        body.vx -= 1.82 * inwardSpeed * normalX;
        body.vy -= 1.82 * inwardSpeed * normalY;
        accelerateOnRebound(body);
        if (!body.contacts.has(spike.id)) {
          takeDamage(body, CONFIG.spikeDamage, "spike", spike.x, spike.y);
          body.contacts.add(spike.id);
        }
      }
    }

    function resolveBlade(body, blade) {
      if (!body.alive) return;
      const directionX = Math.cos(blade.angle);
      const directionY = Math.sin(blade.angle);
      const halfLength = blade.length / 2;
      const relativeX = body.x - blade.x;
      const relativeY = body.y - blade.y;
      const along = clamp(relativeX * directionX + relativeY * directionY, -halfLength, halfLength);
      const closestX = blade.x + directionX * along;
      const closestY = blade.y + directionY * along;
      const dx = body.x - closestX;
      const dy = body.y - closestY;
      const minimumDistance = body.radius + blade.radius;
      const distance = Math.hypot(dx, dy);
      if (distance >= minimumDistance) {
        body.contacts.delete(blade.id);
        return;
      }

      let normalX;
      let normalY;
      if (distance > 0.001) {
        normalX = dx / distance;
        normalY = dy / distance;
      } else {
        const bladeDistance = Math.hypot(blade.x, blade.y);
        normalX = blade.x / bladeDistance;
        normalY = blade.y / bladeDistance;
      }
      body.x = closestX + normalX * minimumDistance;
      body.y = closestY + normalY * minimumDistance;

      const obstacleVx = -blade.omega * (closestY - blade.y);
      const obstacleVy = blade.omega * (closestX - blade.x);
      const relativeVelocityX = body.vx - obstacleVx;
      const relativeVelocityY = body.vy - obstacleVy;
      const inwardSpeed = relativeVelocityX * normalX + relativeVelocityY * normalY;
      if (inwardSpeed < 0) {
        body.vx -= 1.9 * inwardSpeed * normalX;
        body.vy -= 1.9 * inwardSpeed * normalY;
        accelerateOnRebound(body);
        if (!body.contacts.has(blade.id)) {
          takeDamage(body, CONFIG.bladeDamage, "blade", closestX, closestY);
          body.contacts.add(blade.id);
        }
      }
    }

    function collectHealing() {
      for (const pickup of state.healing) {
        if (!pickup.active || pickup.uses >= 3) continue;
        const reach = bodies[0].radius + pickup.radius;
        const candidates = bodies.filter(body =>
          body.alive &&
          body.hp < 100 &&
          distanceSquared(body.x, body.y, pickup.x, pickup.y) <= reach * reach
        );
        if (candidates.length === 0) continue;
        const body = candidates.length === 1
          ? candidates[0]
          : candidates[Math.floor(random() * candidates.length)];
        if (!heal(body, CONFIG.healAmount, pickup.x, pickup.y)) continue;
        pickup.active = false;
        pickup.uses += 1;
        pickup.respawnAt = state.time + CONFIG.pickupCooldown;
        break;
      }
    }

    function collectSpeedBoost() {
      for (const boost of state.speedBoosts) {
        if (!boost.active || boost.uses >= 3) continue;
        const reach = bodies[0].radius + boost.radius;
        const candidates = bodies.filter(body =>
          body.alive &&
          Math.hypot(body.vx, body.vy) < CONFIG.maximumSpeed - 0.5 &&
          distanceSquared(body.x, body.y, boost.x, boost.y) <= reach * reach
        );
        if (candidates.length === 0) continue;
        const body = candidates.length === 1
          ? candidates[0]
          : candidates[Math.floor(random() * candidates.length)];
        const speed = Math.hypot(body.vx, body.vy);
        const acceleratedSpeed = Math.min(CONFIG.maximumSpeed, speed * 1.35);
        if (acceleratedSpeed <= speed) continue;
        body.vx *= acceleratedSpeed / speed;
        body.vy *= acceleratedSpeed / speed;
        body.hitFlash = 0.18;
        body.hitFlashType = "boost";
        boost.active = false;
        boost.uses += 1;
        boost.respawnAt = state.time + CONFIG.pickupCooldown;
        emit("boost", body, acceleratedSpeed - speed, boost.x, boost.y);
        break;
      }
    }

    function controlSpeed(body) {
      const speed = Math.hypot(body.vx, body.vy);
      if (speed > CONFIG.maximumSpeed) {
        const scale = CONFIG.maximumSpeed / speed;
        body.vx *= scale;
        body.vy *= scale;
      } else if (speed < CONFIG.minimumSpeed) {
        body.slowSeconds += STEP;
        if (body.slowSeconds >= 0.55) {
          const recoveryAngle = random() * TAU + (state.startSide < 0 ? Math.PI : 0);
          const angle = speed > 0.001 ? Math.atan2(body.vy, body.vx) : recoveryAngle;
          body.vx = Math.cos(angle) * CONFIG.minimumSpeed;
          body.vy = Math.sin(angle) * CONFIG.minimumSpeed;
          body.slowSeconds = 0;
          emit("unstuck", body, 0);
        }
      } else {
        body.slowSeconds = 0;
      }
    }

    function step() {
      if (state.ended) return [];
      state.time = Math.min(state.time + STEP, CONFIG.maximumSeconds);
      state.step += 1;

      for (const pickup of state.healing) {
        if (!pickup.active && pickup.uses < 3 && state.time >= pickup.respawnAt) {
          pickup.active = true;
        }
      }
      for (const boost of state.speedBoosts) {
        if (!boost.active && boost.uses < 3 && state.time >= boost.respawnAt) {
          boost.active = true;
        }
      }

      for (const blade of blades) {
        blade.angle = (blade.angle + blade.omega * STEP) % TAU;
      }

      for (const body of bodies) {
        if (!body.alive) continue;
        body.hitFlash = Math.max(0, body.hitFlash - STEP);
        body.x += body.vx * STEP;
        body.y += body.vy * STEP;
        keepInsideArena(body);
      }

      resolveBallCollision();
      for (const body of bodies) {
        if (!body.alive) continue;
        for (const spike of spikes) resolveSpike(body, spike);
        for (const blade of blades) resolveBlade(body, blade);
        keepInsideArena(body);
        controlSpeed(body);
      }
      for (let iteration = 0; iteration < 12; iteration += 1) {
        resolveBallCollision();
        for (const body of bodies) {
          if (body.alive) keepInsideArena(body);
        }
      }
      collectHealing();
      collectSpeedBoost();

      finish();
      if (!state.ended && state.time >= CONFIG.maximumSeconds) {
        const [a, b] = bodies;
        let loser;
        if (a.hp === b.hp) loser = random() < 0.5 ? a : b;
        else loser = a.hp < b.hp ? a : b;
        takeDamage(loser, loser.hp, "overtime");
        finish();
      }

      return state.events.filter(event => event.time === state.time);
    }

    return {
      state,
      step,
      runToEnd() {
        while (!state.ended) step();
        return state.result;
      },
    };
  }

  return {
    CONFIG,
    STEP,
    create,
  };
});
