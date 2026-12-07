const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadCompetitionScripts(initialStorage = null) {
  let storedValue = initialStorage == null ? null : JSON.stringify(initialStorage);
  const localStorage = {
    getItem() {
      return storedValue;
    },
    setItem(key, value) {
      storedValue = value;
    },
    removeItem() {
      storedValue = null;
    },
    get storedValue() {
      return storedValue;
    },
  };
  const context = vm.createContext({ window: {}, localStorage, console });

  for (const file of ["storage.js", "league.js"]) {
    vm.runInContext(
      fs.readFileSync(path.join(__dirname, "..", "js", file), "utf8"),
      context,
      { filename: file }
    );
  }

  return { window: context.window, localStorage };
}

function createMunicipios(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    name: `Municipio ${String(index + 1).padStart(2, "0")}`,
    province: "Prueba",
    autonomousCommunity: "Prueba",
    population: 1000,
    surface: 10,
  }));
}

test("the top ten start with ten points and a zero-point winner rises to eleventh", () => {
  const { window } = loadCompetitionScripts();
  const state = window.estadoInicial(createMunicipios(20), {});
  const before = window.obtenerClasificacion(state.municipios);
  const winner = state.municipios.find(municipio => municipio.id === 15);
  const loser = state.municipios.find(municipio => municipio.id === 20);

  assert.equal(state.municipios.filter(municipio => municipio.puntos === 10).length, 10);
  assert.equal(
    Array.from(state.municipios.filter(municipio => municipio.puntos === 10), municipio => municipio.id)
      .sort((a, b) => a - b)
      .join(","),
    "1,2,3,4,5,6,7,8,9,10"
  );
  assert.equal(winner.puntos, 0);
  assert.equal(before.find(municipio => municipio.id === winner.id).posicion, 15);

  window.actualizarClasificacion(state, {
    municipioA: { id: winner.id },
    municipioB: { id: loser.id },
    ganador: "A",
    duracion: 18.6,
  });

  const after = window.obtenerClasificacion(state.municipios);
  assert.equal(winner.puntos, 3);
  assert.equal(after.find(municipio => municipio.id === winner.id).posicion, 11);
  assert.equal(after.find(municipio => municipio.id === winner.id).tiempoMedioVictoria, 18.6);

  window.actualizarClasificacion(state, {
    municipioA: { id: winner.id },
    municipioB: { id: loser.id },
    ganador: "A",
    duracion: 21.4,
  });
  const afterSecondWin = window.obtenerClasificacion(state.municipios);
  assert.equal(winner.puntos, 6);
  assert.equal(afterSecondWin.find(municipio => municipio.id === winner.id).tiempoMedioVictoria, 20);
});

test("an untouched saved competition gets the baseline without changing played results", () => {
  const { window, localStorage } = loadCompetitionScripts();
  const municipalities = createMunicipios(20).map(municipio => ({
    id: municipio.id,
    nombre: municipio.name,
    provincia: municipio.province,
    comunidad: municipio.autonomousCommunity,
    puntos: 0,
    victorias: 0,
    empates: 0,
    derrotas: 0,
    partidosJugados: 0,
  }));
  const emptyState = {
    version: 3,
    partidosTotales: 0,
    municipios: municipalities,
    historial: [],
  };
  localStorage.setItem("espanaenguerra_v3", JSON.stringify(emptyState));

  const loaded = window.Storage.cargar();
  assert.equal(loaded.municipios.filter(municipio => municipio.puntos === 10).length, 10);
  assert.equal(JSON.parse(localStorage.storedValue).municipios[0].puntos, 10);

  loaded.partidosTotales = 1;
  loaded.historial.push({});
  loaded.municipios[0].puntos = 23;
  localStorage.setItem("espanaenguerra_v3", JSON.stringify(loaded));

  assert.equal(window.Storage.cargar().municipios[0].puntos, 23);
});

test("legacy victory times are recovered from the saved battle history", () => {
  const { window, localStorage } = loadCompetitionScripts();
  const state = window.estadoInicial(createMunicipios(2), {});
  const [winner, loser] = state.municipios;
  winner.victorias = 2;
  winner.partidosJugados = 2;
  loser.derrotas = 2;
  loser.partidosJugados = 2;
  state.partidosTotales = 2;
  state.historial = [
    { ganador: "A", duracion: 12.4, municipioA: { id: winner.id }, municipioB: { id: loser.id } },
    { ganador: "A", duracion: 20.2, municipioA: { id: winner.id }, municipioB: { id: loser.id } },
  ];
  state.municipios.forEach(municipio => {
    delete municipio.tiempoVictoriasTotal;
    delete municipio.victoriasConTiempo;
  });
  localStorage.setItem("espanaenguerra_v3", JSON.stringify(state));

  const loaded = window.Storage.cargar();
  const clasificado = window.obtenerClasificacion(loaded.municipios)
    .find(municipio => municipio.id === winner.id);

  assert.equal(clasificado.tiempoMedioVictoria, 16.3);
  assert.equal(loaded.municipios[0].victoriasConTiempo, 2);
});

test("points tie is broken by lower average victory time before other tie-breakers", () => {
  const { window } = loadCompetitionScripts();
  const municipios = [
    {
      id: 1,
      nombre: "Victoria lenta",
      puntos: 3,
      victorias: 1,
      derrotas: 0,
      tiempoVictoriasTotal: 30,
      victoriasConTiempo: 1,
    },
    {
      id: 2,
      nombre: "Victoria rápida",
      puntos: 3,
      victorias: 1,
      derrotas: 1,
      tiempoVictoriasTotal: 20,
      victoriasConTiempo: 1,
    },
  ];

  const ranking = window.obtenerClasificacion(municipios);

  assert.equal(ranking[0].id, 2);
  assert.equal(ranking[0].tiempoMedioVictoria, 20);
  assert.equal(ranking[1].tiempoMedioVictoria, 30);
});
