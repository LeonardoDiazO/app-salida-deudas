/* Forma de los datos, validación y almacenamiento. */
(function (g) {
  "use strict";
  const SD = (g.SD = g.SD || {});
  SD.CLAVE = "salida-deudas/v1";

  SD.vacio = () => ({
    version: 1, ejemplo: false,
    config: { moneda: "COP", ingreso: null, tasaSupuesta: 0, estrategia: "flujo" },
    deudas: [], pagos: []
  });
  const num = (n, min = 0) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= 1e13;
  const id = t => typeof t === "string" && /^[a-z0-9-]{1,40}$/.test(t);
  SD.nuevoId = p => p + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);

  /* Revisa datos que vienen de fuera. Lanza un error con el motivo si algo no cuadra:
     descartar en silencio una deuda o un pago cambiaría las cuentas sin avisar. */
  SD.validar = function (x) {
    const falla = m => { throw new Error(m); };
    if (!x || typeof x !== "object" || x.version !== 1 || !Array.isArray(x.deudas) || !Array.isArray(x.pagos))
      falla("El archivo no es una copia de esta app.");
    const r = SD.vacio(), c = x.config || {};
    r.ejemplo = x.ejemplo === true;
    if (typeof c.moneda === "string" && Object.hasOwn(SD.MONEDAS, c.moneda)) r.config.moneda = c.moneda;
    if (num(c.ingreso, 0.01)) r.config.ingreso = c.ingreso;
    if (num(c.tasaSupuesta) && c.tasaSupuesta <= 1000) r.config.tasaSupuesta = c.tasaSupuesta;
    if (["flujo", "avalancha", "bola"].includes(c.estrategia)) r.config.estrategia = c.estrategia;

    const deudas = new Set(), pagos = new Set();
    r.deudas = x.deudas.map((d, k) => {
      const mal = m => falla("Deuda " + (k + 1) + ": " + m);
      if (!d || !id(d.id) || deudas.has(d.id)) mal("identificador inválido o repetido.");
      deudas.add(d.id);
      if (typeof d.acreedor !== "string" || !d.acreedor.trim()) mal("falta el acreedor.");
      if (!num(d.saldoInicial, 0.01)) mal("saldo inválido.");
      if (!num(d.cuota)) mal("cuota inválida.");
      if (d.tasa != null && !(num(d.tasa) && d.tasa <= 1000 && ["EA", "MV"].includes(d.tipoTasa))) mal("tasa inválida.");
      if (d.vence != null && !SD.esFecha(d.vence)) mal("fecha inválida.");
      const previas = d.cuotasPrevias || 0;
      if (!Number.isInteger(previas) || previas < 0 || previas > 5000) mal("cuotas previas inválidas.");
      return {
        id: d.id, acreedor: d.acreedor.trim().slice(0, 60), saldoInicial: d.saldoInicial, cuota: d.cuota,
        tasa: d.tasa == null ? null : d.tasa, tipoTasa: d.tipoTasa === "MV" ? "MV" : "EA",
        vence: d.vence == null ? null : d.vence, cuotasPrevias: previas
      };
    });
    r.pagos = x.pagos.map((p, k) => {
      if (!p || !id(p.id) || pagos.has(p.id) || !deudas.has(p.deudaId) || !num(p.monto, 0.01) || !SD.esFecha(p.fecha))
        falla("Pago " + (k + 1) + ": datos inválidos.");
      pagos.add(p.id);
      return { id: p.id, deudaId: p.deudaId, monto: p.monto, fecha: p.fecha, cubreCuota: p.cubreCuota === true, recibo: p.recibo === true };
    });
    for (const d of r.deudas) {
      const pagado = r.pagos.filter(p => p.deudaId === d.id).reduce((s, p) => s + p.monto, 0);
      if (pagado > d.saldoInicial + 0.01) falla("Los pagos de " + d.acreedor + " superan su saldo.");
    }
    return r;
  };

  /* Pantallazos que vienen en una copia: solo imágenes, y solo de pagos que existan. */
  SD.validarRecibos = function (x, pagos) {
    const r = {}, ids = new Set(pagos.map(p => p.id));
    if (x == null) return r;
    if (typeof x !== "object" || Array.isArray(x)) throw new Error("Los pantallazos de la copia están dañados.");
    for (const [id, t] of Object.entries(x)) {
      if (!ids.has(id) || typeof t !== "string" || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(t))
        throw new Error("Los pantallazos de la copia están dañados.");
      r[id] = t;
    }
    return r;
  };

  /* Datos ficticios para conocer la app. */
  SD.ejemplo = function (hoy) {
    const r = SD.vacio(), h = n => SD.sumarDias(hoy, n);
    const d = (n, acreedor, saldoInicial, cuota, tasa, vence) =>
      ({ id: "ej-" + n, acreedor, saldoInicial, cuota, tasa, tipoTasa: "EA", vence, cuotasPrevias: 0 });
    r.ejemplo = true;
    r.config.ingreso = 3200000;
    r.deudas = [
      d(1, "Banco Andino", 14800000, 520000, 24.5, h(-3)),
      d(2, "Tarjeta Norte", 2650000, 240000, 27.9, h(9)),
      d(3, "Crédito celular", 690000, 138000, null, h(-18)),
      d(4, "Cooperativa", 3200000, 190000, 17, h(21))
    ];
    r.pagos = [
      { id: "ej-p1", deudaId: "ej-3", monto: 138000, fecha: h(-18), cubreCuota: true, recibo: false },
      { id: "ej-p2", deudaId: "ej-2", monto: 400000, fecha: h(-12), cubreCuota: false, recibo: false }
    ];
    return r;
  };

  /* Si lo guardado está dañado no se pisa: se aparta en otra clave y se avisa. */
  SD.cargar = function () {
    let txt;
    try { txt = g.localStorage.getItem(SD.CLAVE); } catch (e) {
      return { datos: SD.vacio(), aviso: "Este navegador no deja guardar datos; se perderán al cerrar la página." };
    }
    if (!txt) return { datos: SD.vacio() };
    try { return { datos: SD.validar(JSON.parse(txt)) }; } catch (e) {
      try { g.localStorage.setItem(SD.CLAVE + "/danado-" + Date.now(), txt); } catch (_) { /* sin espacio */ }
      return { datos: SD.vacio(), aviso: "No se pudieron leer tus datos guardados y se apartaron sin borrarlos. Si tienes una copia, ábrela." };
    }
  };
  SD.guardar = function (datos) {
    try { g.localStorage.setItem(SD.CLAVE, JSON.stringify(datos)); return true; } catch (e) { return false; }
  };
})(typeof window !== "undefined" ? window : globalThis);
