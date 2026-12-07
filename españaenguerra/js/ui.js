// ============================================================
// ESPAÑA EN GUERRA — Interfaz gráfica (UI)
// ============================================================

const UI = {
  // ---------- Utilidades internas ----------

  /**
   * Escapa HTML para evitar inyección XSS al insertar datos dinámicos.
   */
  escapeHtml(texto) {
    if (texto == null) return "";
    const div = document.createElement("div");
    div.textContent = String(texto);
    return div.innerHTML;
  },

  /**
   * Crea un elemento DOM de forma segura, estableciendo su contenido de texto
     * sin usar innerHTML para evitar XSS.
   */
  crearElemento(tag, opciones = {}) {
    const el = document.createElement(tag);
    if (opciones.clase) el.className = opciones.clase;
    if (opciones.texto !== undefined) el.textContent = String(opciones.texto);
    if (opciones.html) el.innerHTML = opciones.html;
    if (opciones.atributos) {
      for (const [clave, valor] of Object.entries(opciones.atributos)) {
        el.setAttribute(clave, valor);
      }
    }
    return el;
  },

  /**
   * Obtiene un elemento DOM por id y lanza advertencia si no existe.
   */
  obtenerElemento(id) {
    const el = document.getElementById(id);
    if (!el) {
      console.warn("[UI] Elemento no encontrado: #" + id);
    }
    return el;
  },

  /**
   * Formatea un número con separadores de miles si es entero, o con un decimal si es flotante.
   */
  formatearNumero(valor) {
    if (valor == null || valor === "") return "—";
    const n = Number(valor);
    if (!Number.isFinite(n)) return "—";
    return n.toLocaleString("es-ES");
  },

  formatearTiempo(segundos) {
    if (segundos == null || !Number.isFinite(Number(segundos))) return "—";
    const decimasTotales = Math.round(Number(segundos) * 10);
    const minutos = Math.floor(decimasTotales / 600);
    const decimasRestantes = decimasTotales % 600;
    const segundosEnteros = Math.floor(decimasRestantes / 10);
    const decima = decimasRestantes % 10;
    return `${String(minutos).padStart(2, "0")}:${String(segundosEnteros).padStart(2, "0")}.${decima}`;
  },

  /**
   * Normaliza el nombre de la comunidad autónoma para consistencia.
   */
  normalizarComunidad(municipio) {
    return municipio.autonomousCommunity || municipio.comunidad || "—";
  },

  /**
   * Normaliza el nombre de la provincia para consistencia.
   */
  normalizarProvincia(municipio) {
    return municipio.province || municipio.provincia || "—";
  },

  // ---------- Navegación ----------

  mostrarSeccion(id) {
    document.querySelectorAll(".section").forEach(s => s.classList.remove("active"));
    const sec = this.obtenerElemento("sec-" + id);
    if (sec) sec.classList.add("active");

    document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
    const btn = document.querySelector('.nav-btn[data-section="' + id + '"]');
    if (btn) btn.classList.add("active");
  },

  // ---------- Pantalla de batalla ----------

  renderCabeceraBatalla(episodio, numeroBatalla, totalBatallas) {
    const episodioEl = this.obtenerElemento("episodio-num");
    const batallaEl = this.obtenerElemento("batalla-progreso");
    if (episodioEl) episodioEl.textContent = episodio;
    if (batallaEl) batallaEl.textContent = `Batalla ${numeroBatalla}/${totalBatallas}`;
  },

  limpiarPantallaBatalla() {
    if (window.BattleView) {
      window.BattleView.clear();
    } else {
      ["a", "b"].forEach(lado => {
        const nombre = this.obtenerElemento("nombre-" + lado);
        const vida = this.obtenerElemento("vida-texto-" + lado);
        if (nombre) nombre.textContent = "—";
        if (vida) vida.textContent = "— HP";
      });
    }

    const episodio = this.obtenerElemento("episodio-num");
    const progreso = this.obtenerElemento("batalla-progreso");
    if (episodio) episodio.textContent = "-";
    if (progreso) progreso.textContent = "Batalla -";
  },

  renderEstadisticasBatalla(contenedor, municipio) {
    const campos = [
      { clave: "population", etiqueta: `POB ${municipio.populationYear || ""}`.trim() },
      { clave: "surface", etiqueta: "SUP km²" },
      { clave: "sue", etiqueta: "SUE" },
      { clave: "bon", etiqueta: "BON" },
    ];

    contenedor.textContent = "";
    campos.forEach(campo => {
      const stat = document.createElement("div");
      stat.className = "stat";

      const valor = document.createElement("div");
      valor.className = "stat-valor";
      const dato = municipio[campo.clave];
      let valorFormateado = "-";
      if (dato !== undefined && dato !== null && dato !== "-") {
        if (campo.clave === "population") {
          valorFormateado = Number(dato).toLocaleString("es-ES");
        } else if (campo.clave === "surface") {
          valorFormateado = Number(dato).toLocaleString("es-ES", {
            maximumFractionDigits: 2,
          });
        } else {
          valorFormateado = campo.clave === "bon" ? "×" + dato : dato;
        }
      } else if (dato === "-") {
        valorFormateado = "-";
      }
      valor.textContent = valorFormateado;

      const etiqueta = document.createElement("div");
      etiqueta.className = "stat-nombre";
      etiqueta.textContent = campo.etiqueta;

      stat.appendChild(valor);
      stat.appendChild(etiqueta);
      contenedor.appendChild(stat);
    });
  },

  renderImagenMunicipio(contenedor, municipio) {
    if (!contenedor) return;

    contenedor.className = "municipio-imagen";
    contenedor.textContent = "";

    if (municipio && municipio.image) {
      const img = document.createElement("img");
      img.src = municipio.image;
      img.alt = municipio.name || "";
      img.loading = "eager";
      img.decoding = "async";
      img.onerror = () => {
        if (img.parentElement !== contenedor) return;
        contenedor.className = "municipio-imagen";
        contenedor.textContent = "";
        const ph = document.createElement("div");
        ph.className = "placeholder-img";
        ph.textContent = (municipio.name || "?").charAt(0).toUpperCase();
        contenedor.appendChild(ph);
      };
      contenedor.classList.add("escut");
      contenedor.appendChild(img);
      return;
    }

    const ph = document.createElement("div");
    ph.className = "placeholder-img";
    ph.textContent = ((municipio && municipio.name) || "?").charAt(0).toUpperCase();
    contenedor.appendChild(ph);
  },

  // ---------- Animación tipo slot / ruleta ----------
  /**
   * Anima el nombre y los datos de un municipio como una ruleta/slot antes de mostrar el resultado final.
   * Flujo secuencial:
   *   1. Nombre: gira rápido a lento (aprox. 2 segundos)
   *   2. SUE y BON: giran como ruleta lenta (aprox. 1.5 segundos)
   *   3. Fuerza: se anima de 0 al valor final (aprox. 1 segundo)
   *   POB y SUP se muestran fijos solo al finalizar (— durante la ruleta).
   *
   * Todos los valores definitivos (POB, SUP, SUE, BON, poder) provienen
   * exclusivamente de `municipioFinal`. La animación solo usa valores aleatorios
   * como efecto visual temporal durante el sorteo.
   *
   * @param {HTMLElement} elNombre - Elemento DOM donde se muestra el nombre
   * @param {HTMLElement} elUbicacion - Elemento DOM de la ubicación
   * @param {HTMLElement} elPoder - Elemento DOM del poder final
   * @param {HTMLElement} elStats - Elemento DOM de las estadísticas (POB, SUP, SUE, BON)
   * @param {HTMLElement} elImagen - Elemento donde se muestra el escudo durante la ruleta
   * @param {object} municipioFinal - Municipio que se mostrará al final (con todos los datos)
   * @param {Array} todosMunicipios - Municipios candidatos para mostrar durante la ruleta
   * @param {Function} onFinish - Callback cuando termina toda la animación (una sola vez)
   * @param {number} delayMs - Retraso adicional antes de finalizar (ms). B empieza junto a A pero termina más tarde.
   * @param {Function} onSound - Callback de sincronización de sonido para los pasos y cierres de cada ruleta.
   */
  animarSlotMunicipio(elNombre, elUbicacion, elPoder, elStats, elImagen, municipioFinal, todosMunicipios, onFinish, delayMs = 0, onSound = null) {
    // ========== PARÁMETROS DE NOMBRE (aprox. 2 segundos) ==========
    const nombreIteraciones = 20;
    const nombreIntervaloBase = 50;   // ms inicial (muy rápido)
    const nombreIntervaloMax = 400;   // ms final (lento)

    // ========== PARÁMETROS DE SUE/BON (aprox. 1.5 segundos) ==========
    const sueBonIteraciones = 15;
    const sueBonIntervaloBase = 80;   // ms inicial (rápido)
    const sueBonIntervaloMax = 350;   // ms final (lento)

    // ========== PARÁMETROS DE FUERZA (aprox. 1 segundo) ==========
    const fuerzaSteps = 12;
    const fuerzaIntervaloBase = 40;   // ms inicial (muy rápido)
    const fuerzaIntervaloMax = 250;   // ms final (lento)

    // Valores definitivos del municipio final (provenientes del motor de batalla)
    const basePob = Number(municipioFinal.population) || 0;
    const baseSup = Number(municipioFinal.surface) || 0;
    const baseSue = Number(municipioFinal.sue) || 0;
    const baseBon = Number(municipioFinal.bon) || 1.0;
    const poderFinal = Number(municipioFinal.poderFinal) || 0;
    const reducirMovimiento = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Lista de nombres para la ruleta visual
    const municipiosLista = todosMunicipios || [];

    // Estadísticas iniciales: todo oculto
    this.renderEstadisticasBatalla(elStats, {});

    let nombreIter = 0;
    let sueBonIter = 0;
    let fuerzaActual = 0;
    let nombreTimeout = null;
    let sueBonTimeout = null;
    let fuerzaTimeout = null;
    let nombreTerminado = false;
    let sueBonTerminado = false;
    let fuerzaTerminada = false;
    let finalizado = false; // Evitar ejecutar onFinish dos veces

    // Función para finalizar todo cuando todo haya terminado
    const finalizarTodo = () => {
      if (!nombreTerminado || !sueBonTerminado || !fuerzaTerminada) return;
      if (finalizado) return; // Garantizar que onFinish se ejecute una sola vez
      finalizado = true;

      // Mostrar datos definitivos del municipio final (valores reales de la batalla)
      elNombre.textContent = municipioFinal.name || "—";
      elUbicacion.textContent = `${municipioFinal.province || "—"}, ${municipioFinal.autonomousCommunity || "—"}`;
      this.renderImagenMunicipio(elImagen, municipioFinal);

      // Mostrar POB, SUP, SUE, BON fijos (definitivos del motor)
      this.renderEstadisticasBatalla(elStats, municipioFinal);

      // Mostrar poder final
      elPoder.textContent = poderFinal !== 0 ? poderFinal : "-";

      // Llamar onFinish con el delay adicional (para B: más tarde que A)
      if (onFinish) {
        if (delayMs > 0 && !reducirMovimiento) {
          setTimeout(() => onFinish(), delayMs);
        } else {
          onFinish();
        }
      }
    };

    if (reducirMovimiento) {
      nombreTerminado = true;
      sueBonTerminado = true;
      fuerzaTerminada = true;
      finalizarTodo();
      return;
    }

    // ========== PASO 1: NOMBRE (20 iteraciones, 50ms → 400ms, easing cuadrático) ==========
    const ejecutarNombre = () => {
      if (nombreIter >= nombreIteraciones) {
        nombreTerminado = true;
        elNombre.textContent = municipioFinal.name || "—";
        elUbicacion.textContent = `${municipioFinal.province || "—"}, ${municipioFinal.autonomousCommunity || "—"}`;
        this.renderImagenMunicipio(elImagen, municipioFinal);
        if (onSound) onSound("fijar", "municipios");
        ejecutarSueBon();
        return;
      }

      const progreso = nombreIter / nombreIteraciones;
      const progresoCuadratico = progreso * progreso;
      const intervaloActual = nombreIntervaloBase + progresoCuadratico * (nombreIntervaloMax - nombreIntervaloBase);

      const municipioAleatorio = municipiosLista[Math.floor(Math.random() * municipiosLista.length)];
      elNombre.textContent = (municipioAleatorio && municipioAleatorio.name) || "—";
      elUbicacion.textContent = "";
      elPoder.textContent = "-";
      this.renderImagenMunicipio(elImagen, municipioAleatorio);
      if (onSound) onSound("paso", "municipios", intervaloActual);

      nombreIter++;
      nombreTimeout = setTimeout(ejecutarNombre, intervaloActual);
    };

    // ========== PASO 2: SUE y BON (15 iteraciones, 80ms → 350ms, easing cuadrático) ==========
    const ejecutarSueBon = () => {
      if (sueBonIter >= sueBonIteraciones) {
        sueBonTerminado = true;
        this.renderEstadisticasBatalla(elStats, municipioFinal);
        if (onSound) onSound("fijar", "suerte-bonificacion");
        ejecutarFuerza();
        return;
      }

      const progreso = sueBonIter / sueBonIteraciones;
      const progresoCuadratico = progreso * progreso;
      const intervaloActual = sueBonIntervaloBase + progresoCuadratico * (sueBonIntervaloMax - sueBonIntervaloBase);

      const sueAleatorio = Math.round(Math.random() * 100);
      const bonAleatorio = [0.8, 0.9, 1.0, 1.1, 1.2, 1.5][Math.floor(Math.random() * 6)];

      UI.renderEstadisticasBatalla(elStats, {
        population: basePob,
        surface: baseSup,
        populationYear: municipioFinal.populationYear,
        sue: sueAleatorio,
        bon: bonAleatorio,
      });
      if (onSound) onSound("paso", "suerte-bonificacion", intervaloActual);

      sueBonIter++;
      sueBonTimeout = setTimeout(ejecutarSueBon, intervaloActual);
    };

    // ========== PASO 3: FUERZA (12 pasos, 40ms → 250ms, easing exponencial) ==========
    const ejecutarFuerza = () => {
      if (fuerzaActual >= fuerzaSteps) {
        fuerzaTerminada = true;
        finalizarTodo();
        return;
      }

      fuerzaActual++;
      const progresoFuerza = fuerzaActual / fuerzaSteps;
      const fuerzaIntervaloActual = fuerzaIntervaloBase + Math.pow(progresoFuerza, 2) * (fuerzaIntervaloMax - fuerzaIntervaloBase);
      const fuerzaMostrar = Math.round((poderFinal * fuerzaActual) / fuerzaSteps * 10) / 10;
      elPoder.textContent = fuerzaMostrar;

      fuerzaTimeout = setTimeout(ejecutarFuerza, fuerzaIntervaloActual);
    };

    // Iniciar paso 1: nombre
    nombreTimeout = setTimeout(ejecutarNombre, nombreIntervaloBase);
  },

  renderMunicipioCard(lado, municipio, estado) {
    const pref = lado === "A" ? "a" : "b";
    const card = this.obtenerElemento("card-" + pref);
    const nombre = this.obtenerElemento("nombre-" + pref);
    const ubicacion = this.obtenerElemento("ubicacion-" + pref);
    const imagen = this.obtenerElemento("imagen-" + pref);
    const poder = this.obtenerElemento("poder-" + pref);
    const stats = this.obtenerElemento("estadisticas-" + pref);
    const estadoEl = this.obtenerElemento("estado-" + pref);

    if (!card || !nombre || !ubicacion || !imagen || !poder || !stats || !estadoEl) return;

    // Reset clases
    card.classList.remove("winner", "loser");
    card.style.borderColor = "";
    card.style.boxShadow = "";

    nombre.textContent = municipio.name || "—";
    ubicacion.textContent = `${this.normalizarProvincia(municipio) || "—"}, ${this.normalizarComunidad(municipio) || "—"}`;

    // Poder final (puede venir como municipio.poder o municipio.poderFinal)
    const poderValor = municipio.poderFinal !== undefined ? municipio.poderFinal : municipio.poder;
    poder.textContent = poderValor !== undefined ? poderValor : "-";

    this.renderImagenMunicipio(imagen, municipio);

    this.renderEstadisticasBatalla(stats, municipio);

    // Estado visual (ganador/perdedor)
    // estado puede ser: 'ganador', 'perdedor', null (empate), undefined
    const estadoFinal = estado || null;
    estadoEl.className = "estado"; // reset base class
    estadoEl.style.color = "";
    estadoEl.style.textShadow = "";

    if (estadoFinal === "ganador") {
      estadoEl.textContent = "GANADOR";
      estadoEl.classList.add("ganador");
      card.classList.add("winner");
      card.classList.remove("loser");
    } else if (estadoFinal === "perdedor") {
      estadoEl.textContent = "PERDEDOR";
      estadoEl.classList.add("perdedor");
      card.classList.add("loser");
      card.classList.remove("winner");
    } else if (estadoFinal === "empate") {
      estadoEl.textContent = "EMPATE";
      estadoEl.classList.add("empate");
    } else {
      estadoEl.textContent = "";
      card.classList.remove("winner", "loser");
    }
  },

  // ---------- Clasificación ----------

  renderClasificacion(clasificacion, contenedorId, titulo) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;

    contenedor.innerHTML = "";

    if (!clasificacion || clasificacion.length === 0) {
      const vacío = this.crearElemento("p", {
        clase: "vacio",
        texto: "Sin datos.",
      });
      vacío.style.color = "var(--text-muted)";
      vacío.style.padding = "20px";
      contenedor.appendChild(vacío);
      return;
    }

    const tabla = this.crearElemento("table", { clase: "tabla" });

    const thead = document.createElement("thead");
    thead.innerHTML = `
      <tr>
        <th>#</th>
        <th>Municipio</th>
        <th>Provincia</th>
        <th>PJ</th>
        <th>V</th>
        <th>E</th>
        <th>D</th>
        <th>Pts</th>
        <th title="Tiempo medio de victoria">Tiempo V.</th>
        <th>Victorias %</th>
      </tr>
    `;
    tabla.appendChild(thead);

    const tbody = document.createElement("tbody");
    const fragmento = document.createDocumentFragment();

    clasificacion.forEach((m, i) => {
      const posClass = i === 0 ? "pos-1" : i === 1 ? "pos-2" : i === 2 ? "pos-3" : "";
      const tr = document.createElement("tr");
      tr.className = posClass;

      const tdPos = document.createElement("td");
      tdPos.innerHTML = "<strong>" + this.escapeHtml(m.posicion) + "</strong>";
      tr.appendChild(tdPos);

      const tdMun = document.createElement("td");
      tdMun.innerHTML = "<strong>" + this.escapeHtml(m.nombre) + "</strong>" +
        (m.provisional ? ' <span style="color:var(--text-muted);font-size:0.7rem;">(prov.)</span>' : "");
      tr.appendChild(tdMun);

      tr.appendChild(this.crearElemento("td", { texto: this.normalizarProvincia(m) }));
      tr.appendChild(this.crearElemento("td", { texto: this.formatearNumero(m.partidosJugados) }));
      tr.appendChild(this.crearElemento("td", { texto: this.formatearNumero(m.victorias) }));
      tr.appendChild(this.crearElemento("td", { texto: this.formatearNumero(m.empates) }));
      tr.appendChild(this.crearElemento("td", { texto: this.formatearNumero(m.derrotas) }));

      const tdPts = document.createElement("td");
      tdPts.innerHTML = "<strong>" + this.formatearNumero(m.puntos) + "</strong>";
      tr.appendChild(tdPts);
      tr.appendChild(this.crearElemento("td", {
        texto: this.formatearTiempo(m.tiempoMedioVictoria),
      }));

      const porcentajeVictorias = m.partidosJugados
        ? `${Math.round((m.victorias / m.partidosJugados) * 100)}%`
        : "—";
      tr.appendChild(this.crearElemento("td", { texto: porcentajeVictorias }));

      fragmento.appendChild(tr);
    });

    tbody.appendChild(fragmento);
    tabla.appendChild(tbody);
    contenedor.appendChild(tabla);
  },

  mostrarTransicionClasificacion(clasificacion, ganadorId, posicionAnterior) {
    const dialog = this.obtenerElemento("popup-clasificacion");
    const titulo = this.obtenerElemento("popup-clasificacion-titulo");
    const cambio = this.obtenerElemento("popup-clasificacion-cambio");
    const contenedor = this.obtenerElemento("popup-clasificacion-tabla");
    if (!dialog || !titulo || !cambio || !contenedor) return;
    if (typeof dialog.showModal !== "function") {
      console.error("[UI] Este navegador no permite mostrar el popup de clasificación.");
      return;
    }

    const ganador = ganadorId == null
      ? null
      : clasificacion.find(m => String(m.id) === String(ganadorId)) || null;
    const posicionNueva = ganador ? ganador.posicion : null;
    titulo.textContent = ganador
      ? `¡Victoria de ${ganador.nombre}!`
      : "Batalla finalizada";
    cambio.textContent = "";

    if (ganador && Number.isInteger(posicionAnterior) && Number.isInteger(posicionNueva)) {
      const movimiento = this.crearElemento("div", {
        clase: "clasificacion-popup__movimiento",
      });
      const puestoAnterior = this.crearElemento("span", {
        clase: "clasificacion-popup__puesto-anterior",
        texto: `#${this.formatearNumero(posicionAnterior)}`,
      });
      const flecha = this.crearElemento("span", {
        clase: "clasificacion-popup__flecha",
        texto: posicionAnterior === posicionNueva ? "→" : posicionAnterior > posicionNueva ? "↑" : "↓",
      });
      const puestoNuevo = this.crearElemento("span", {
        clase: "clasificacion-popup__puesto-nuevo",
        texto: `#${this.formatearNumero(posicionNueva)}`,
      });
      const diferencia = Math.abs(posicionAnterior - posicionNueva);
      const etiqueta = posicionAnterior > posicionNueva
        ? `Sube ${this.formatearNumero(diferencia)} ${diferencia === 1 ? "puesto" : "puestos"}`
        : posicionAnterior < posicionNueva
          ? `Baja ${this.formatearNumero(diferencia)} ${diferencia === 1 ? "puesto" : "puestos"}`
          : `Mantiene el puesto ${this.formatearNumero(posicionNueva)}`;

      movimiento.append(puestoAnterior, flecha, puestoNuevo);
      movimiento.appendChild(this.crearElemento("span", {
        clase: "clasificacion-popup__etiqueta-movimiento",
        texto: etiqueta,
      }));
      cambio.appendChild(movimiento);
    } else {
      cambio.textContent = "Clasificación de la competición tras esta batalla";
    }

    contenedor.textContent = "";
    const tabla = this.crearElemento("table", {
      clase: "clasificacion-popup__tabla",
      atributos: { "aria-label": "Top 10 de la clasificación y posición del municipio ganador" },
    });
    const thead = document.createElement("thead");
    thead.innerHTML = "<tr><th>#</th><th>Municipio</th><th title=\"Tiempo medio de victoria\">Tiempo</th><th>Pts</th></tr>";
    tabla.appendChild(thead);

    const filas = clasificacion.slice(0, 10);
    if (ganador && !filas.some(m => String(m.id) === String(ganador.id))) {
      filas.push(ganador);
    }
    const tbody = document.createElement("tbody");
    filas.forEach((municipio, indice) => {
      const esGanador = ganador && String(municipio.id) === String(ganador.id);
      const fila = this.crearElemento("tr", {
        clase: esGanador ? "clasificacion-popup__fila-ganador" : "",
      });

      fila.appendChild(this.crearElemento("td", {
        texto: `#${this.formatearNumero(municipio.posicion)}`,
      }));
      const celdaNombre = document.createElement("td");
      const nombre = this.crearElemento("span", {
        clase: "clasificacion-popup__municipio",
        texto: municipio.nombre,
      });
      nombre.title = municipio.nombre;
      celdaNombre.appendChild(nombre);
      fila.appendChild(celdaNombre);
      fila.appendChild(this.crearElemento("td", {
        texto: this.formatearTiempo(municipio.tiempoMedioVictoria),
      }));
      fila.appendChild(this.crearElemento("td", {
        texto: this.formatearNumero(municipio.puntos),
      }));
      tbody.appendChild(fila);
    });
    tabla.appendChild(tbody);
    contenedor.appendChild(tabla);

    if (!dialog.open) dialog.showModal();
    titulo.focus({ preventScroll: true });
    contenedor.scrollTop = 0;
  },

  // ---------- Filtros territoriales ----------

  renderFiltrosTerritoriales(municipios) {
    const selComunidad = this.obtenerElemento("filtro-comunidad");
    const selProvincia = this.obtenerElemento("filtro-provincia");
    if (!selComunidad || !selProvincia) return;

    // Guardar selección actual
    const selComunidadActual = selComunidad.value;
    const selProvinciaActual = selProvincia.value;

    // Comunidades: únicas, ordenadas alfabéticamente
    const comunidades = [...new Set((municipios || []).map(m => this.normalizarComunidad(m)))]
      .filter(c => c && c !== "—")
      .sort((a, b) => a.localeCompare(b));

    // Provincias: únicas, ordenadas alfabéticamente
    const provincias = [...new Set((municipios || []).map(m => this.normalizarProvincia(m)))]
      .filter(p => p && p !== "—")
      .sort((a, b) => a.localeCompare(b));

    selComunidad.innerHTML = '<option value="todos">Todas las comunidades</option>';
    comunidades.forEach(c => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = c;
      if (c === selComunidadActual) opt.selected = true;
      selComunidad.appendChild(opt);
    });

    selProvincia.innerHTML = '<option value="todos">Todas las provincias</option>';
    provincias.forEach(p => {
      const opt = document.createElement("option");
      opt.value = p;
      opt.textContent = p;
      if (p === selProvinciaActual) opt.selected = true;
      selProvincia.appendChild(opt);
    });
  },

  // ---------- Lista de municipios ----------

  renderListaMunicipios(municipios, contenedorId, filtroNombre, filtroComunidad, filtroProvincia) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;

    contenedor.innerHTML = "";

    const lista = (municipios || []).filter(m => {
      const coincideNombre = !filtroNombre ||
        (m.nombre || "").toLowerCase().includes(filtroNombre.toLowerCase());
      const coincideComunidad = !filtroComunidad || filtroComunidad === "todos" ||
        this.normalizarComunidad(m) === filtroComunidad;
      const coincideProvincia = !filtroProvincia || filtroProvincia === "todos" ||
        this.normalizarProvincia(m) === filtroProvincia;
      return coincideNombre && coincideComunidad && coincideProvincia;
    });

    lista.sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));

    if (lista.length === 0) {
      const vacío = this.crearElemento("p", {
        texto: "No se encontrados municipios.",
      });
      vacío.style.color = "var(--text-muted)";
      vacío.style.padding = "20px";
      contenedor.appendChild(vacío);
      return;
    }

    const fragmento = document.createDocumentFragment();

    lista.forEach(m => {
      const item = document.createElement("div");
      item.className = "municipio-item";

      const info = document.createElement("div");
      info.className = "municipio-info";

      const nombreM = document.createElement("div");
      nombreM.className = "nombre-m";
      nombreM.textContent = m.nombre || "—";
      info.appendChild(nombreM);

      const ubicacionM = document.createElement("div");
      ubicacionM.className = "ubicacion-m";
      ubicacionM.textContent = `${this.normalizarProvincia(m) || "—"}, ${this.normalizarComunidad(m) || "—"}`;
      info.appendChild(ubicacionM);

      item.appendChild(info);

      const chip = document.createElement("div");
      chip.className = "poder-chip";
      chip.textContent = this.formatearNumero(m.puntos !== undefined ? m.puntos : "—");
      item.appendChild(chip);

      fragmento.appendChild(item);
    });

    contenedor.appendChild(fragmento);
  },

  // ---------- Historial ----------

  renderHistorial(historial, contenedorId) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;

    contenedor.innerHTML = "";

    if (!historial || historial.length === 0) {
      const vacío = this.crearElemento("p", {
        texto: "Aún no hay batallas registradas.",
      });
      vacío.style.color = "var(--text-muted)";
      vacío.style.padding = "20px";
      contenedor.appendChild(vacío);
      return;
    }

    const fragmento = document.createDocumentFragment();

    // Mostrar los más recientes primero
    [...historial].reverse().forEach(b => {
      const item = document.createElement("div");
      item.className = "historial-item";

      const info = document.createElement("div");
      info.className = "historial-info";

      const lineaNombres = document.createElement("div");
      const ganoA = b.ganador === 'A';
      const ganoB = b.ganador === 'B';
      const esEmpate = b.ganador === null;

      const spanA = document.createElement("span");
      spanA.textContent = b.municipioA ? b.municipioA.nombre : "—";
      if (ganoA) spanA.className = "ganador-n";
      lineaNombres.appendChild(spanA);

      const separador = document.createElement("span");
      separador.textContent = " — ";
      separador.style.color = "var(--text-muted)";
      lineaNombres.appendChild(separador);

      const spanB = document.createElement("span");
      spanB.textContent = b.municipioB ? b.municipioB.nombre : "—";
      if (ganoB) spanB.className = "ganador-n";
      lineaNombres.appendChild(spanB);

      info.appendChild(lineaNombres);

      // Fecha y provincias
      let fechaTexto = "—";
      try {
        const fechaObj = new Date(b.fecha || b.semilla);
        if (!isNaN(fechaObj.getTime())) {
          fechaTexto = fechaObj.toLocaleString("es-ES");
        }
      } catch (e) {
        // Fecha inválida, mantener "—"
      }

      const lineaMeta = document.createElement("div");
      lineaMeta.style.fontSize = "0.75rem";
      lineaMeta.style.color = "var(--text-muted)";
      lineaMeta.style.marginTop = "4px";
      lineaMeta.innerHTML =
        this.escapeHtml(this.normalizarProvincia(b.municipioA || {})) +
        " vs " +
        this.escapeHtml(this.normalizarProvincia(b.municipioB || {})) +
        " • " +
        this.escapeHtml(fechaTexto);

      if (Number.isFinite(b.duracion)) {
        const segundos = Math.floor(b.duracion);
        const duracion = `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;
        const hp = b.ganador === "A" ? b.vidaFinalA : b.ganador === "B" ? b.vidaFinalB : null;
        lineaMeta.appendChild(document.createTextNode(` • ${duracion} · ${hp} HP restantes`));
      }

      if (b.sorpresa) {
        const sorpresaSpan = document.createElement("span");
        sorpresaSpan.style.color = "var(--accent)";
        sorpresaSpan.style.fontWeight = "700";
        sorpresaSpan.textContent = " ¡SORPRESA!";
        lineaMeta.appendChild(sorpresaSpan);
      }

      info.appendChild(lineaMeta);
      item.appendChild(info);

      const episodioDiv = document.createElement("div");
      episodioDiv.style.fontSize = "0.8rem";
      episodioDiv.style.color = "var(--text-muted)";
      episodioDiv.textContent = "Episodio " + (b.episodio || "");
      item.appendChild(episodioDiv);

      fragmento.appendChild(item);
    });

    contenedor.appendChild(fragmento);
  },

  // ---------- Estadísticas ----------

  renderEstadisticas(stats, contenedorId) {
    const contenedor = this.obtenerElemento(contenedorId);
    if (!contenedor) return;

    contenedor.innerHTML = "";

    const tarjetas = [
      { label: "Municipios", valor: stats.totalMunicipios },
      { label: "Partidos disputados", valor: stats.totalPartidos },
      { label: "Victorias", valor: stats.totalVictorias },
      { label: "Empates", valor: stats.totalEmpates },
      { label: "Derrotas", valor: stats.totalDerrotas },
      {
        label: "Duración media",
        valor: stats.duracionMedia
          ? `${String(Math.floor(stats.duracionMedia / 60)).padStart(2, "0")}:${String(stats.duracionMedia % 60).padStart(2, "0")}`
          : "—",
      },
      { label: "Batallas a muerte súbita", valor: stats.muertesSubitas },
      {
        label: "Más victorias",
        valor: stats.masVictorias
          ? stats.masVictorias.nombre + " (" + stats.masVictorias.victorias + ")"
          : "—",
      },
    ];

    const fragmento = document.createDocumentFragment();

    tarjetas.forEach(t => {
      const card = document.createElement("div");
      card.className = "stat-card";

      const valorDiv = document.createElement("div");
      valorDiv.className = "valor";
      if (typeof t.valor === "number") {
        valorDiv.textContent = this.formatearNumero(t.valor);
      } else {
        valorDiv.textContent = t.valor == null || t.valor === "" ? "—" : String(t.valor);
      }
      card.appendChild(valorDiv);

      const labelDiv = document.createElement("div");
      labelDiv.className = "label";
      labelDiv.textContent = t.label || "";
      card.appendChild(labelDiv);

      fragmento.appendChild(card);
    });

    contenedor.appendChild(fragmento);
  },

  // ---------- Configuración ----------

  mostrarEstado(mensaje, tipo = "info") {
    const el = this.obtenerElemento("estado-config");
    if (!el) return;

    el.textContent = mensaje;

    // Colores centralizados según tipo
    const colores = {
      error: "var(--perdedor)",
      ok: "var(--verde)",
      info: "var(--text-muted)",
    };
    el.style.color = colores[tipo] || colores.info;
  },
};

window.UI = UI;
