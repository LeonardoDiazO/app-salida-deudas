/* Saldos, vencimientos y simulación mes a mes. Sin DOM. */
(function (g) {
  "use strict";
  const SD = (g.SD = g.SD || {});
  const CERO = 0.005;
  SD.MAX_MESES = 600;

  SD.tasaMensual = (valor, tipo) => tipo === "EA" ? Math.pow(1 + valor / 100, 1 / 12) - 1 : valor / 100;

  /* Estado de una deuda a una fecha: todo sale de la deuda y sus pagos. */
  SD.estadoDeuda = function (deuda, pagos, config, hoy) {
    const suyos = pagos.filter(p => p.deudaId === deuda.id);
    const pagado = suyos.reduce((s, p) => s + p.monto, 0);
    let saldo = deuda.saldoInicial - pagado;
    if (saldo < CERO) saldo = 0;
    const sinTasa = deuda.tasa == null;
    const cubiertas = suyos.filter(p => p.cubreCuota).length - (deuda.cuotasPrevias || 0);
    const vence = deuda.vence ? SD.sumarMeses(deuda.vence, cubiertas) : null;
    const diasAtraso = saldo > 0 && vence ? Math.max(0, SD.dias(vence, hoy)) : 0;
    return {
      id: deuda.id, acreedor: deuda.acreedor, saldoInicial: deuda.saldoInicial, pagado, saldo,
      cuota: deuda.cuota, sinTasa, vence, diasAtraso, vencida: diasAtraso > 0, cubiertas,
      baseVence: deuda.vence,
      i: sinTasa ? SD.tasaMensual(config.tasaSupuesta || 0, "EA") : SD.tasaMensual(deuda.tasa, deuda.tipoTasa)
    };
  };
  SD.estados = (datos, hoy) => datos.deudas.map(d => SD.estadoDeuda(d, datos.pagos, datos.config, hoy));

  const ORDEN = {
    flujo: (a, b) => b.cuota / b.saldo - a.cuota / a.saldo || a.saldo - b.saldo,
    avalancha: (a, b) => b.i - a.i || a.saldo - b.saldo,
    bola: (a, b) => a.saldo - b.saldo || b.i - a.i
  };
  SD.ordenar = (deudas, estrategia) => deudas.filter(d => d.saldo > 0).sort(ORDEN[estrategia]);

  /* opciones: abonos {id: monto} hoy, extra mensual, reinvertir (lo liberado sigue pagando), estrategia. */
  SD.simular = function (estados, opciones) {
    const o = Object.assign({ abonos: {}, extra: 0, reinvertir: false, estrategia: "flujo" }, opciones);
    const ds = estados.filter(e => e.saldo > 0).map(e => {
      const abono = Math.min(Math.max(o.abonos[e.id] || 0, 0), e.saldo);
      const cerrada = e.saldo - abono < CERO;
      return {
        id: e.id, acreedor: e.acreedor, cuota: e.cuota, i: e.i, sinTasa: e.sinTasa, abono,
        saldo: cerrada ? 0 : e.saldo - abono, intereses: 0, mesCierre: cerrada ? 0 : null
      };
    });
    const total = () => ds.reduce((s, d) => s + d.saldo, 0);
    const foto = () => Object.fromEntries(ds.map(d => [d.id, d.saldo]));
    const orden = SD.ordenar(ds, o.estrategia);
    const cuotaResultante = orden.reduce((s, d) => s + d.cuota, 0);
    const presupuesto = cuotaResultante + o.extra;
    const estimado = orden.some(d => d.sinTasa);
    const serie = [total()], porDeuda = [foto()];
    let mes = 0;
    while (total() > 0 && mes < SD.MAX_MESES) {
      mes++;
      let usado = 0;
      for (const d of orden) {
        if (!d.saldo) continue;
        const interes = d.saldo * d.i, p = Math.min(d.cuota, d.saldo + interes);
        d.intereses += interes;
        d.saldo += interes - p;
        usado += p;
      }
      let libre = o.reinvertir ? presupuesto - usado : o.extra;
      for (const d of orden) {
        const p = Math.min(libre, d.saldo);
        d.saldo -= p;
        libre -= p;
      }
      for (const d of orden) if (d.mesCierre === null && d.saldo < CERO) { d.saldo = 0; d.mesCierre = mes; }
      serie.push(total());
      porDeuda.push(foto());
    }
    const termina = total() === 0;
    const cierres = ds.filter(d => d.mesCierre !== null).map(d => d.mesCierre);
    return {
      termina, meses: termina ? mes : null,
      intereses: termina ? ds.reduce((s, d) => s + d.intereses, 0) : null,
      estimado, cuotaResultante, presupuesto,
      abonado: ds.reduce((s, d) => s + d.abono, 0),
      primerCierre: cierres.length ? Math.min(...cierres) : null,
      sinFin: ds.filter(d => d.saldo > 0).map(d => d.id),
      deudas: ds, serie, porDeuda
    };
  };

  /* Vencimientos hasta dentro de `dias` días; las cuotas atrasadas salen con días negativos. */
  SD.vencimientos = function (estados, hoy, dias) {
    const r = [];
    for (const e of estados) {
      if (!e.saldo || !e.vence) continue;
      const faltan = e.cuota > 0 ? Math.min(Math.ceil(e.saldo / e.cuota - 1e-9), SD.MAX_MESES) : 1;
      for (let k = 0; k < faltan; k++) {
        const fecha = SD.sumarMeses(e.baseVence, e.cubiertas + k), en = SD.dias(hoy, fecha);
        if (en > dias) break;
        r.push({ id: e.id, acreedor: e.acreedor, fecha, en, monto: e.cuota > 0 ? Math.min(e.cuota, e.saldo - k * e.cuota) : e.saldo });
      }
    }
    return r.sort((a, b) => a.en - b.en);
  };
})(typeof window !== "undefined" ? window : globalThis);
