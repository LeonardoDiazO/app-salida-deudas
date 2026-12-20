/* Estado, eventos y formularios. */
(function (SD) {
  "use strict";
  const $ = id => document.getElementById(id);
  const carga = SD.cargar();
  let datos = carga.datos, hoy = SD.hoy();
  const prueba = { abonos: {}, extra: 0, reinvertir: false };
  let deudaEnForm = null, textoSaldo = "", alConfirmar = null;

  const m = n => SD.dinero(n, datos.config.moneda);
  const plano = n => m(n).replace(/S\/|[$€\s]/g, "");

  function aviso(texto) { $("aviso").textContent = texto || ""; $("aviso").hidden = !texto; }
  let reloj;
  function brindis(texto) {
    $("brindis").textContent = texto; $("brindis").classList.add("visible");
    clearTimeout(reloj); reloj = setTimeout(() => $("brindis").classList.remove("visible"), 6000);
  }
  function cambia() {
    aviso(SD.guardar(datos) ? "" : "No se pudo guardar en este navegador. Guarda una copia desde Ajustes para no perder los cambios.");
    pintar();
  }

  /* pintar(): todo. pintarPrueba(): solo lo que depende del simulador, para no perder el foco al escribir. */
  function pintar() {
    hoy = SD.hoy();
    const hay = datos.deudas.length > 0;
    $("inicio").hidden = hay; $("app").hidden = !hay; $("banda-ejemplo").hidden = !datos.ejemplo;
    if (!hay) return;
    const c = datos.config, estados = SD.estados(datos, hoy), diag = SD.diagnostico(estados, c);
    for (const id of Object.keys(prueba.abonos)) {
      const e = diag.activas.find(e => e.id === id);
      if (!e) delete prueba.abonos[id]; else prueba.abonos[id] = Math.min(prueba.abonos[id], e.saldo);
    }
    const ctx = { estados, diag, hoy, m, config: c };
    if (document.activeElement !== $("ingreso")) $("ingreso").value = c.ingreso ? plano(c.ingreso) : "";
    SD.vistaSalud(ctx);
    SD.vistaDeudas({ estados, m, hoy, deudas: datos.deudas, metricas: SD.metricas(estados, diag.base, c.estrategia, c.moneda) });
    SD.vistaAbonos(diag.activas, prueba.abonos, m, plano);
    SD.vistaHistorial({ prog: SD.progreso(estados), pagos: datos.pagos, estados, m });
    topeExtra(diag.cuotas);
    $("extra").value = prueba.extra; $("extra-monto").value = plano(prueba.extra); $("reinvertir").checked = prueba.reinvertir;
    for (const s of ["palanca", "sec-simulador", "sec-estrategia"]) $(s).hidden = !diag.activas.length;
    pintarPrueba(ctx);
  }
  function pintarPrueba(ctx) {
    if (!ctx) { const estados = SD.estados(datos, hoy); ctx = { estados, diag: SD.diagnostico(estados, datos.config), hoy, m, config: datos.config }; }
    const c = datos.config, o = Object.assign({ estrategia: c.estrategia }, prueba);
    const hayPrueba = prueba.extra > 0 || prueba.reinvertir || Object.values(prueba.abonos).some(v => v > 0);
    const esc = SD.simular(ctx.estados, o);
    Object.assign(ctx, { esc, hayPrueba, extra: prueba.extra, reinvertir: prueba.reinvertir, estrategia: c.estrategia, moneda: c.moneda, horizonte: Number($("horizonte").value), abonado: esc.abonado });
    ctx.comp = SD.comparar(ctx.estados, ctx.diag, { abonos: prueba.abonos, extra: prueba.extra });
    SD.vistaSalida(ctx);
    SD.vistaInsights(SD.insights(ctx.estados, ctx.diag, prueba.abonos, hoy, c.moneda));
    SD.vistaResultado(ctx);
    SD.vistaComparador(ctx);
    $("sec-graficos").hidden = !ctx.diag.activas.length;
    if (ctx.diag.activas.length) SD.vistaGraficos(ctx);
  }

  /* El rango del deslizador sale de las cuotas de cada persona, en 100 pasos redondos. */
  function topeExtra(cuotas) {
    const bruto = Math.max(cuotas, prueba.extra, 1) / 100, p = Math.pow(10, Math.floor(Math.log10(bruto)));
    const paso = [1, 2, 5, 10].find(k => k * p >= bruto) * p;
    $("extra").max = paso * 100; $("extra").step = paso;
  }

  function error(id, texto) {
    $("e-" + id).textContent = texto || "";
    texto ? $(id).setAttribute("aria-invalid", "true") : $(id).removeAttribute("aria-invalid");
    return !texto;
  }
  function limpiarErrores(form) {
    form.querySelectorAll(".error").forEach(x => { x.textContent = ""; });
    form.querySelectorAll("[aria-invalid]").forEach(x => x.removeAttribute("aria-invalid"));
  }
  const alPrimerError = form => { const x = form.querySelector("[aria-invalid=true]"); if (x) x.focus(); };
  function confirmar(titulo, texto, boton, hacer) {
    $("td-confirma").textContent = titulo; $("confirma-texto").textContent = texto; $("confirma-si").textContent = boton;
    alConfirmar = hacer;
    $("d-confirma").showModal();
  }
  const estadoDe = id => SD.estados(datos, hoy).find(e => e.id === id);
  function reiniciar() { datos = SD.vacio(); prueba.abonos = {}; prueba.extra = 0; prueba.reinvertir = false; }

  function abrirDeuda(id) {
    const d = datos.deudas.find(x => x.id === id), e = d && estadoDe(id);
    deudaEnForm = id || null;
    limpiarErrores($("f-deuda"));
    $("td-deuda").textContent = d ? "Editar deuda" : "Agregar deuda";
    $("otra").hidden = Boolean(d);
    $("acreedor").value = d ? d.acreedor : "";
    $("saldo").value = textoSaldo = d ? plano(e.saldo) : "";
    $("cuota").value = d ? plano(d.cuota) : "";
    $("tasa").value = d && d.tasa != null ? String(d.tasa).replace(".", ",") : "";
    $("tipo-tasa").value = d ? d.tipoTasa : "EA";
    $("vence").value = (e && e.vence) || "";
    $("d-deuda").showModal();
  }
  $("f-deuda").addEventListener("submit", ev => {
    ev.preventDefault();
    const vieja = datos.deudas.find(x => x.id === deudaEnForm), e = vieja && estadoDe(vieja.id);
    const nombre = $("acreedor").value.trim(), cuotaTxt = $("cuota").value, tasaTxt = $("tasa").value.trim(), vence = $("vence").value;
    /* Si no tocó un monto, se conserva el valor exacto y no el redondeado que se ve. */
    const saldo = e && $("saldo").value === textoSaldo ? e.saldo : SD.leerMonto($("saldo").value);
    const cuota = vieja && cuotaTxt === plano(vieja.cuota) ? vieja.cuota : SD.leerMonto(cuotaTxt);
    const tasa = tasaTxt ? SD.leerTasa(tasaTxt) : null;
    const ceroVale = e && e.pagado > 0;
    const ok = [
      error("acreedor", nombre ? "" : "Escribe el nombre del acreedor."),
      error("saldo", saldo === null || (saldo < 0.01 && !ceroVale) ? "Escribe un monto mayor que cero, por ejemplo 1.500.000." : ""),
      error("cuota", cuota === null ? "Escribe la cuota, o 0 si no tiene." : ""),
      error("tasa", tasaTxt && tasa === null ? "Escribe solo el número, por ejemplo 24,5." : ""),
      error("vence", ($("vence").validity.badInput || (vence && !SD.esFecha(vence))) ? "Revisa la fecha." : "")
    ].every(Boolean);
    if (!ok) return alPrimerError(ev.target);
    const d = vieja || { id: SD.nuevoId("d"), cuotasPrevias: 0, vence: null };
    d.acreedor = nombre; d.cuota = cuota; d.tasa = tasa; d.tipoTasa = $("tipo-tasa").value;
    if (!e || saldo !== e.saldo) d.saldoInicial = saldo + (e ? e.pagado : 0);
    if (!e || vence !== (e.vence || "")) {
      d.vence = vence || null;
      d.cuotasPrevias = datos.pagos.filter(p => p.deudaId === d.id && p.cubreCuota).length;
    }
    if (!vieja) datos.deudas.push(d);
    $("d-deuda").close();
    cambia();
    brindis("Guardaste la deuda con " + nombre + ".");
    if (ev.submitter && ev.submitter.value === "otra") abrirDeuda();
  });

  /* Pantallazos: la misma mecánica sirve al registrar un pago y desde el historial. */
  let imagenPago = null, pagoEnRecibo = null, turno = 0;
  const FALLO = "No se pudo guardar la imagen en este navegador. Puede faltar espacio o estar en modo privado.";
  function muestra(img, blob) {
    if (img.src) URL.revokeObjectURL(img.src);
    img.hidden = !blob;
    if (blob) img.src = URL.createObjectURL(blob); else img.removeAttribute("src");
  }
  /* turno evita que una imagen lenta caiga en otro pago abierto después. */
  async function elegir(campo, archivo, usar) {
    const mio = ++turno;
    error(campo, "");
    if (!archivo) return usar(null);
    try { const b = await SD.recibos.preparar(archivo); if (mio === turno) await usar(b); } catch (e) { if (mio === turno) error(campo, e.message); }
  }
  const usarEnPago = b => { imagenPago = b; muestra($("vista-pantallazo"), b); };
  async function usarEnRecibo(b) {
    const p = datos.pagos.find(p => p.id === pagoEnRecibo);
    if (!b || !p) return;
    try { await SD.recibos.poner(p.id, b); } catch (e) { throw new Error(FALLO); }
    p.recibo = true;
    $("d-recibo").close();
    cambia();
    brindis("Guardaste el pantallazo.");
  }
  $("pantallazo").addEventListener("change", ev => { imagenPago = null; elegir("pantallazo", ev.target.files[0], usarEnPago); });
  $("recibo").addEventListener("change", ev => { if (ev.target.files[0]) elegir("recibo", ev.target.files[0], usarEnRecibo); });
  const pegar = (dialogo, campo, usar) => $(dialogo).addEventListener("paste", ev => {
    const f = [...ev.clipboardData.files].find(f => f.type.startsWith("image/"));
    if (f) { ev.preventDefault(); $(campo).value = ""; elegir(campo, f, usar); }
  });
  pegar("d-pago", "pantallazo", usarEnPago);
  pegar("d-recibo", "recibo", usarEnRecibo);
  for (const d of ["d-pago", "d-recibo"]) $(d).addEventListener("close", () => { turno++; imagenPago = null; muestra($("vista-pantallazo"), null); muestra($("vista-recibo"), null); });
  async function abrirRecibo(id) {
    const p = datos.pagos.find(p => p.id === id), mio = ++turno;
    pagoEnRecibo = id;
    limpiarErrores($("d-recibo"));
    $("recibo").value = "";
    $("td-recibo").textContent = "Pago de " + m(p.monto) + " a " + estadoDe(p.deudaId).acreedor;
    $("l-recibo").textContent = p.recibo ? "Cambiar el pantallazo" : "Agregar pantallazo";
    $("quitar-recibo").hidden = !p.recibo;
    $("d-recibo").showModal();
    if (!p.recibo) return;
    const b = await SD.recibos.leer(id).catch(() => null);
    if (mio !== turno) return;
    if (b) muestra($("vista-recibo"), b); else error("recibo", "No se encontró la imagen en este navegador. Puedes agregarla otra vez.");
  }
  $("quitar-recibo").addEventListener("click", () => {
    const p = datos.pagos.find(p => p.id === pagoEnRecibo);
    confirmar("¿Quitar el pantallazo?", "El pago se conserva. La imagen se borra de este navegador.", "Quitar", () => {
      p.recibo = false; olvidar([p.id]); $("d-recibo").close(); cambia(); });
  });
  const olvidar = ids => SD.recibos.quitar(ids).catch(() => aviso("No se pudo borrar un pantallazo de este navegador."));
  const olvidarTodos = () => SD.recibos.reemplazar({}).catch(() => aviso("No se pudieron borrar los pantallazos de este navegador."));

  let tocoCubre = false, guardando = false;
  function abrirPago(id) {
    const e = estadoDe(id);
    deudaEnForm = id; tocoCubre = false;
    limpiarErrores($("f-pago"));
    imagenPago = null; $("pantallazo").value = ""; muestra($("vista-pantallazo"), null);
    $("td-pago").textContent = "Registrar pago a " + e.acreedor;
    $("pago-saldo").textContent = "Debes " + m(e.saldo) + ".";
    $("monto").value = e.cuota ? plano(Math.min(e.cuota, e.saldo)) : "";
    $("fecha").value = $("fecha").max = hoy;
    $("l-cubre").hidden = !e.vence;
    $("cubre").checked = Boolean(e.vence && e.cuota);
    if (e.vence) $("l-cubre").querySelector("span").textContent = "Cubre la cuota del " + SD.fechaLarga(e.vence) + ". La siguiente pasa al mes que viene.";
    $("d-pago").showModal();
  }
  $("cubre").addEventListener("change", () => { tocoCubre = true; });
  $("monto").addEventListener("input", () => {
    const e = estadoDe(deudaEnForm), n = SD.leerMonto($("monto").value);
    if (!tocoCubre && e.vence) $("cubre").checked = n !== null && n > 0 && n >= Math.min(Math.floor(e.cuota), Math.floor(e.saldo));
  });
  $("f-pago").addEventListener("submit", async ev => {
    ev.preventDefault();
    if (guardando) return;
    const e = estadoDe(deudaEnForm), fecha = $("fecha").value;
    /* Pagar "todo" escrito en pesos enteros cierra la deuda aunque el saldo tenga centavos. */
    let monto = $("monto").value === plano(e.saldo) ? e.saldo : SD.leerMonto($("monto").value);
    const ok = [
      error("monto", monto === null || monto < 0.01 ? "Escribe un monto mayor que cero." : monto > e.saldo ? "Supera lo que debes (" + m(e.saldo) + "). Si el saldo cambió, corrígelo con Editar." : ""),
      error("fecha", !SD.esFecha(fecha) ? "Escribe la fecha del pago." : fecha > hoy ? "La fecha no puede ser futura." : "")
    ].every(Boolean);
    if (!ok) return alPrimerError(ev.target);
    const pago = { id: SD.nuevoId("p"), deudaId: e.id, monto, fecha, cubreCuota: Boolean(e.vence) && $("cubre").checked, recibo: false };
    if ($("pantallazo").files[0] && !imagenPago) return error("pantallazo", $("e-pantallazo").textContent || "La imagen aún se está preparando. Intenta de nuevo en un momento.");
    if (imagenPago) {
      guardando = true;
      try { await SD.recibos.poner(pago.id, imagenPago); pago.recibo = true; } catch (x) { return error("pantallazo", FALLO + " Quita la imagen para registrar solo el pago."); } finally { guardando = false; }
    }
    datos.pagos.push(pago);
    $("d-pago").close();
    cambia();
    const queda = estadoDe(e.id);
    brindis(queda.saldo ? "Registraste " + m(monto) + ". Te quedan " + m(queda.saldo) + " con " + e.acreedor + "." : "Liquidaste " + e.acreedor + "." + (e.cuota ? " Liberas " + m(e.cuota) + " al mes." : ""));
  });

  $("f-ajustes").addEventListener("submit", ev => {
    ev.preventDefault();
    const t = $("supuesta").value.trim(), n = t ? SD.leerTasa(t) : 0;
    if (!error("supuesta", n === null ? "Escribe solo el número, por ejemplo 25." : "")) return alPrimerError(ev.target);
    datos.config.tasaSupuesta = n; datos.config.moneda = $("moneda").value;
    $("d-ajustes").close();
    cambia();
  });

  $("f-ingreso").addEventListener("submit", ev => { ev.preventDefault(); $("ingreso").blur(); });
  $("ingreso").addEventListener("change", () => {
    const t = $("ingreso").value.trim(), n = t ? SD.leerMonto(t) : null;
    if (!error("ingreso", t && !n ? "Escribe un monto mayor que cero." : "")) return;
    if (datos.config.ingreso && t === plano(datos.config.ingreso)) return;
    datos.config.ingreso = n;
    cambia();
  });

  /* Simulador */
  $("extra").addEventListener("input", () => {
    prueba.extra = Number($("extra").value); $("extra-monto").value = plano(prueba.extra); $("e-extra").textContent = "";
    pintarPrueba();
  });
  $("extra-monto").addEventListener("input", () => {
    const t = $("extra-monto").value.trim(), n = t ? SD.leerMonto(t) : 0;
    $("e-extra").textContent = n === null ? "Escribe solo el monto, por ejemplo 100.000." : "";
    if (n === null) return;
    prueba.extra = n;
    if (n > Number($("extra").max)) topeExtra(0);
    $("extra").value = n;
    pintarPrueba();
  });
  $("reinvertir").addEventListener("change", () => { prueba.reinvertir = $("reinvertir").checked; pintarPrueba(); });
  $("horizonte").addEventListener("change", () => pintarPrueba());
  $("abonos").addEventListener("input", ev => {
    const id = ev.target.dataset.abono;
    if (!id) return;
    const t = ev.target.value.trim(), n = t ? SD.leerMonto(t) : 0, e = estadoDe(id);
    $("eab-" + id).textContent = n === null ? "Escribe solo el monto, por ejemplo 100.000." : n > Math.ceil(e.saldo) ? "Es más de lo que debes; se usa el saldo completo." : "";
    if (n === null) return;
    prueba.abonos[id] = t === plano(e.saldo) ? e.saldo : Math.min(n, e.saldo);
    pintarPrueba();
  });
  $("comparador").addEventListener("change", ev => {
    if (ev.target.name !== "estrategia") return;
    const v = ev.target.value;
    datos.config.estrategia = v;
    cambia();
    document.querySelector('input[name=estrategia][value="' + v + '"]').focus();
  });

  async function guardarCopia() {
    let recibos;
    try { recibos = await SD.recibos.exportar(datos.pagos.filter(p => p.recibo).map(p => p.id)); } catch (e) { $("d-ajustes").close(); return aviso("No se pudieron leer los pantallazos, así que no se guardó la copia. Recarga la página e intenta de nuevo."); }
    const url = URL.createObjectURL(new Blob([JSON.stringify(Object.assign({}, datos, { recibos }), null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "salida-deudas-" + hoy + ".json"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $("archivo").addEventListener("change", async () => {
    const archivo = $("archivo").files[0];
    $("archivo").value = "";
    if (!archivo) return;
    let nuevos, imagenes;
    try {
      const x = JSON.parse(await archivo.text());
      nuevos = SD.validar(x);
      imagenes = await SD.recibos.importar(SD.validarRecibos(x.recibos, nuevos.pagos));
      nuevos.pagos.forEach(p => { p.recibo = p.id in imagenes; });
    } catch (e) {
      $("d-ajustes").close();
      return aviso("No se abrió la copia. " + (e instanceof SyntaxError ? "El archivo está dañado o no es de esta app." : e.message));
    }
    const abrir = async () => {
      try { await SD.recibos.reemplazar(imagenes); } catch (e) {
        if (Object.keys(imagenes).length) { $("d-ajustes").close(); return aviso("No se abrió la copia: no hay espacio en este navegador para sus pantallazos."); }
      }
      reiniciar(); datos = nuevos; $("d-ajustes").close(); cambia(); };
    if (!datos.deudas.length) return abrir();
    confirmar("¿Reemplazar tus datos?", "La copia tiene " + SD.plural(nuevos.deudas.length, "deuda", "deudas") + " y reemplaza todo lo que hay ahora en este navegador.", "Reemplazar", abrir);
  });

  const ACCIONES = {
    "nueva-deuda": () => abrirDeuda(),
    editar: abrirDeuda,
    pagar: abrirPago,
    cerrar: (_, b) => b.closest("dialog").close(),
    ejemplo: () => { datos = SD.ejemplo(hoy); cambia(); },
    empezar: () => confirmar("¿Borrar el ejemplo?", "Se borran las deudas ficticias y lo que hayas agregado mientras lo veías.", "Borrar y empezar", () => { reiniciar(); cambia(); olvidarTodos(); }),
    "borrar-deuda": id => { const e = estadoDe(id); confirmar("¿Borrar " + e.acreedor + "?", "También se borran sus pagos y pantallazos. Si ya la pagaste, puedes dejarla: cuenta en tu progreso.", "Borrar deuda", () => {
      const suyos = datos.pagos.filter(p => p.deudaId === id && p.recibo).map(p => p.id);
      datos.deudas = datos.deudas.filter(d => d.id !== id); datos.pagos = datos.pagos.filter(p => p.deudaId !== id); cambia(); if (suyos.length) olvidar(suyos); }); },
    "borrar-pago": id => { const p = datos.pagos.find(p => p.id === id); confirmar("¿Borrar este pago?", "El saldo vuelve a subir " + m(p.monto) + (p.cubreCuota ? " y el vencimiento retrocede un mes." : ".") + (p.recibo ? " También se borra su pantallazo." : ""), "Borrar pago", () => {
      datos.pagos = datos.pagos.filter(x => x.id !== id); cambia(); if (p.recibo) olvidar([id]); }); },
    recibo: abrirRecibo,
    "borrar-todo": () => confirmar("¿Borrar todo?", "Se borran todas las deudas, los pagos, los pantallazos y los ajustes de este navegador. No se puede deshacer.", "Borrar todo", () => { reiniciar(); $("d-ajustes").close(); cambia(); olvidarTodos(); }),
    "abonar-todo": id => { prueba.abonos[id] = estadoDe(id).saldo; $("ab-" + id).value = plano(prueba.abonos[id]); $("eab-" + id).textContent = ""; pintarPrueba(); },
    "limpiar-simulacion": () => { prueba.abonos = {}; prueba.extra = 0; prueba.reinvertir = false; $("e-extra").textContent = ""; pintar(); },
    "guardar-copia": guardarCopia,
    "abrir-copia": () => $("archivo").click(),
    ajustes: () => {
      limpiarErrores($("f-ajustes"));
      $("moneda").innerHTML = Object.entries(SD.MONEDAS).map(([k, v]) => '<option value="' + k + '">' + v[0] + " (" + k + ")</option>").join("");
      $("moneda").value = datos.config.moneda; $("supuesta").value = String(datos.config.tasaSupuesta).replace(".", ",");
      $("d-ajustes").showModal();
    }
  };
  document.addEventListener("click", ev => {
    const b = ev.target.closest("[data-accion]");
    if (b) ACCIONES[b.dataset.accion](b.dataset.id, b);
  });
  $("confirma-si").addEventListener("click", () => { const f = alConfirmar; alConfirmar = null; $("d-confirma").close(); if (f) f(); });

  /* Otra pestaña guardó, cambió el día o cambió el tema. */
  window.addEventListener("storage", ev => { if (ev.key === SD.CLAVE || ev.key === null) { datos = SD.cargar().datos; pintar(); } });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && SD.hoy() !== hoy) pintar(); });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => pintar());

  pintar();
  if (carga.aviso) aviso(carga.aviso);
})(window.SD);
