// ============================================================
// ESPAÑA EN GUERRA — Rangos territoriales para filtros y datos heredados
// ============================================================

/**
 * Calcula los mínimos y máximos de población y superficie del conjunto.
 */
function calcularRangos(municipios) {
  const poblaciones = municipios.map(m => m.population || 0).filter(v => v > 0);
  const superficies = municipios.map(m => m.surface || 0).filter(v => v > 0);

  return {
    pobMin: poblaciones.length ? Math.min(...poblaciones) : 1,
    pobMax: poblaciones.length ? Math.max(...poblaciones) : 1,
    supMin: superficies.length ? Math.min(...superficies) : 1,
    supMax: superficies.length ? Math.max(...superficies) : 1,
  };
}

window.calcularRangos = calcularRangos;
