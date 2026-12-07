// ============================================================
// ESPAÑA EN GUERRA — Aplicación principal
// ============================================================

(function () {
  "use strict";

  const BATALLAS_POR_EPISODIO = 3;

  // Estado de la competición
  let estado = null;
  let municipiosBase = []; // municipios con datos base (población, superficie)
  let rangos = null; // rangos para normalización logarítmica
  let batallaActual = null; // batalla en pantalla (con datos de poder generados)
  let activeBattleController = null;
  let activeRouletteController = null;
  let activeBattleToken = 0;

  // ----------------------------------------------------------
  // Inicialización
  // ----------------------------------------------------------
  function iniciar() {
    // Intentar cargar estado persistido
    const guardado = Storage.cargar();

    if (guardado) {
      estado = guardado;
      const datosActualizados = sincronizarDatosMuestra(estado, true);
      const progresoGuardado = Number(estado.batallaEnEpisodio);
      estado.batallaEnEpisodio = Number.isInteger(progresoGuardado) &&
        progresoGuardado >= 0 && progresoGuardado <= BATALLAS_POR_EPISODIO
        ? progresoGuardado
        : 1;
      if (typeof estado.pantallaBatallaLimpiada !== "boolean") {
        estado.pantallaBatallaLimpiada = false;
      }
      rangos = calcularRangosDesdeMunicipios(estado.municipios);
      estado.rangos = rangos;
      // Reconstruir lista base a partir de los municipios guardados
      municipiosBase = estado.municipios.map(m => ({
        id: m.id,
        name: m.nombre,
        province: m.provincia,
        autonomousCommunity: m.comunidad,
        population: Number(m.poblacion) || 0,
        surface: Number(m.superficie) || 0,
        populationYear: m.populationYear,
        populationSource: m.populationSource,
        surfaceSource: m.surfaceSource,
        image: m.image,
        imageCredit: m.imageCredit,
        imageLicense: m.imageLicense,
        imageSource: m.imageSource,
        provisional: m.provisional,
      }));
      if (datosActualizados) Storage.guardar(estado);
    } else {
      // Primera ejecución: usar muestra y calcular rangos
      municipiosBase = window.MUNICIPIOS_MUESTRA;
      rangos = window.calcularRangos(municipiosBase);
      estado = window.estadoInicial(municipiosBase, rangos);
      Storage.guardar(estado);
    }

    // Configurar UI de filtros territoriales
    UI.renderFiltrosTerritoriales(municipiosBase);
    actualizarResumenMunicipios();

    // Configurar listeners
    configurarListeners();
    actualizarControlSonidos(window.Sonidos.activados());

    // Arrancar en pantalla de batalla
    UI.mostrarSeccion("batalla");

    // Mostrar el último resultado guardado; la primera batalla se inicia manualmente.
    if (estado.ultimaBatalla && !estado.pantallaBatallaLimpiada) {
      renderPantallaBatalla(estado.ultimaBatalla, false);
      batallaActual = estado.ultimaBatalla;
    } else {
      UI.limpiarPantallaBatalla();
      if (!estado.pantallaBatallaLimpiada) {
        UI.renderCabeceraBatalla(
          estado.episodio,
          estado.batallaEnEpisodio || 1,
          BATALLAS_POR_EPISODIO
        );
      }
    }
  }

  function calcularRangosDesdeMunicipios(municipios) {
    return window.calcularRangos(municipios.map(m => ({
      population: m.poblacion,
      surface: m.superficie,
    })));
  }

  function actualizarResumenMunicipios() {
    const resumen = document.getElementById("resumen-municipios");
    if (!resumen) return;
    const pequenos = municipiosBase.filter(m => Number(m.population) < 20000).length;
    resumen.textContent = `${municipiosBase.length} municipios; ${pequenos} con menos de 20.000 habitantes.`;
  }

  function claveMunicipio(nombre) {
    return String(nombre || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("es")
      .trim();
  }

  function sincronizarDatosMuestra(estadoGuardado, agregarFaltantes = false) {
    const muestraPorNombre = new Map(
      window.MUNICIPIOS_MUESTRA.map(m => [claveMunicipio(m.name), m])
    );
    let cambiado = false;

    const copiarDatosOficiales = (registro, municipio) => {
      const datos = {
        id: municipio.id,
        nombre: municipio.name,
        provincia: municipio.province,
        comunidad: municipio.autonomousCommunity,
        poblacion: municipio.population,
        superficie: municipio.surface,
        populationYear: municipio.populationYear,
        populationSource: municipio.populationSource,
        surfaceSource: municipio.surfaceSource,
        image: municipio.image,
        imageCredit: municipio.imageCredit,
        imageLicense: municipio.imageLicense,
        imageSource: municipio.imageSource,
        provisional: false,
      };

      Object.keys(datos).forEach(clave => {
        if (registro[clave] !== datos[clave]) {
          registro[clave] = datos[clave];
          cambiado = true;
        }
      });
    };

    const registrosGuardados = estadoGuardado.municipios || [];
    window.MUNICIPIOS_MUESTRA.forEach(municipio => {
      const clave = claveMunicipio(municipio.name);
      const registro = registrosGuardados.find(
        guardado => claveMunicipio(guardado.nombre) === clave
      );
      if (registro) {
        copiarDatosOficiales(registro, municipio);
      } else if (agregarFaltantes) {
        registrosGuardados.push({
          id: municipio.id,
          nombre: municipio.name,
          provincia: municipio.province,
          comunidad: municipio.autonomousCommunity,
          poblacion: municipio.population,
          superficie: municipio.surface,
          populationYear: municipio.populationYear,
          populationSource: municipio.populationSource,
          surfaceSource: municipio.surfaceSource,
          image: municipio.image,
          imageCredit: municipio.imageCredit,
          imageLicense: municipio.imageLicense,
          imageSource: municipio.imageSource,
          provisional: false,
          partidosJugados: 0,
          victorias: 0,
          empates: 0,
          derrotas: 0,
          puntos: 0,
          tiempoVictoriasTotal: 0,
          victoriasConTiempo: 0,
        });
        cambiado = true;
      }
    });
    estadoGuardado.municipios = registrosGuardados;

    const actualizarBatalla = batalla => {
      if (!batalla) return;
      ["municipioA", "municipioB"].forEach(lado => {
        const registro = batalla[lado];
        if (!registro) return;
        const municipio = muestraPorNombre.get(claveMunicipio(registro.nombre));
        if (municipio) copiarDatosOficiales(registro, municipio);
      });
    };

    (estadoGuardado.historial || []).forEach(actualizarBatalla);
    actualizarBatalla(estadoGuardado.ultimaBatalla);
    return cambiado;
  }

  function actualizarControlBatalla(enCurso) {
    const boton = document.getElementById("btn-iniciar");
    if (!boton) return;

    boton.disabled = enCurso;
    boton.setAttribute("aria-busy", String(enCurso));
    boton.setAttribute("aria-label", enCurso ? "Sorteando batalla" : "Iniciar nueva batalla");
  }

  function anunciarEstadoBatalla(texto) {
    const elemento = document.getElementById("arena-evento");
    if (!elemento) return;

    elemento.textContent = texto;
  }

  function cancelarBatallaEnCurso() {
    if (!activeBattleController && !activeRouletteController) return;
    activeBattleToken += 1;
    if (activeRouletteController) {
      activeRouletteController.cancel();
      activeRouletteController = null;
    }
    if (activeBattleController) {
      activeBattleController.cancel();
      activeBattleController = null;
    }
    actualizarControlBatalla(false);
  }

  // ----------------------------------------------------------
  // Generación de batalla
  // ----------------------------------------------------------
  function generarBatalla(tipo) {
    let munA, munB;
    const numeroBatallaEpisodio = estado.batallaEnEpisodio || 1;

    switch (tipo) {
      case "aleatoria": {
        const par = window.seleccionarAleatorios(
          municipiosBase,
          estado.ultimaBatalla,
          estado.configuracion.evitarRepetidosConsecutivos
        );
        if (par) {
          munA = par[0];
          munB = par[1];
        }
        break;
      }
      case "comunidad": {
        const comunidades = [...new Set(municipiosBase.map(m => m.autonomousCommunity))];
        const comunidad = comunidades[Math.floor(Math.random() * comunidades.length)];
        const miembros = municipiosBase.filter(m => m.autonomousCommunity === comunidad);
        const candidatos = miembros.length < 2 ? municipiosBase : miembros;
        const par = window.seleccionarAleatorios(
          candidatos,
          estado.ultimaBatalla,
          estado.configuracion.evitarRepetidosConsecutivos
        );
        if (par) [munA, munB] = par;
        break;
      }
      case "provincia": {
        const provincias = [...new Set(municipiosBase.map(m => m.province))];
        const provincia = provincias[Math.floor(Math.random() * provincias.length)];
        const miembros = municipiosBase.filter(m => m.province === provincia);
        const candidatos = miembros.length < 2 ? municipiosBase : miembros;
        const par = window.seleccionarAleatorios(
          candidatos,
          estado.ultimaBatalla,
          estado.configuracion.evitarRepetidosConsecutivos
        );
        if (par) [munA, munB] = par;
        break;
      }
      case "especial": {
        const { pequenos, grandes } = window.separarPorTamano(municipiosBase, 50000);
        if (pequenos.length === 0 || grandes.length === 0) {
          const par = window.seleccionarAleatorios(
            municipiosBase,
            estado.ultimaBatalla,
            estado.configuracion.evitarRepetidosConsecutivos
          );
          if (par) [munA, munB] = par;
        } else {
          munA = pequenos[Math.floor(Math.random() * pequenos.length)];
          munB = grandes[Math.floor(Math.random() * grandes.length)];
          const anteriorA = estado.ultimaBatalla && estado.ultimaBatalla.municipioA &&
            estado.ultimaBatalla.municipioA.id;
          const anteriorB = estado.ultimaBatalla && estado.ultimaBatalla.municipioB &&
            estado.ultimaBatalla.municipioB.id;
          const mismaPareja =
            (munA.id === anteriorA && munB.id === anteriorB) ||
            (munA.id === anteriorB && munB.id === anteriorA);

          if (estado.configuracion.evitarRepetidosConsecutivos && mismaPareja) {
            const alternativasGrandes = grandes.filter(m => m.id !== munA.id && m.id !== munB.id);
            if (alternativasGrandes.length > 0) {
              munB = alternativasGrandes[Math.floor(Math.random() * alternativasGrandes.length)];
            } else {
              const alternativasPequenas = pequenos.filter(m => m.id !== munA.id && m.id !== munB.id);
              if (alternativasPequenas.length > 0) {
                munA = alternativasPequenas[Math.floor(Math.random() * alternativasPequenas.length)];
              }
            }
          }
        }
        break;
      }
      case "manual": {
        if (batallaActual && batallaActual.municipioA && batallaActual.municipioB) {
          munA = municipiosBase.find(m => m.id === batallaActual.municipioA.id);
          munB = municipiosBase.find(m => m.id === batallaActual.municipioB.id);
          if (!munA || !munB) {
            const par = window.seleccionarAleatorios(municipiosBase, estado.ultimaBatalla, true);
            munA = par[0]; munB = par[1];
          }
        } else {
          const par = window.seleccionarAleatorios(municipiosBase, estado.ultimaBatalla, true);
          munA = par[0]; munB = par[1];
        }
        break;
      }
      default: {
        const par = window.seleccionarAleatorios(
          municipiosBase,
          estado.ultimaBatalla,
          estado.configuracion.evitarRepetidosConsecutivos
        );
        if (!par) { munA = null; munB = null; }
        else { munA = par[0]; munB = par[1]; }
      }
    }

    if (!munA || !munB) {
      anunciarEstadoBatalla("No hay suficientes municipios para iniciar una batalla.");
      return false;
    }

    const semilla = generarSemillaBatalla();
    const batalla = {
      id: `b_${Date.now()}_${semilla}`,
      episodio: estado.episodio,
      numeroBatallaEpisodio: numeroBatallaEpisodio,
      tipo: tipo,
      fecha: new Date().toISOString(),
      semilla,
      sistema: "fisico-v5",
      municipioA: registroMunicipioBatalla(munA),
      municipioB: registroMunicipioBatalla(munB),
    };

    estado.pantallaBatallaLimpiada = false;
    batallaActual = batalla;
    try {
      iniciarRuletaMunicipios(batalla);
    } catch (error) {
      console.error("[Sorteo] No se pudo iniciar la ruleta de municipios:", error);
      window.BattleView.clear();
      anunciarEstadoBatalla("No se pudo completar el sorteo. Puedes intentarlo de nuevo.");
      return false;
    }
    return true;
  }

  function iniciarRuletaMunicipios(batalla) {
    const participantes = [
      municipioParaBatallaUI(batalla.municipioA),
      municipioParaBatallaUI(batalla.municipioB),
    ];
    const nombresFinales = participantes.map(participante => ({ name: participante.name }));
    const duracionRuleta = 2800;
    window.BattleView.prepareRoulette();

    const fijarMunicipios = () => {
      window.BattleView.updateRouletteNames(nombresFinales);
      window.Sonidos.fijarRuleta("municipios");
      window.BattleView.fixRoulette(participantes);
      renderPantallaBatalla(batalla, true);
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      fijarMunicipios();
      return;
    }

    const controlador = {
      timeout: null,
      cancel() {
        if (this.timeout !== null) clearTimeout(this.timeout);
      },
    };
    const inicio = performance.now();
    activeRouletteController = controlador;

    const girar = () => {
      if (activeRouletteController !== controlador) return;
      try {
        const progreso = Math.min((performance.now() - inicio) / duracionRuleta, 1);
        if (progreso >= 1) {
          activeRouletteController = null;
          fijarMunicipios();
          return;
        }

        const primerMunicipio = municipiosBase[Math.floor(Math.random() * municipiosBase.length)];
        const candidatosSegundo = municipiosBase.filter(municipio => municipio.id !== primerMunicipio.id);
        const segundoMunicipio = candidatosSegundo[Math.floor(Math.random() * candidatosSegundo.length)];
        const intervalo = 50 + progreso * progreso * 320;
        window.BattleView.updateRouletteNames([
          { name: primerMunicipio.name },
          { name: segundoMunicipio.name },
        ]);
        window.Sonidos.pasoRuleta("municipios", intervalo);
        controlador.timeout = setTimeout(girar, intervalo);
      } catch (error) {
        activeRouletteController = null;
        controlador.cancel();
        console.error("[Sorteo] Falló la ruleta de municipios:", error);
        window.BattleView.clear();
        anunciarEstadoBatalla("No se pudo completar el sorteo. Puedes intentarlo de nuevo.");
        actualizarControlBatalla(false);
      }
    };

    girar();
  }

  function generarSemillaBatalla() {
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const semilla = new Uint32Array(1);
      window.crypto.getRandomValues(semilla);
      return semilla[0];
    }
    return (Date.now() ^ Math.floor(Math.random() * 0xFFFFFFFF)) >>> 0;
  }

  function registroMunicipioBatalla(municipio) {
    return {
      id: municipio.id,
      nombre: municipio.name,
      provincia: municipio.province,
      comunidad: municipio.autonomousCommunity,
      poblacion: municipio.population,
      superficie: municipio.surface,
      populationYear: municipio.populationYear,
      populationSource: municipio.populationSource,
      surfaceSource: municipio.surfaceSource,
      image: municipio.image,
      imageCredit: municipio.imageCredit,
      imageLicense: municipio.imageLicense,
      imageSource: municipio.imageSource,
      provisional: municipio.provisional,
    };
  }

  function municipioParaBatallaUI(municipio) {
    return {
      name: municipio.nombre,
      province: municipio.provincia,
      autonomousCommunity: municipio.comunidad,
      image: municipio.image,
    };
  }

  // ----------------------------------------------------------
  // Simulación y render de la batalla física
  // ----------------------------------------------------------
  function renderPantallaBatalla(batalla, animar = true) {
    const participantes = [
      municipioParaBatallaUI(batalla.municipioA),
      municipioParaBatallaUI(batalla.municipioB),
    ];

    if (!animar) {
      if (!estado.pantallaBatallaLimpiada) {
        UI.renderCabeceraBatalla(estado.episodio, estado.batallaEnEpisodio, BATALLAS_POR_EPISODIO);
      }
      if (batalla.sistema === "fisico-v5" && Number.isInteger(batalla.semilla)) {
        const estadoSimulacion = window.BattleSimulation.create(batalla.semilla);
        const resultado = estadoSimulacion.runToEnd();
        if (resultado.winner !== batalla.ganador) {
          console.warn("[Batalla] No se pudo reproducir exactamente el resultado guardado.");
          window.BattleView.showLegacyBattle(batalla, participantes);
        } else {
          window.BattleView.renderResult(estadoSimulacion.state, participantes, batalla);
        }
      } else {
        window.BattleView.showLegacyBattle(batalla, participantes);
      }
      actualizarControlBatalla(false);
      return;
    }

    UI.renderCabeceraBatalla(
      batalla.episodio,
      batalla.numeroBatallaEpisodio || estado.batallaEnEpisodio,
      BATALLAS_POR_EPISODIO
    );
    actualizarControlBatalla(true);
    const simulacion = window.BattleSimulation.create(batalla.semilla);
    const participantesDatos = [participantes[0], participantes[1]];
    const token = ++activeBattleToken;
    activeBattleController = window.BattleView.run(simulacion, participantesDatos, {
      onFightStart() {
        window.Sonidos.reproducir("lucha");
      },
      onEvent(event) {
        if (event.type === "heal") window.Sonidos.reproducir("curacion");
        else if (event.type === "boost") window.Sonidos.reproducir("aceleracion");
        else if (
          event.type === "spike" ||
          event.type === "blade" ||
          (event.type === "collision" && event.side === "A")
        ) {
          window.Sonidos.reproducir("impacto");
        }
      },
    });

    activeBattleController.promise.then(resultado => {
      if (resultado.cancelled || token !== activeBattleToken) return;
      activeBattleController = null;
      completarBatalla(batalla, simulacion, resultado, participantesDatos);
    }).catch(error => {
      if (token !== activeBattleToken) return;
      activeBattleController = null;
      console.error("[Batalla] No se pudo completar la simulación:", error);
      anunciarEstadoBatalla("La simulación falló. Puedes iniciar otra batalla.");
      actualizarControlBatalla(false);
    });
  }

  function completarBatalla(batalla, simulacion, resultado, participantes) {
    const [vidaA, vidaB] = simulacion.state.bodies.map(body => body.hp);
    batalla.ganador = resultado.winner;
    batalla.duracion = Math.round(resultado.duration * 10) / 10;
    batalla.vidaFinalA = vidaA;
    batalla.vidaFinalB = vidaB;
    batalla.motivoFinal = resultado.reason;

    const rankingAnterior = window.obtenerClasificacion(estado.municipios);
    const ganadorId = batalla.ganador === "A"
      ? batalla.municipioA.id
      : batalla.ganador === "B"
        ? batalla.municipioB.id
        : null;
    const posicionAnterior = ganadorId == null
      ? null
      : rankingAnterior.find(m => String(m.id) === String(ganadorId))?.posicion ?? null;

    window.actualizarClasificacion(estado, batalla);
    const rankingActual = window.obtenerClasificacion(estado.municipios);
    estado.historial.push(batalla);
    estado.ultimaBatalla = batalla;
    estado.partidosTotales += 1;

    if (batalla.numeroBatallaEpisodio === BATALLAS_POR_EPISODIO) {
      estado.episodio += 1;
      estado.batallaEnEpisodio = 1;
    } else {
      estado.batallaEnEpisodio = batalla.numeroBatallaEpisodio + 1;
    }

    const guardado = Storage.guardar(estado);
    batallaActual = batalla;
    window.BattleView.renderResult(simulacion.state, participantes, batalla);
    if (!guardado) {
      anunciarEstadoBatalla("Batalla terminada, pero no se pudo guardar el resultado.");
      console.error("[Batalla] El resultado no se pudo guardar en el almacenamiento local.");
    }
    window.Sonidos.finalizarSorteo(batalla.ganador);
    UI.renderCabeceraBatalla(estado.episodio, estado.batallaEnEpisodio, BATALLAS_POR_EPISODIO);
    actualizarControlBatalla(false);
    if (document.getElementById("sec-clasificacion").classList.contains("active")) {
      renderClasificacion();
    }
    UI.mostrarTransicionClasificacion(rankingActual, ganadorId, posicionAnterior);
  }

  // ----------------------------------------------------------
  // Pantalla de clasificación
  // ----------------------------------------------------------
  function renderClasificacion() {
    const header = document.querySelector("#sec-clasificacion .seccion-header");
    const scope = document.querySelector("#sec-clasificacion .filtro.active").dataset.scope;

    // Eliminar selects previos de filtro territorial
    const prev = document.getElementById("filtros-territoriales-clasif");
    if (prev) prev.remove();

    let lista = window.obtenerClasificacion(estado.municipios);
    let filtroCampo = null;
    let filtroValor = "todos";

    if (scope === "comunidad" || scope === "provincia") {
      const campo = scope === "comunidad" ? "comunidad" : "provincia";
      filtroCampo = campo;

      const valores = [...new Set(municipiosBase.map(m => m[campo]))].sort();
      const select = document.createElement("select");
      select.id = "filtro-territorial-clasif";
      select.style = "margin-left:12px;padding:6px 10px;border-radius:6px;background:var(--panel);border:1px solid var(--border);color:var(--text);font-size:0.85rem;";
      select.innerHTML = '<option value="todos">Todos</option>' +
        valores.map(v => '<option value="' + v + '">' + v + '</option>').join("");

      const contenedor = document.createElement("div");
      contenedor.id = "filtros-territoriales-clasif";
      contenedor.style = "display:inline-flex;align-items:center;gap:8px;";
      contenedor.appendChild(select);
      header.appendChild(contenedor);

      select.addEventListener("change", () => {
        filtroValor = select.value;
        renderClasificacion();
      });
    }

    if (filtroCampo && filtroValor && filtroValor !== "todos") {
      lista = window.filtrarClasificacion(lista, filtroCampo, filtroValor);
    }

    UI.renderClasificacion(lista, "clasificacion-contenido", "Clasificación");
  }

  // ----------------------------------------------------------
  // Pantalla de municipios (listado + búsqueda)
  // ----------------------------------------------------------
  function renderMunicipios() {
    const nombre = document.getElementById("buscador-municipios").value;
    const comunidad = document.getElementById("filtro-comunidad").value;
    const provincia = document.getElementById("filtro-provincia").value;

    // Enriquecer municipiosBase con datos de liga (partidos, puntos, etc.)
    const conLiga = municipiosBase.map(m => {
      const estadoM = estado.municipios.find(em => em.id === m.id) || {};
      return {
        nombre: m.name,
        provincia: m.province,
        comunidad: m.autonomousCommunity,
        poblacion: m.population,
        superficie: m.surface,
        provisional: m.provisional,
        partidosJugados: estadoM.partidosJugados || 0,
        victorias: estadoM.victorias || 0,
        empates: estadoM.empates || 0,
        derrotas: estadoM.derrotas || 0,
        puntos: estadoM.puntos || 0,
      };
    });

    UI.renderListaMunicipios(
      conLiga,
      "municipios-contenido",
      nombre,
      comunidad,
      provincia
    );
  }

  // ----------------------------------------------------------
  // Pantalla de historial
  // ----------------------------------------------------------
  function renderHistorial() {
    UI.renderHistorial(estado.historial, "historial-contenido");
  }

  // ----------------------------------------------------------
  // Pantalla de estadísticas
  // ----------------------------------------------------------
  function renderEstadisticas() {
    const stats = window.estadisticasGlobales(estado);
    UI.renderEstadisticas(stats, "estadisticas-contenido");
  }

  // ----------------------------------------------------------
  // Configuración
  // ----------------------------------------------------------
  function renderConfiguracion() {
    const inputEpisodio = document.getElementById("input-episodio");
    if (inputEpisodio) inputEpisodio.value = estado.episodio;
    actualizarControlModoGrabacion(document.body.classList.contains("modo-grabacion"));
    actualizarControlSonidos(window.Sonidos.activados());
  }

  function actualizarControlSonidos(activados) {
    const boton = document.getElementById("btn-sonidos");
    if (!boton) return;

    boton.setAttribute("aria-pressed", String(activados));
    boton.textContent = activados ? "Desactivar efectos de sonido" : "Activar efectos de sonido";
  }

  function actualizarControlModoGrabacion(activado) {
    const boton = document.getElementById("btn-modo-grabacion");
    if (!boton) return;

    boton.setAttribute("aria-pressed", String(activado));
    boton.textContent = activado
      ? "Salir del modo de grabación 9:16"
      : "Activar modo de grabación 9:16";
  }

  // ----------------------------------------------------------
  // Listeners
  // ----------------------------------------------------------
  function configurarListeners() {
    window.addEventListener("pagehide", cancelarBatallaEnCurso);

    document.addEventListener("click", (evento) => {
      const boton = evento.target.closest("button");
      if (!boton || boton.disabled || boton.id === "btn-iniciar") return;
      window.Sonidos.reproducir(boton.classList.contains("nav-btn") ? "navegacion" : "boton");
    }, true);

    const popupClasificacion = document.getElementById("popup-clasificacion");
    const cerrarPopupClasificacion = document.getElementById("btn-cerrar-popup-clasificacion");
    if (popupClasificacion && cerrarPopupClasificacion) {
      cerrarPopupClasificacion.addEventListener("click", () => popupClasificacion.close());
    }

    // Navegación
    document.querySelectorAll(".nav-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const seccion = btn.dataset.section;
        UI.mostrarSeccion(seccion);

        // Renderizar según sección
        if (seccion === "clasificacion") renderClasificacion();
        if (seccion === "municipios") renderMunicipios();
        if (seccion === "historial") renderHistorial();
        if (seccion === "estadisticas") renderEstadisticas();
        if (seccion === "configuracion") renderConfiguracion();
      });
    });

    const btnModoGrabacion = document.getElementById("btn-modo-grabacion");
    if (btnModoGrabacion) {
      btnModoGrabacion.addEventListener("click", () => {
        const activado = !document.body.classList.contains("modo-grabacion");
        document.body.classList.toggle("modo-grabacion", activado);
        actualizarControlModoGrabacion(activado);
        UI.mostrarSeccion("batalla");
      });
    }

    const btnSonidos = document.getElementById("btn-sonidos");
    if (btnSonidos) {
      btnSonidos.addEventListener("click", () => {
        actualizarControlSonidos(window.Sonidos.alternar());
      });
    }

    const btnGuardarEpisodio = document.getElementById("btn-guardar-episodio");
    if (btnGuardarEpisodio) {
      btnGuardarEpisodio.addEventListener("click", () => {
        const inputEpisodio = document.getElementById("input-episodio");
        const episodio = inputEpisodio ? Number(inputEpisodio.value) : NaN;
        if (!Number.isSafeInteger(episodio) || episodio < 1) {
          UI.mostrarEstado("El episodio debe ser un número entero mayor que cero.", "error");
          return;
        }

        const episodioAnterior = estado.episodio;
        estado.episodio = episodio;
        if (!Storage.guardar(estado)) {
          estado.episodio = episodioAnterior;
          if (inputEpisodio) inputEpisodio.value = episodioAnterior;
          UI.mostrarEstado("No se pudo guardar el episodio.", "error");
          return;
        }

        if (!estado.pantallaBatallaLimpiada) {
          UI.renderCabeceraBatalla(estado.episodio, estado.batallaEnEpisodio, BATALLAS_POR_EPISODIO);
        }
        UI.mostrarEstado(
          `Episodio ${episodio} guardado para la próxima batalla. Se conserva el progreso ${estado.batallaEnEpisodio}/${BATALLAS_POR_EPISODIO}.`,
          "ok"
        );
      });
    }

    const btnLimpiarPantallaBatalla = document.getElementById("btn-limpiar-pantalla-batalla");
    if (btnLimpiarPantallaBatalla) {
      btnLimpiarPantallaBatalla.addEventListener("click", () => {
        const botonBatalla = document.getElementById("btn-iniciar");
        if (botonBatalla && botonBatalla.disabled) {
          UI.mostrarEstado("Espera a que termine la batalla antes de limpiar la pantalla.", "error");
          return;
        }

        const pantallaYaLimpiada = estado.pantallaBatallaLimpiada;
        const progresoAnterior = estado.batallaEnEpisodio;
        estado.pantallaBatallaLimpiada = true;
        estado.batallaEnEpisodio = 0;
        if (!Storage.guardar(estado)) {
          estado.pantallaBatallaLimpiada = pantallaYaLimpiada;
          estado.batallaEnEpisodio = progresoAnterior;
          UI.mostrarEstado("No se pudo guardar el cambio de pantalla.", "error");
          return;
        }

        batallaActual = null;
        UI.limpiarPantallaBatalla();
        actualizarControlBatalla(false);
        UI.mostrarEstado(
          "Pantalla limpiada y contador reiniciado a 0; la próxima batalla será 1/3. Se conservan el historial y la clasificación.",
          "ok"
        );
      });
    }

    // Nueva batalla (botón INICIAR)
    const btnIniciar = document.getElementById("btn-iniciar");
    if (btnIniciar) {
      btnIniciar.addEventListener("click", () => {
        if (activeBattleController) return;
        window.Sonidos.reproducir("inicio");
        actualizarControlBatalla(true);
        let batallaIniciada = false;
        try {
          batallaIniciada = generarBatalla("aleatoria");
        } finally {
          if (!batallaIniciada) actualizarControlBatalla(false);
        }
      });
    }

    // Menú desplegable de navegación
    const btnMenu = document.getElementById("btn-menu");
    const menuLista = document.getElementById("menu-lista");
    if (btnMenu && menuLista) {
      btnMenu.addEventListener("click", (e) => {
        e.stopPropagation();
        menuLista.classList.toggle("abierto");
      });
      document.addEventListener("click", (e) => {
        if (!menuLista.contains(e.target) && !btnMenu.contains(e.target)) {
          menuLista.classList.remove("abierto");
        }
      });
      menuLista.querySelectorAll(".nav-btn").forEach(b => {
        b.addEventListener("click", () => menuLista.classList.remove("abierto"));
      });
    }

    // Filtros clasificación (nacional / comunidad / provincia)
    document.getElementById("sec-clasificacion").addEventListener("click", (e) => {
      if (e.target.matches(".filtro")) {
        document.querySelectorAll("#sec-clasificacion .filtro").forEach(f => f.classList.remove("active"));
        e.target.classList.add("active");
        renderClasificacion();
      }
    });

    // Filtros municipios
    const buscador = document.getElementById("buscador-municipios");
    const filtroCom = document.getElementById("filtro-comunidad");
    const filtroProv = document.getElementById("filtro-provincia");

    [buscador, filtroCom, filtroProv].forEach(el => {
      el.addEventListener("input", renderMunicipios);
      el.addEventListener("change", renderMunicipios);
    });

    // Historial: limpiar
    document.getElementById("btn-limpiar-historial").addEventListener("click", () => {
      if (activeBattleController) {
        UI.mostrarEstado("Espera a que termine la batalla antes de limpiar el historial.", "error");
        return;
      }
      if (confirm("¿Borrar todo el historial de batallas? (se mantienen los puntos y la clasificación)")) {
        estado.historial = [];
        // Resetear contadores de liga de cada municipio
        estado.municipios.forEach(m => {
          m.partidosJugados = 0;
          m.victorias = 0;
          m.empates = 0;
          m.derrotas = 0;
          m.tiempoVictoriasTotal = 0;
          m.victoriasConTiempo = 0;
        });
        Storage.asignarPuntosBase(estado.municipios);
        estado.partidosTotales = 0;
        if (!Storage.guardar(estado)) {
          UI.mostrarEstado("No se pudo guardar el cambio en el historial.", "error");
          return;
        }
        renderHistorial();
        UI.mostrarEstado("Historial borrado.");
      }
    });

    // Configuración: exportar
    document.getElementById("btn-exportar").addEventListener("click", () => {
      const datos = JSON.stringify(estado, null, 2);
      const blob = new Blob([datos], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "espanaenguerra_export_" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById("btn-descargar-creditos").addEventListener("click", () => {
      const atribuciones = municipiosBase
        .filter(m => m.image && m.imageCredit && m.imageLicense && m.imageSource)
        .map(m => `${m.name}: ${m.imageCredit} (${m.imageLicense}) — ${m.imageSource}`)
        .join("\r\n");
      const blob = new Blob(["\uFEFF", atribuciones], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "creditos-imagenes-espana-en-guerra.txt";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      UI.mostrarEstado("Atribuciones descargadas para la descripción del vídeo.", "ok");
    });

    // Configuración: importar
    document.getElementById("btn-importar").addEventListener("click", () => {
      document.getElementById("input-importar").click();
    });
    document.getElementById("input-importar").addEventListener("change", (e) => {
      if (activeBattleController) {
        UI.mostrarEstado("Espera a que termine la batalla antes de importar datos.", "error");
        e.target.value = "";
        return;
      }
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const importado = JSON.parse(ev.target.result);
          if (!importado || !importado.municipios) throw new Error("Formato inválido");
          estado = importado;
              sincronizarDatosMuestra(estado, true);
              rangos = calcularRangosDesdeMunicipios(estado.municipios);
              estado.rangos = rangos;
          Storage.guardar(estado);
          municipiosBase = estado.municipios.map(m => ({
            id: m.id,
            name: m.nombre,
            province: m.provincia,
            autonomousCommunity: m.comunidad,
            population: Number(m.poblacion) || 0,
            surface: Number(m.superficie) || 0,
            populationYear: m.populationYear,
            populationSource: m.populationSource,
            surfaceSource: m.surfaceSource,
            image: m.image,
            imageCredit: m.imageCredit,
            imageLicense: m.imageLicense,
            imageSource: m.imageSource,
            provisional: m.provisional,
          }));
          UI.renderFiltrosTerritoriales(municipiosBase);
          actualizarResumenMunicipios();
          UI.mostrarEstado("Datos importados correctamente.", "ok");
        } catch (err) {
          console.error(err);
          UI.mostrarEstado("Error al importar el archivo.", "error");
        }
      };
      reader.readAsText(file);
    });

    // Configuración: reiniciar
    document.getElementById("btn-reiniciar").addEventListener("click", () => {
      if (confirm("¿Reiniciar toda la competición? Se borrarán clasificaciones e historial.")) {
        cancelarBatallaEnCurso();
        Storage.reiniciar();
        location.reload();
      }
    });

    // Configuración: recargar municipios de muestra
    document.getElementById("btn-recargar-municipios").addEventListener("click", () => {
      if (activeBattleController) {
        UI.mostrarEstado("Espera a que termine la batalla antes de recargar los municipios.", "error");
        return;
      }
      municipiosBase = window.MUNICIPIOS_MUESTRA;
      rangos = window.calcularRangos(municipiosBase);
      estado = window.estadoInicial(municipiosBase, rangos);
      Storage.guardar(estado);
      UI.renderFiltrosTerritoriales(municipiosBase);
      actualizarResumenMunicipios();
      UI.mostrarEstado("Municipios de muestra recargados.", "ok");
    });
  }

  // Arranque
  iniciar();

})();
