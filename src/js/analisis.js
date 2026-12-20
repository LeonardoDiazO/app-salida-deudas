/* Diagnóstico, métricas, comparación e insights. Sin DOM. */
(function (g) {
  "use strict";
  const SD = (g.SD = g.SD || {});

  SD.ESTRATEGIAS = {
    flujo: { nombre: "Flujo de caja", idea: "Primero la que más cuota libera por cada peso pagado." },
    avalancha: { nombre: "Avalancha", idea: "Primero la de tasa más alta." },
    bola: { nombre: "Bola de nieve", idea: "Primero la de saldo más pequeño." }
  };

  SD.diagnostico = function (estados, config) {
    const activas = estados.filter(e => e.saldo > 0);
    const deuda = activas.reduce((s, e) => s + e.saldo, 0);
    const cuotas = activas.reduce((s, e) => s + e.cuota, 0);
    const base = SD.simular(estados);
    const carga = config.ingreso > 0 ? cuotas / config.ingreso : null;
    const vencidas = activas.filter(e => e.vencida).sort((a, b) => b.diasAtraso - a.diasAtraso);
    const senales = [];
    if (carga !== null) senales.push({
      nivel: carga > 0.4 ? 2 : carga >= 0.3 ? 1 : 0,
      texto: "Las cuotas se llevan el " + SD.porcentaje(carga, 1) + " de tu ingreso."
    });
    if (vencidas.length) senales.push({
      nivel: 2, texto: "Tienes " + SD.plural(vencidas.length, "deuda vencida", "deudas vencidas") + "."
    });
    if (!base.termina) senales.push({
      nivel: 2, texto: "Con la cuota actual no terminas de pagar " + activas.filter(e => base.sinFin.includes(e.id)).map(e => e.acreedor).join(", ") + "."
    });
    const peor = senales.length ? Math.max(...senales.map(s => s.nivel)) : null;
    /* Sin ingreso y sin alertas no hay con qué dar verde. */
    const nivel = !activas.length ? "verde" : peor === null ? "pendiente" : ["verde", "amarillo", "rojo"][peor];
    return { activas, deuda, cuotas, base, carga, vencidas, senales, nivel };
  };

  SD.metricas = function (estados, base, estrategia, moneda) {
    const orden = SD.ordenar(estados, estrategia);
    const enMora = orden.filter(e => e.vencida).sort((a, b) => b.diasAtraso - a.diasAtraso);
    const fila = enMora.concat(orden.filter(e => !e.vencida));
    return fila.map((e, k) => {
      const s = base.deudas.find(d => d.id === e.id);
      let porque;
      if (e.vencida) porque = "Lleva " + SD.plural(e.diasAtraso, "día", "días") + " de atraso; ponerte al día evita más mora.";
      else if (fila.length === 1) porque = "Es la única deuda que te queda.";
      else if (estrategia === "flujo") porque = e.cuota > 0
        ? "Por cada $100 que pagas liberas $" + SD.numero(e.cuota / e.saldo * 100) + " de cuota mensual."
        : "No tiene cuota fija, así que pagarla no libera dinero cada mes.";
      else if (estrategia === "avalancha") porque = e.sinTasa
        ? "No registraste su tasa; agrégala para ubicarla bien."
        : "Su tasa equivale a " + SD.porcentaje(e.i, 2) + " mensual; cuanto más alta, más urge.";
      else porque = "Debes " + SD.dinero(e.saldo, moneda) + "; cuanto más pequeña, más pronto la cierras.";
      return {
        id: e.id, prioridad: k + 1, porque,
        cuotasFaltan: e.cuota > 0 ? e.saldo / e.cuota : null,
        alivio: e.cuota > 0 ? e.cuota / e.saldo * 100 : 0,
        intereses: e.sinTasa || s.mesCierre === null ? null : s.intereses,
        meses: s.mesCierre
      };
    });
  };

  SD.comparar = function (estados, diag, opciones) {
    const filas = Object.keys(SD.ESTRATEGIAS).map(id => Object.assign({ id },
      SD.simular(estados, Object.assign({}, opciones, { estrategia: id, reinvertir: true }))));
    const viables = filas.filter(f => f.termina);
    const vivas = filas[0].deudas.filter(d => d.mesCierre !== 0);
    let elegida = null, razon;
    if (!vivas.length) razon = diag.activas.length ? "Con esos abonos quedas libre de deudas hoy." : "No tienes deudas pendientes.";
    else if (!viables.length) razon = "Con este presupuesto ninguna estrategia termina de pagar. Sube el abono mensual o negocia una tasa menor.";
    else if (vivas.length === 1) razon = "Te queda una sola deuda, así que las tres dan lo mismo. Lo que cambia el resultado es abonar más.";
    else {
      const flujo = viables.find(f => f.id === "flujo");
      if (flujo && vivas.every(d => d.sinTasa)) {
        elegida = flujo;
        razon = "No has registrado tasas, así que no se puede saber cuál ahorra más intereses. Esta empieza por la deuda que más dinero te libera cada mes.";
      } else if (flujo && diag.carga > 0.4) {
        elegida = flujo;
        razon = "Tus cuotas pasan del 40% del ingreso. Lo más urgente es liberar dinero cada mes, y esta empieza por ahí.";
      } else {
        const min = Math.min(...viables.map(f => f.intereses));
        const cerca = viables.filter(f => f.intereses - min <= min * 0.01);
        elegida = cerca.slice().sort((a, b) => a.primerCierre - b.primerCierre || a.intereses - b.intereses)[0];
        razon = cerca.length > 1
          ? "Hay poca diferencia de intereses con otra estrategia, y esta es de las que antes cierran una deuda."
          : "Es la que menos intereses te cobra de aquí al final.";
      }
      if (diag.vencidas.length) razon += " Antes de empezar, ponte al día con " + diag.vencidas.map(v => v.acreedor).join(", ") + ".";
    }
    return { filas, elegida: elegida && elegida.id, razon };
  };

  SD.insights = function (estados, diag, abonos, hoy, moneda) {
    const f = n => SD.dinero(n, moneda), r = [], act = diag.activas;
    const pon = (tipo, texto) => r.push({ tipo, texto });
    if (!act.length) return r;
    for (const v of diag.vencidas)
      pon("alerta", v.acreedor + " lleva " + SD.plural(v.diasAtraso, "día", "días") + " vencida: paga primero esa cuota.");
    for (const e of act.filter(e => diag.base.sinFin.includes(e.id)))
      pon("alerta", e.cuota > 0
        ? "La cuota de " + e.acreedor + " no alcanza a bajar la deuda: casi todo se va en intereses."
        : e.acreedor + " no tiene cuota: define cuánto le vas a pagar cada mes.");
    for (const v of SD.vencimientos(act, hoy, 7).filter(v => v.en >= 0))
      pon("aviso", "La cuota de " + v.acreedor + " (" + f(v.monto) + ") vence " +
        (v.en === 0 ? "hoy" : v.en === 1 ? "mañana" : "en " + v.en + " días") + ".");
    if (act.length > 1) {
      const mayor = act.reduce((a, b) => b.saldo > a.saldo ? b : a), peso = mayor.saldo / diag.deuda;
      if (peso >= 0.4) pon("dato", "Tu deuda con " + mayor.acreedor + " concentra el " + SD.porcentaje(peso) + " de lo que debes.");
    }
    const alivio = SD.ordenar(act, "flujo")[0];
    if (alivio.cuota > 0) pon("dato", "Liquidando " + alivio.acreedor + " liberas " + f(alivio.cuota) + " al mes.");
    /* Lo que falta para cerrar: tras el abono simulado o, si no hay, tras la próxima cuota. */
    const cerca = act.map(e => {
      const abono = abonos[e.id] || 0;
      return { e, abono, falta: e.saldo - (abono || e.cuota) };
    }).filter(x => x.falta > 0 && (x.abono || (x.e.cuota > 0 && x.falta <= 2 * x.e.cuota)))
      .sort((a, b) => a.falta - b.falta)[0];
    if (cerca) pon("dato", "Con " + f(cerca.falta) + " más" +
      (cerca.abono ? "" : ", además de la próxima cuota,") + " podrías cerrar " + cerca.e.acreedor + ".");
    const sin = act.filter(e => e.sinTasa).length;
    if (sin) pon("aviso", "Falta la tasa de " + SD.plural(sin, "deuda", "deudas") + ": con ella, las fechas e intereses dejan de ser estimados.");
    return r;
  };

  SD.progreso = function (estados) {
    const inicial = estados.reduce((s, e) => s + e.saldoInicial, 0);
    const actual = estados.reduce((s, e) => s + e.saldo, 0);
    return { inicial, actual, reducido: inicial - actual, parte: inicial ? (inicial - actual) / inicial : 0 };
  };
})(typeof window !== "undefined" ? window : globalThis);
