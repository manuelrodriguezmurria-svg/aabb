// ============================================================
// ESPAÑA EN GUERRA — Presentación de la arena
// ============================================================

(function () {
  "use strict";

  const canvas = document.getElementById("arena-canvas");
  if (!canvas) return;

  const context = canvas.getContext("2d");
  const HIT_FLASH_COLORS = Object.freeze({
    heal: "#39e66b",
    boost: "#f1bf00",
    spike: "#ff536d",
    blade: "#f4a44b",
    collision: "#fff6dc",
    overtime: "#ff4d6d",
  });
  const imageCache = new Map();
  const effects = [];
  let lastEventId = 0;
  let lastFrameTime = 0;
  let lastEventText = "";
  let resultAnimationStart = null;
  let canvasWidth = 0;
  let canvasHeight = 0;
  let pixelRatio = 1;

  function getElement(id) {
    return document.getElementById(id);
  }

  function formatTime(seconds) {
    const total = Math.floor(Math.max(0, seconds || 0));
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }

  function imageFor(url) {
    if (!url) return null;
    if (imageCache.has(url)) return imageCache.get(url);

    const image = new Image();
    image.onload = () => {
      imageCache.set(url, image);
    };
    image.onerror = () => {
      imageCache.set(url, null);
    };
    imageCache.set(url, image);
    image.src = url;
    return image;
  }

  function updateParticipant(participant, side, body) {
    const suffix = side.toLowerCase();
    const card = getElement(`card-${suffix}`);
    const nameElement = getElement(`nombre-${suffix}`);
    const locationElement = getElement(`ubicacion-${suffix}`);
    const imageContainer = getElement(`imagen-${suffix}`);
    const imageElement = imageContainer && imageContainer.querySelector("img");
    const fill = getElement(`vida-relleno-${suffix}`);
    const track = getElement(`vida-barra-${suffix}`);
    const health = getElement(`vida-texto-${suffix}`);
    const status = getElement(`estado-${suffix}`);

    const participantName = participant.name || "Municipio";
    const nameChanged = Boolean(nameElement && nameElement.textContent !== participantName);
    if (nameChanged) nameElement.textContent = participantName;
    if (locationElement) {
      const location = [participant.province, participant.autonomousCommunity].filter(Boolean).join(", ");
      locationElement.textContent = location;
    }

    if (imageContainer && imageElement) {
      const url = participant.image || "";
      if (imageContainer.dataset.imageSrc !== url) {
        imageContainer.dataset.imageSrc = url;
        imageElement.onerror = () => imageContainer.classList.remove("tiene-escudo");
        imageElement.onload = () => imageContainer.classList.add("tiene-escudo");
        if (url) {
          imageElement.src = url;
          imageElement.alt = `Escudo de ${participant.name || "municipio"}`;
        } else {
          imageElement.removeAttribute("src");
          imageElement.alt = "";
          imageContainer.classList.remove("tiene-escudo");
        }
      }
      const placeholder = imageContainer.querySelector(".arena-escudo-placeholder");
      if (placeholder) {
        placeholder.textContent = url
          ? (participant.name || "?").charAt(0).toUpperCase()
          : side;
      }
    }

    if (body && fill && track && health) {
      const hp = Math.max(0, Math.min(100, body.hp));
      fill.style.width = `${hp}%`;
      fill.classList.toggle("vida-baja", hp <= 30);
      track.setAttribute("aria-valuenow", String(Math.ceil(hp)));
      track.setAttribute("aria-valuetext", `${Math.ceil(hp)} de 100 puntos de vida`);
      health.textContent = `${Math.ceil(hp)} HP`;
    } else if (health) {
      health.textContent = "— HP";
    }

    if (card) {
      card.classList.remove("winner", "loser");
    }
    if (status) {
      status.textContent = body && !body.alive ? "ELIMINADO" : "";
      status.className = `arena-estado${body && !body.alive ? " eliminado" : ""}`;
    }
    return nameChanged;
  }

  function synchronizeParticipantNameHeights() {
    const names = [getElement("nombre-a"), getElement("nombre-b")].filter(Boolean);
    if (names.length !== 2) return;

    names.forEach(name => { name.style.height = "auto"; });
    const height = Math.ceil(Math.max(...names.map(name => name.getBoundingClientRect().height)) * 10) / 10;
    names.forEach(name => { name.style.height = `${height}px`; });
  }

  function updateHud(state, participants) {
    const timer = getElement("arena-tiempo");
    if (timer) timer.textContent = formatTime(state ? state.time : 0);
    if (!state || !participants) return;

    const nombreACambiado = updateParticipant(participants[0], "A", state.bodies[0]);
    const nombreBCambiado = updateParticipant(participants[1], "B", state.bodies[1]);
    if (nombreACambiado || nombreBCambiado) synchronizeParticipantNameHeights();
  }

  function setEventText(text) {
    if (!text || text === lastEventText) return;
    lastEventText = text;
    const element = getElement("arena-evento");
    if (element) element.textContent = text;
  }

  function showFightOverlay(onComplete, onStart) {
    const overlay = getElement("arena-fight-overlay");
    const label = overlay && overlay.querySelector("span");
    if (!overlay || !label) {
      onComplete();
      return () => {};
    }

    overlay.classList.remove("visible");
    void overlay.offsetWidth;
    let completed = false;
    let fallbackTimer;
    const finish = event => {
      if (event && event.animationName !== "arena-fight-overlay") return;
      if (completed) return;
      completed = true;
      window.clearTimeout(fallbackTimer);
      label.removeEventListener("animationend", finish);
      onComplete();
    };

    label.addEventListener("animationend", finish);
    overlay.classList.add("visible");
    if (onStart) onStart();
    const durationText = window.getComputedStyle(label).animationDuration.split(",")[0].trim();
    const duration = durationText.endsWith("ms")
      ? Number.parseFloat(durationText)
      : Number.parseFloat(durationText) * 1000;
    fallbackTimer = window.setTimeout(
      () => finish(),
      (Number.isFinite(duration) ? duration : 1050) + 100
    );
    return () => {
      window.clearTimeout(fallbackTimer);
      label.removeEventListener("animationend", finish);
      overlay.classList.remove("visible");
    };
  }

  function hideFightOverlay() {
    const overlay = getElement("arena-fight-overlay");
    if (overlay) overlay.classList.remove("visible");
  }

  function describeEvent(event, participants) {
    const participant = participants[event.side === "A" ? 0 : 1];
    const name = participant ? participant.name : "Un municipio";
    switch (event.type) {
      case "collision":
        return "¡Choque entre escudos!";
      case "spike":
        return `${name} toca los pinchos · −${event.amount} HP`;
      case "blade":
        return `${name} golpea una hoja giratoria · −${event.amount} HP`;
      case "heal":
        return `${name} recupera +${event.amount} HP`;
      case "boost":
        return `¡${name} acelera!`;
      case "overtime":
        return "¡Tiempo agotado! Se activa el último asalto.";
      case "last-stand":
        return `${name} sobrevive al impacto final.`;
      case "unstuck":
        return "Los escudos recuperan velocidad.";
      default:
        return "¡Impacto en la arena!";
    }
  }

  function prepareCanvas() {
    const bounds = canvas.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(bounds.width));
    const nextHeight = Math.max(1, Math.round(bounds.height));
    const nextPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    if (nextWidth === canvasWidth && nextHeight === canvasHeight && nextPixelRatio === pixelRatio) return;

    canvasWidth = nextWidth;
    canvasHeight = nextHeight;
    pixelRatio = nextPixelRatio;
    canvas.width = Math.round(canvasWidth * pixelRatio);
    canvas.height = Math.round(canvasHeight * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  function drawArena(state, participants, renderDelta = 0) {
    prepareCanvas();
    context.clearRect(0, 0, canvasWidth, canvasHeight);

    const radius = state ? state.arenaRadius : BattleSimulation.CONFIG.arenaRadius;
    const scale = Math.min(canvasWidth, canvasHeight) / (radius * 2 + 38);
    context.save();
    context.translate(canvasWidth / 2, canvasHeight / 2);
    context.scale(scale, scale);

    const glow = context.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius * 1.2);
    glow.addColorStop(0, "#1c2d42");
    glow.addColorStop(0.78, "#111b2a");
    glow.addColorStop(1, "#0b111b");
    context.fillStyle = glow;
    context.beginPath();
    context.arc(0, 0, radius + 16, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = "rgba(241, 191, 0, 0.78)";
    context.lineWidth = 3;
    context.shadowColor = "rgba(241, 191, 0, 0.34)";
    context.shadowBlur = 18;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.stroke();
    context.shadowBlur = 0;

    context.strokeStyle = "rgba(225, 233, 245, 0.1)";
    context.lineWidth = 1;
    context.setLineDash([5, 12]);
    context.beginPath();
    context.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);

    if (state) {
      for (const spike of state.spikes) drawSpike(spike);
      for (const blade of state.blades) drawBlade(blade);
      for (const pickup of state.healing) drawHealing(pickup, state.time);
      for (const boost of state.speedBoosts) drawSpeedBoost(boost, state.time);

      for (const event of state.events) {
        if (event.id <= lastEventId) continue;
        effects.push({ x: event.x, y: event.y, type: event.type, age: 0 });
        lastEventId = event.id;
      }
      drawEffects(renderDelta);
      for (const body of state.bodies) {
        const participant = participants && participants[body.index];
        drawBody(body, participant, body.index === 0 ? "A" : "B");
      }
    }

    if (resultAnimationStart !== null && state && state.winner) {
      const elapsed = Math.min(1, (performance.now() - resultAnimationStart) / 850);
      const eliminated = state.bodies.find(body => !body.alive);
      if (eliminated) {
        context.globalAlpha = 1 - elapsed;
        context.strokeStyle = "#ff7383";
        context.lineWidth = 3;
        context.beginPath();
        context.arc(eliminated.x, eliminated.y, eliminated.radius + 12 + elapsed * 50, 0, Math.PI * 2);
        context.stroke();
        context.globalAlpha = 1;
      }
    }

    context.restore();
  }

  function drawSpike(spike) {
    const spikeCount = 14;
    const phase = Math.atan2(spike.y, spike.x);
    context.save();
    context.translate(spike.x, spike.y);
    context.rotate(phase);
    context.lineJoin = "miter";
    context.shadowColor = "rgba(255, 77, 109, 0.75)";
    context.shadowBlur = 10;
    context.fillStyle = "#e92747";
    context.strokeStyle = "#ff8795";
    context.lineWidth = 1.5;
    context.beginPath();
    for (let index = 0; index < spikeCount * 2; index += 1) {
      const tooth = Math.floor(index / 2);
      const angle = index * Math.PI / spikeCount;
      const variation = Math.sin(tooth * 2.17 + phase) * 0.12;
      const radius = spike.radius * (index % 2 === 0
        ? 1.18 + variation
        : 0.9 + variation * 0.25);
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  function drawBlade(blade) {
    const x = Math.cos(blade.angle) * blade.length / 2;
    const y = Math.sin(blade.angle) * blade.length / 2;
    context.save();
    context.translate(blade.x, blade.y);
    context.lineCap = "round";
    context.strokeStyle = "rgba(255, 77, 109, 0.22)";
    context.lineWidth = blade.radius * 5;
    context.beginPath();
    context.moveTo(-x, -y);
    context.lineTo(x, y);
    context.stroke();
    context.strokeStyle = "#f4a44b";
    context.lineWidth = blade.radius * 1.5;
    context.shadowColor = "rgba(255, 77, 109, 0.72)";
    context.shadowBlur = 13;
    context.beginPath();
    context.moveTo(-x, -y);
    context.lineTo(x, y);
    context.stroke();
    context.shadowBlur = 0;
    context.restore();
  }

  function drawHealing(pickup, time) {
    context.save();
    context.translate(pickup.x, pickup.y);
    context.globalAlpha = pickup.active ? 1 : 0.22;
    context.shadowColor = "rgba(57, 230, 107, 0.85)";
    context.shadowBlur = pickup.active ? 16 : 0;
    context.fillStyle = "#39e66b";
    context.beginPath();
    context.arc(0, 0, pickup.radius, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = "#092013";
    context.fillRect(-2.5, -9, 5, 18);
    context.fillRect(-9, -2.5, 18, 5);
    if (!pickup.active && pickup.uses < 3) {
      const progress = Math.max(
        0,
        Math.min(1, 1 - (pickup.respawnAt - time) / BattleSimulation.CONFIG.pickupCooldown)
      );
      context.globalAlpha = 0.85;
      context.strokeStyle = "rgba(57, 230, 107, 0.75)";
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, pickup.radius + 4, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }

  function drawSpeedBoost(boost, time) {
    context.save();
    context.translate(boost.x, boost.y);
    const visualScale = 15 / boost.radius;
    context.scale(visualScale, visualScale);
    context.globalAlpha = boost.active ? 1 : 0.28;
    context.shadowColor = "rgba(241, 191, 0, 0.9)";
    context.shadowBlur = boost.active ? 15 + Math.sin(time * 5) * 2 : 0;
    context.fillStyle = "#f1bf00";
    context.beginPath();
    context.arc(0, 0, boost.radius, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = "#fff3b0";
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = "#302600";
    context.beginPath();
    context.moveTo(3, -13);
    context.lineTo(-8, 2);
    context.lineTo(-1, 2);
    context.lineTo(-4, 13);
    context.lineTo(9, -4);
    context.lineTo(2, -4);
    context.closePath();
    context.fill();
    if (!boost.active && boost.uses < 3) {
      const progress = Math.max(
        0,
        Math.min(1, 1 - (boost.respawnAt - time) / BattleSimulation.CONFIG.pickupCooldown)
      );
      context.globalAlpha = 0.85;
      context.strokeStyle = "rgba(241, 191, 0, 0.9)";
      context.lineWidth = 2 / visualScale;
      context.beginPath();
      context.arc(
        0,
        0,
        boost.radius + 4 / visualScale,
        -Math.PI / 2,
        -Math.PI / 2 + progress * Math.PI * 2
      );
      context.stroke();
    }
    context.restore();
  }

  function drawEffects(delta) {
    for (let index = effects.length - 1; index >= 0; index -= 1) {
      const effect = effects[index];
      effect.age += delta;
      if (effect.age > 0.55) {
        effects.splice(index, 1);
        continue;
      }
      const progress = effect.age / 0.55;
      context.globalAlpha = 1 - progress;
      context.strokeStyle = HIT_FLASH_COLORS[effect.type] || "#ffbe55";
      context.lineWidth = 2 + (1 - progress) * 3;
      context.beginPath();
      context.arc(effect.x, effect.y, 5 + progress * 34, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
  }

  function drawBody(body, participant, side) {
    context.save();
    context.translate(body.x, body.y);
    if (!body.alive) {
      const progress = resultAnimationStart === null
        ? 1
        : Math.min(1, Math.max(0, (performance.now() - resultAnimationStart) / 850));
      if (progress >= 1) {
        context.restore();
        return;
      }
      context.globalAlpha = 1 - progress;
      const scale = 1 - progress * 0.8;
      context.scale(scale, scale);
      context.fillStyle = "#657080";
      context.beginPath();
      context.arc(0, 0, body.radius, 0, Math.PI * 2);
      context.fill();
      drawHealthRing(body);
      context.fillStyle = "#fff";
      context.font = "bold 12px sans-serif";
      context.textAlign = "center";
      context.fillText("KO", 0, 4);
      context.restore();
      return;
    }

    const hit = body.hitFlash > 0;
    const hitColor = HIT_FLASH_COLORS[body.hitFlashType] || "#fff6dc";
    context.shadowColor = hit ? hitColor : "rgba(225, 233, 245, 0.45)";
    context.shadowBlur = hit ? 30 : 12;
    context.fillStyle = hit ? hitColor : "rgba(11, 17, 27, 0.94)";
    context.beginPath();
    context.arc(0, 0, body.radius, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
    drawHealthRing(body);

    const image = participant && imageFor(participant.image);
    context.save();
    context.beginPath();
    context.arc(0, 0, body.radius * 0.87, 0, Math.PI * 2);
    context.clip();
    if (image && image.complete && image.naturalWidth > 0) {
      const box = body.radius * 1.5;
      const ratio = Math.min(box / image.naturalWidth, box / image.naturalHeight);
      const width = image.naturalWidth * ratio;
      const height = image.naturalHeight * ratio;
      context.drawImage(image, -width / 2, -height / 2, width, height);
    } else {
      context.fillStyle = "#f4f6fb";
      context.font = `900 ${body.radius}px sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText((participant && participant.name || side).charAt(0).toUpperCase(), 0, 1);
    }
    context.restore();
    if (hit) {
      context.shadowColor = hitColor;
      context.shadowBlur = 30;
      context.strokeStyle = hitColor;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(0, 0, body.radius - 1, 0, Math.PI * 2);
      context.stroke();
      context.shadowBlur = 0;
    }
    context.restore();
  }

  function drawHealthRing(body) {
    const hp = Math.max(0, Math.min(100, body.hp));
    const radius = body.radius - 3.5;
    const startAngle = -Math.PI / 2;
    context.save();
    context.lineWidth = 6.5;
    context.lineCap = "round";
    context.strokeStyle = "rgba(255, 255, 255, 0.22)";
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.stroke();

    if (hp > 0) {
      const color = hp > 60 ? "#39e66b" : hp > 30 ? "#f1bf00" : "#ff4d6d";
      context.strokeStyle = color;
      context.shadowColor = color;
      context.shadowBlur = 8;
      context.beginPath();
      context.arc(0, 0, radius, startAngle, startAngle + Math.PI * 2 * hp / 100);
      context.stroke();
    }
    context.restore();
  }

  function render(state, participants, eventText) {
    updateHud(state, participants);
    if (eventText) setEventText(eventText);
    const now = performance.now();
    const delta = lastFrameTime ? Math.min((now - lastFrameTime) / 1000, 0.1) : 0;
    lastFrameTime = now;
    drawArena(state, participants, delta);
  }

  function renderResult(state, participants, savedBattle) {
    hideFightOverlay();
    resultAnimationStart = null;
    render(state, participants);
    const winnerSide = savedBattle ? savedBattle.ganador : state.winner;
    const winnerIndex = winnerSide === "A" ? 0 : 1;
    const winner = participants[winnerIndex];
    const health = savedBattle
      ? savedBattle[`vidaFinal${winnerSide}`]
      : state.result.remainingHp;
    const result = getElement("arena-result");
    if (result) {
      result.textContent = "";
      result.classList.remove("visible");
    }
    setEventText(`${winner.name} sobrevive · ${Math.ceil(health)} HP restantes`);
    const winnerStatus = getElement(`estado-${winnerSide.toLowerCase()}`);
    if (winnerStatus) {
      winnerStatus.textContent = "GANADOR";
      winnerStatus.className = "arena-estado ganador";
    }
    const loserStatus = getElement(`estado-${winnerSide === "A" ? "b" : "a"}`);
    if (loserStatus) {
      loserStatus.textContent = "ELIMINADO";
      loserStatus.className = "arena-estado eliminado";
    }
    const winnerCard = getElement(`card-${winnerSide.toLowerCase()}`);
    const loserCard = getElement(`card-${winnerSide === "A" ? "b" : "a"}`);
    if (winnerCard) winnerCard.classList.add("winner");
    if (loserCard) loserCard.classList.add("loser");
  }

  function setParticipantImages(participants) {
    let nombreCambiado = false;
    for (let index = 0; index < 2; index += 1) {
      nombreCambiado = updateParticipant(
        participants[index],
        index === 0 ? "A" : "B",
        null
      ) || nombreCambiado;
    }
    if (nombreCambiado) synchronizeParticipantNameHeights();
  }

  function prepareRoulette() {
    clear();
    getElement("arena-enfrentamiento").classList.add("sorteando");
    getElement("arena-result").classList.remove("visible");
    setEventText("Sorteando municipios...");
  }

  function updateRouletteNames(names) {
    let nombreCambiado = false;
    for (let index = 0; index < 2; index += 1) {
      const nombre = getElement(`nombre-${index === 0 ? "a" : "b"}`);
      if (nombre.textContent !== names[index].name) {
        nombre.textContent = names[index].name;
        nombreCambiado = true;
      }
      getElement(`ubicacion-${index === 0 ? "a" : "b"}`).textContent = "";
    }
    if (nombreCambiado) synchronizeParticipantNameHeights();
  }

  function fixRoulette(participants) {
    setParticipantImages(participants);
    getElement("arena-enfrentamiento").classList.remove("sorteando");
  }

  function clear() {
    hideFightOverlay();
    lastEventId = 0;
    lastEventText = "";
    resultAnimationStart = null;
    effects.length = 0;
    getElement("arena-result").classList.remove("visible");
    getElement("arena-enfrentamiento").classList.remove("sorteando");
    const participants = [
      { name: "Municipio A", image: "" },
      { name: "Municipio B", image: "" },
    ];
    setParticipantImages(participants);
    for (const side of ["a", "b"]) {
      const health = getElement(`vida-texto-${side}`);
      const fill = getElement(`vida-relleno-${side}`);
      const track = getElement(`vida-barra-${side}`);
      const status = getElement(`estado-${side}`);
      if (health) health.textContent = "— HP";
      if (fill) fill.style.width = "0%";
      if (track) {
        track.setAttribute("aria-valuenow", "0");
        track.setAttribute("aria-valuetext", "Sin datos de vida disponibles");
      }
      if (status) {
        status.textContent = "";
        status.className = "arena-estado";
      }
      getElement(`card-${side}`).classList.remove("winner", "loser");
    }
    getElement("arena-tiempo").textContent = "00:00";
    setEventText("Pulsa ▶ para sortear municipios y comenzar.");
    drawArena(null, null);
    const result = getElement("arena-result");
    if (result) {
      result.textContent = "ARENA PREPARADA";
      result.classList.add("visible");
    }
  }

  function showLegacyBattle(battle, participants) {
    lastEventText = "";
    resultAnimationStart = null;
    effects.length = 0;
    getElement("arena-enfrentamiento").classList.remove("sorteando");
    setParticipantImages(participants);
    for (const side of ["a", "b"]) {
      const health = getElement(`vida-texto-${side}`);
      const fill = getElement(`vida-relleno-${side}`);
      const track = getElement(`vida-barra-${side}`);
      const status = getElement(`estado-${side}`);
      const card = getElement(`card-${side}`);
      if (health) health.textContent = "— HP";
      if (fill) fill.style.width = "0%";
      if (track) {
        track.setAttribute("aria-valuenow", "0");
        track.setAttribute("aria-valuetext", "Sin datos de vida disponibles");
      }
      if (status) {
        status.textContent = "";
        status.className = "arena-estado";
      }
      if (card) card.classList.remove("winner", "loser");
    }
    getElement("arena-tiempo").textContent = "--:--";
    const winner = battle.ganador === "A" ? participants[0] : participants[1];
    const eventText = battle.ganador
      ? `Último resultado guardado: ganó ${winner.name}.`
      : "Último resultado guardado: empate.";
    setEventText(eventText);
    if (battle.ganador === "A" || battle.ganador === "B") {
      const winnerSuffix = battle.ganador.toLowerCase();
      const loserSuffix = battle.ganador === "A" ? "b" : "a";
      const winnerCard = getElement(`card-${winnerSuffix}`);
      const winnerStatus = getElement(`estado-${winnerSuffix}`);
      const loserStatus = getElement(`estado-${loserSuffix}`);
      if (winnerCard) winnerCard.classList.add("winner");
      if (winnerStatus) {
        winnerStatus.textContent = "GANADOR";
        winnerStatus.className = "arena-estado ganador";
      }
      if (loserStatus) {
        loserStatus.textContent = "PERDEDOR";
        loserStatus.className = "arena-estado eliminado";
      }
    }
    drawArena(null, null);
    const result = getElement("arena-result");
    if (result) {
      result.textContent = "RESULTADO DE UNA VERSIÓN ANTERIOR";
      result.classList.add("visible");
    }
  }

  function run(simulation, participants, options = {}) {
    lastEventId = simulation.state.eventId;
    lastEventText = "";
    resultAnimationStart = null;
    effects.length = 0;
    const speed = Number.isFinite(options.speed) && options.speed > 0 ? options.speed : 1;
    let active = true;
    let battleStarted = false;
    let cleanupFightOverlay = () => {};
    let frameId = null;
    let previousTime = null;
    let accumulator = 0;
    let finishedAt = null;
    let resolveRun;
    let rejectRun;

    getElement("arena-result").classList.remove("visible");
    getElement("arena-enfrentamiento").classList.remove("sorteando");
    setEventText("¡En posición!");
    cleanupFightOverlay = showFightOverlay(
      () => {
        battleStarted = true;
        setEventText("¡Comienza la batalla!");
      },
      () => {
        if (typeof options.onFightStart === "function") options.onFightStart();
      }
    );

    const promise = new Promise((resolve, reject) => {
      resolveRun = resolve;
      rejectRun = reject;
    });

    function frame(timestamp) {
      if (!active) return;
      try {
        if (document.visibilityState === "hidden") {
          previousTime = timestamp;
          frameId = requestAnimationFrame(frame);
          return;
        }

        if (!battleStarted) {
          previousTime = timestamp;
          render(simulation.state, participants);
          frameId = requestAnimationFrame(frame);
          return;
        }

        if (previousTime !== null && !simulation.state.ended) {
          accumulator += Math.min((timestamp - previousTime) / 1000, 0.1) * speed;
          let steps = 0;
          while (accumulator >= BattleSimulation.STEP && steps < 6 && !simulation.state.ended) {
            const events = simulation.step();
            accumulator -= BattleSimulation.STEP;
            steps += 1;
            for (const event of events) {
              const text = describeEvent(event, participants);
              setEventText(text);
              if (options.onEvent) options.onEvent(event);
            }
          }
        }
        if (simulation.state.ended && finishedAt === null) {
          finishedAt = timestamp;
          resultAnimationStart = timestamp;
        }
        previousTime = timestamp;
        render(simulation.state, participants);

        if (simulation.state.ended) {
          if (timestamp - finishedAt >= 850) {
            active = false;
            renderResult(simulation.state, participants);
            resolveRun(simulation.state.result);
            return;
          }
        }
        frameId = requestAnimationFrame(frame);
      } catch (error) {
        active = false;
        cleanupFightOverlay();
        if (frameId !== null) cancelAnimationFrame(frameId);
        rejectRun(error);
      }
    }

    frameId = requestAnimationFrame(frame);
    return {
      promise,
      cancel() {
        if (!active) return;
        active = false;
        cleanupFightOverlay();
        hideFightOverlay();
        if (frameId !== null) cancelAnimationFrame(frameId);
        resolveRun({ cancelled: true });
      },
    };
  }

  window.addEventListener("resize", synchronizeParticipantNameHeights);

  window.BattleView = {
    clear,
    fixRoulette,
    prepareRoulette,
    render,
    renderResult,
    run,
    showLegacyBattle,
    updateRouletteNames,
  };
})();
