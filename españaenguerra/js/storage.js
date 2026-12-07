// ============================================================
// ESPAÑA EN GUERRA — Persistencia (LocalStorage)
// ============================================================

const STORAGE_KEY = "espanaenguerra_v3";
const VERSION = 3;
const PUESTOS_CON_PUNTOS_BASE = 10;
const PUNTOS_BASE = 10;

function idsConPuntosBase(municipios) {
  return new Set(
    [...municipios]
      .sort((a, b) => (a.nombre || a.name || "").localeCompare(b.nombre || b.name || ""))
      .slice(0, PUESTOS_CON_PUNTOS_BASE)
      .map(municipio => municipio.id)
  );
}

function asignarPuntosBase(municipios) {
  const municipiosConPuntos = idsConPuntosBase(municipios);
  municipios.forEach(municipio => {
    municipio.puntos = municipiosConPuntos.has(municipio.id) ? PUNTOS_BASE : 0;
  });
}

function aplicarPuntosBaseSiCompeticionVacia(estado) {
  const municipios = estado.municipios;
  if (!Array.isArray(municipios) || municipios.length === 0) return false;
  if (Number(estado.partidosTotales) > 0 || (estado.historial || []).length > 0) return false;

  const sinResultados = municipios.every(municipio =>
    ["partidosJugados", "victorias", "empates", "derrotas", "puntos"]
      .every(campo => Number(municipio[campo] || 0) === 0)
  );
  if (!sinResultados) return false;

  asignarPuntosBase(municipios);
  return true;
}

function migrarTiemposVictoria(estado) {
  const municipios = estado.municipios;
  if (!Array.isArray(municipios)) return false;
  if (municipios.every(municipio =>
    Number.isFinite(municipio.tiempoVictoriasTotal) &&
    Number.isInteger(municipio.victoriasConTiempo)
  )) return false;

  const tiemposPorMunicipio = new Map(
    municipios.map(municipio => [String(municipio.id), { total: 0, victorias: 0 }])
  );
  (estado.historial || []).forEach(batalla => {
    const duracion = Number(batalla.duracion);
    if (!Number.isFinite(duracion) || duracion < 0) return;
    const ganador = batalla.ganador === "A"
      ? batalla.municipioA
      : batalla.ganador === "B"
        ? batalla.municipioB
        : null;
    if (!ganador) return;

    const tiempo = tiemposPorMunicipio.get(String(ganador.id));
    if (!tiempo) return;
    tiempo.total += duracion;
    tiempo.victorias += 1;
  });

  municipios.forEach(municipio => {
    if (
      Number.isFinite(municipio.tiempoVictoriasTotal) &&
      Number.isInteger(municipio.victoriasConTiempo)
    ) return;
    const tiempo = tiemposPorMunicipio.get(String(municipio.id));
    municipio.tiempoVictoriasTotal = tiempo ? tiempo.total : 0;
    municipio.victoriasConTiempo = tiempo ? tiempo.victorias : 0;
  });
  return true;
}

/**
 * Estructura inicial del estado de la competición.
 * Incluye rangos de población y superficie para normalización.
 */
function estadoInicial(municipios, rangos) {
  const municipiosConPuntos = idsConPuntosBase(municipios);
  return {
    version: VERSION,
    episodio: 1,
    batallaEnEpisodio: 1,
    partidosTotales: 0,
    rangos: rangos,
    municipios: municipios.map(m => ({
      id: m.id,
      nombre: m.name,
      provincia: m.province,
      comunidad: m.autonomousCommunity,
      poblacion: m.population,
      superficie: m.surface,
      populationYear: m.populationYear,
      populationSource: m.populationSource,
      surfaceSource: m.surfaceSource,
      image: m.image,
      imageCredit: m.imageCredit,
      imageLicense: m.imageLicense,
      imageSource: m.imageSource,
      provisional: m.provisional,
      partidosJugados: 0,
      victorias: 0,
      empates: 0,
      derrotas: 0,
      puntos: municipiosConPuntos.has(m.id) ? PUNTOS_BASE : 0,
      tiempoVictoriasTotal: 0,
      victoriasConTiempo: 0,
    })),
    historial: [],
    ultimaBatalla: null,
    pantallaBatallaLimpiada: false,
    configuracion: {
      evitarRepetidosConsecutivos: true,
    },
  };
}

const Storage = {
  /**
   * Carga el estado desde LocalStorage. Si no existe o está corrupto,
   * devuelve null para que el llamante cree uno nuevo.
   */
  cargar() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const estado = JSON.parse(raw);
      if (!estado || estado.version !== VERSION) return null;
      const puntosActualizados = aplicarPuntosBaseSiCompeticionVacia(estado);
      const tiemposActualizados = migrarTiemposVictoria(estado);
      if (puntosActualizados || tiemposActualizados) Storage.guardar(estado);
      return estado;
    } catch (e) {
      console.warn("[Storage] Error al leer LocalStorage:", e);
      return null;
    }
  },

  /**
   * Guarda el estado completo en LocalStorage.
   */
  guardar(estado) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
      return true;
    } catch (e) {
      console.warn("[Storage] No se pudo guardar en LocalStorage:", e);
      return false;
    }
  },

  /**
   * Reinicia el estado borrando LocalStorage.
   */
  reiniciar() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      console.warn("[Storage] No se pudo reiniciar LocalStorage:", e);
    }
  },

  asignarPuntosBase(municipios) {
    asignarPuntosBase(municipios);
  },
};

window.Storage = Storage;
window.estadoInicial = estadoInicial;
window.STORAGE_KEY = STORAGE_KEY;
