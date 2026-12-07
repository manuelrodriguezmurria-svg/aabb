// ============================================================
// ESPAÑA EN GUERRA — Selección de enfrentamientos
// ============================================================

/**
 * Selecciona dos municipios distintos al azar de una lista,
 * evitando repetir el último enfrentamiento si se indica.
 *
 * @param {Array} municipios - Lista de municipios disponibles
 * @param {object} ultimaBatalla - Última batalla (con ids de los participantes)
 * @param {boolean} evitarRepetidos
 * @returns {Array<[municipio, municipio]>|null}
 */
function seleccionarAleatorios(municipios, ultimaBatalla, evitarRepetidos = true) {
  if (!municipios || municipios.length < 2) return null;

  const indices = municipios.map((_, i) => i);
  // Mezcla Fisher-Yates simple
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  let a = municipios[indices[0]];
  let b = municipios[indices[1]];

  if (evitarRepetidos && ultimaBatalla) {
    const idsUlt = new Set([
      ultimaBatalla.municipioA?.id,
      ultimaBatalla.municipioB?.id,
    ]);
    const mismoPar = idsUlt.has(a.id) && idsUlt.has(b.id);

    if (mismoPar && municipios.length > 2) {
      const alternativas = municipios.filter(m => m.id !== a.id && m.id !== b.id);
      if (alternativas.length > 0) {
        b = alternativas[Math.floor(Math.random() * alternativas.length)];
      }
    }
  }

  return [a, b];
}

/**
 * Filtra municipios por comunidad autónoma.
 */
function filtrarPorComunidad(municipios, comunidad) {
  return municipios.filter(m => m.autonomousCommunity === comunidad);
}

/**
 * Filtra municipios por provincia.
 */
function filtrarPorProvincia(municipios, provincia) {
  return municipios.filter(m => m.province === provincia);
}

/**
 * Divide municipios en "pequeños" (< umbral población) y "grandes" (>= umbral).
 * Para la batalla especial pequeño vs grande.
 */
function separarPorTamano(municipios, umbralPoblacion = 50000) {
  const pequenos = municipios.filter(m => (m.population || 0) < umbralPoblacion);
  const grandes = municipios.filter(m => (m.population || 0) >= umbralPoblacion);
  return { pequenos, grandes };
}

window.seleccionarAleatorios = seleccionarAleatorios;
window.filtrarPorComunidad = filtrarPorComunidad;
window.filtrarPorProvincia = filtrarPorProvincia;
window.separarPorTamano = separarPorTamano;
