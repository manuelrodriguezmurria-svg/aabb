// ============================================================
// ESPAÑA EN GUERRA — Sistema de clasificación (liga permanente)
// ============================================================

/**
 * Actualiza las estadísticas de liga de dos municipios tras una batalla.
 * Mutates el objeto estado (módulos de municipios).
 *
 * Puntuación: Victoria 3, Empate 1, Derrota 0.
 *
 * @param {object} estado - Estado de la competición
 * @param {object} batalla - Objeto batalla con resultados
 */
function actualizarClasificacion(estado, batalla) {
  const munA = estado.municipios.find(m => m.id === batalla.municipioA.id);
  const munB = estado.municipios.find(m => m.id === batalla.municipioB.id);

  if (!munA || !munB) {
    console.warn("[League] Municipio no encontrado en clasificación:", batalla);
    return estado;
  }

  // Ambos disputan un partido más
  munA.partidosJugados += 1;
  munB.partidosJugados += 1;

  const { ganador } = batalla;

  if (ganador === 'A') {
    munA.victorias += 1;
    munA.puntos += 3;
    registrarTiempoVictoria(munA, batalla.duracion);
    munB.derrotas += 1;
  } else if (ganador === 'B') {
    munB.victorias += 1;
    munB.puntos += 3;
    registrarTiempoVictoria(munB, batalla.duracion);
    munA.derrotas += 1;
  } else {
    munA.empates += 1;
    munB.empates += 1;
    munA.puntos += 1;
    munB.puntos += 1;
  }

  return estado;
}

function registrarTiempoVictoria(municipio, duracion) {
  const tiempo = Number(duracion);
  if (!Number.isFinite(tiempo) || tiempo < 0) return;
  municipio.tiempoVictoriasTotal = Number.isFinite(municipio.tiempoVictoriasTotal)
    ? municipio.tiempoVictoriasTotal + tiempo
    : tiempo;
  municipio.victoriasConTiempo = Number.isInteger(municipio.victoriasConTiempo)
    ? municipio.victoriasConTiempo + 1
    : 1;
}

/**
 * Devuelve la clasificación ordenada según los criterios:
 * 1. Puntos
 * 2. Menor tiempo medio de victoria, cuando ambos municipios tienen datos
 * 3. Victorias
 * 4. Diferencia de victorias-derrotas
 * 5. Nombre (alfabético, determinista)
 *
 * @param {Array} municipios - Lista de municipios de liga
 * @returns {Array} Ordenada con posición asignada
 */
function obtenerClasificacion(municipios) {
  return municipios
    .map(m => ({ ...m }))
    .sort((a, b) => {
      if (b.puntos !== a.puntos) return b.puntos - a.puntos;
      const tiempoA = calcularTiempoMedioVictoria(a);
      const tiempoB = calcularTiempoMedioVictoria(b);
      if (tiempoA !== null && tiempoB !== null && tiempoA !== tiempoB) {
        return tiempoA - tiempoB;
      }
      if (b.victorias !== a.victorias) return b.victorias - a.victorias;
      const diffVDA = a.victorias - a.derrotas;
      const diffVDB = b.victorias - b.derrotas;
      if (diffVDB !== diffVDA) return diffVDB - diffVDA;
      return (a.nombre || "").localeCompare(b.nombre || "");
    })
    .map((m, i) => ({
      ...m,
      posicion: i + 1,
      tiempoMedioVictoria: calcularTiempoMedioVictoria(m),
    }));
}

function calcularTiempoMedioVictoria(municipio) {
  const total = Number(municipio.tiempoVictoriasTotal);
  const victoriasConTiempo = municipio.victoriasConTiempo;
  if (
    victoriasConTiempo === municipio.victorias &&
    Number.isInteger(victoriasConTiempo) &&
    victoriasConTiempo > 0 &&
    Number.isFinite(total)
  ) return total / victoriasConTiempo;
  return null;
}

/**
 * Filtra clasificación por comunidad o provincia.
 */
function filtrarClasificacion(clasificacion, campo, valor) {
  if (!valor || valor === "todos") return clasificacion;
  return clasificacion.filter(m => m[campo] === valor);
}

/**
 * Calcula estadísticas globales de la competición.
 */
function estadisticasGlobales(estado) {
  const { municipios, historial } = estado;
  const totalMunicipios = municipios.length;
  const totalPartidos = historial.length;
  const totalVictorias = municipios.reduce((s, m) => s + m.victorias, 0);
  const totalEmpates = municipios.reduce((s, m) => s + m.empates, 0);
  const totalDerrotas = municipios.reduce((s, m) => s + m.derrotas, 0);
  const partidosJugados = municipios.reduce((s, m) => s + m.partidosJugados, 0);
  const duraciones = historial.map(batalla => Number(batalla.duracion))
    .filter(duracion => Number.isFinite(duracion) && duracion > 0);
  const duracionMedia = duraciones.length
    ? Math.round(duraciones.reduce((suma, duracion) => suma + duracion, 0) / duraciones.length)
    : 0;

  const masVictorias = [...municipios].sort((a, b) => b.victorias - a.victorias)[0];
  const muertesSubitas = historial.filter(batalla => batalla.motivoFinal === "overtime").length;

  return {
    totalMunicipios,
    totalPartidos,
    totalVictorias,
    totalEmpates,
    totalDerrotas,
    partidosJugados,
    duracionMedia,
    muertesSubitas,
    masVictorias: masVictorias ? { nombre: masVictorias.nombre, victorias: masVictorias.victorias } : null,
  };
}

window.actualizarClasificacion = actualizarClasificacion;
window.obtenerClasificacion = obtenerClasificacion;
window.filtrarClasificacion = filtrarClasificacion;
window.estadisticasGlobales = estadisticasGlobales;
