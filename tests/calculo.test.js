const test = require("node:test"), assert = require("node:assert/strict");
["util", "finanzas", "analisis", "datos"].forEach(m => require("../src/js/" + m + ".js"));
const SD = globalThis.SD, HOY = "2026-12-19";
const cerca = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, a + " ≠ " + b);
const deuda = (id, saldoInicial, cuota, tasa = null, vence = null, tipoTasa = "MV") =>
  ({ id, acreedor: id.toUpperCase(), saldoInicial, cuota, tasa, tipoTasa, vence, cuotasPrevias: 0 });
const est = (deudas, pagos = [], config = {}) => {
  const d = SD.vacio(); d.deudas = deudas; d.pagos = pagos; Object.assign(d.config, config);
  return SD.estados(d, HOY);
};
const pago = (deudaId, monto, cubreCuota = false, k = 1) => ({ id: "p" + k, deudaId, monto, fecha: HOY, cubreCuota });

test("lee montos con puntos, comas y decimales", () => {
  const ok = { "1.500.000": 1500000, "1,500,000": 1500000, "1500000": 1500000, "$ 211.122": 211122,
    "1.500,50": 1500.5, "1,500.50": 1500.5, "12.5": 12.5, "0,5": 0.5, "1500,50": 1500.5, "S/ 80": 80 };
  for (const [t, n] of Object.entries(ok)) assert.equal(SD.leerMonto(t), n, t);
  for (const t of ["", "abc", "-5", "1.50.0", "1.2345", "1e9", null]) assert.equal(SD.leerMonto(t), null, String(t));
  assert.equal(SD.leerTasa("1,855"), 1.855);
  assert.equal(SD.leerTasa("-1"), null);
});

test("fechas: día 31, años bisiestos y meses hacia atrás", () => {
  assert.equal(SD.sumarMeses("2027-01-31", 1), "2027-02-28");
  assert.equal(SD.sumarMeses("2027-01-31", 2), "2027-03-31");
  assert.equal(SD.sumarMeses("2028-01-31", 1), "2028-02-29");
  assert.equal(SD.sumarMeses("2026-01-15", -1), "2025-12-15");
  assert.equal(SD.esFecha("2026-02-30"), false);
  assert.equal(SD.duracion(13), "1 año y 1 mes");
  assert.equal(SD.duracion(0), "0 meses");
});

test("el saldo es siempre saldo total menos pagos", () => {
  assert.equal(est([deuda("a", 1000, 100)], [pago("a", 300), pago("a", 200, false, 2)])[0].saldo, 500);
});

test("tasa efectiva anual a mensual", () => {
  cerca(Math.pow(1 + SD.tasaMensual(24, "EA"), 12), 1.24, 1e-12);
  assert.equal(SD.tasaMensual(2, "MV"), 0.02);
});

test("un pago que cubre la cuota corre el vencimiento; sin él, vuelve", () => {
  const d = deuda("a", 1000, 100, null, "2026-12-15");
  assert.equal(est([d])[0].diasAtraso, 4);
  const [e] = est([d], [pago("a", 100, true)]);
  assert.equal(e.vence, "2027-01-15");
  assert.equal(e.vencida, false);
  assert.equal(est([{ ...d, vence: HOY }])[0].vencida, false, "vence hoy no es atraso");
});

test("la simulación con interés coincide con la fórmula de amortización", () => {
  const P = 1e6, i = 0.02, n = 24, cuota = P * i / (1 - Math.pow(1 + i, -n));
  const r = SD.simular(est([deuda("a", P, cuota, 2)]));
  assert.equal(r.meses, 24);
  cerca(r.intereses, cuota * n - P, 0.1);
});

test("conservación: saldo más intereses cabe justo en lo pagado, en las tres estrategias", () => {
  const e = est([deuda("a", 5e6, 3e5, 2.1), deuda("b", 8e5, 9e4, 1.2), deuda("c", 2e6, 7e4, 3)]);
  for (const estrategia of ["flujo", "avalancha", "bola"]) {
    const r = SD.simular(e, { estrategia, extra: 5e4, reinvertir: true });
    const real = 7.8e6 + r.intereses;
    assert.ok(real <= r.presupuesto * r.meses + 0.01 && real > r.presupuesto * (r.meses - 1) - 0.01, estrategia);
  }
});

test("tasa cero: saldo entre cuota, redondeado hacia arriba", () => {
  assert.equal(SD.simular(est([deuda("a", 1000, 300, 0)])).meses, 4);
  assert.equal(SD.simular(est([deuda("a", 900, 300, 0)])).meses, 3);
});

test("una cuota que no cubre intereses no inventa fecha", () => {
  for (const c of [10, 20]) {
    const r = SD.simular(est([deuda("a", 1000, c, 2)]));
    assert.equal(r.termina, false); assert.equal(r.meses, null); assert.equal(r.intereses, null);
  }
  const par = est([deuda("a", 1000, 10, 2), deuda("b", 1000, 100, 1)]);
  const sola = SD.simular(par);
  assert.deepEqual(sola.sinFin, ["a"]);
  assert.ok(sola.deudas[1].mesCierre > 0, "la otra deuda sí cierra");
  assert.equal(SD.simular(par, { reinvertir: true }).termina, true, "lo liberado de B alcanza para A");
  assert.equal(SD.simular(est([deuda("a", 1000, 0, 0)])).termina, false, "sin cuota");
});

test("abonos: se topan al saldo y bajan la cuota resultante", () => {
  const e = est([deuda("a", 1000, 100, 0), deuda("b", 1000, 50, 0)]);
  const r = SD.simular(e, { abonos: { a: 5000 } });
  assert.equal(r.abonado, 1000);
  assert.equal(r.cuotaResultante, 50);
  assert.equal(r.serie[0], 1000);
  const todo = SD.simular(e, { abonos: { a: 1000, b: 1000 } });
  assert.equal(todo.meses, 0); assert.equal(todo.termina, true);
});

test("más abono mensual nunca empeora meses ni intereses", () => {
  const e = est([deuda("a", 5e6, 2e5, 2), deuda("b", 1e6, 1e5, 1)]);
  let antes = SD.simular(e);
  for (let x = 25000; x <= 5e5; x += 25000) {
    const r = SD.simular(e, { extra: x });
    assert.ok(r.meses <= antes.meses && r.intereses <= antes.intereses + 0.01);
    antes = r;
  }
});

test("orden de cada estrategia", () => {
  const e = est([deuda("a", 1000, 50, 3), deuda("b", 500, 20, 1), deuda("c", 2000, 400, 2)]);
  const ids = s => SD.ordenar(e, s).map(d => d.id).join("");
  assert.equal(ids("flujo"), "cab"); assert.equal(ids("avalancha"), "acb"); assert.equal(ids("bola"), "bac");
});

test("semáforo en los límites de 30% y 40%", () => {
  const n = ingreso => SD.diagnostico(est([deuda("a", 1000, 120, 0)]), { ingreso }).nivel;
  assert.equal(n(401), "verde"); assert.equal(n(400), "amarillo");
  assert.equal(n(300), "amarillo"); assert.equal(n(299), "rojo");
  assert.equal(n(null), "pendiente");
  assert.equal(SD.diagnostico(est([deuda("a", 1000, 10, 0, "2026-12-01")]), { ingreso: 1e6 }).nivel, "rojo");
  assert.equal(SD.diagnostico([], {}).nivel, "verde");
});

test("sin tasa todo queda estimado y los intereses no se inventan", () => {
  const e = est([deuda("a", 1000, 100)]), r = SD.simular(e);
  assert.equal(r.estimado, true);
  assert.equal(SD.metricas(e, r, "flujo", "COP")[0].intereses, null);
  assert.equal(SD.simular(est([deuda("a", 1000, 100, 0)])).estimado, false, "0% escrito es un dato");
  assert.ok(SD.simular(est([deuda("a", 1000, 100)], [], { tasaSupuesta: 30 })).intereses > 0);
});

test("recomendación: sin tasas flujo; con tasas la más barata; una deuda, ninguna", () => {
  const rec = (ds, c = {}) => { const e = est(ds, [], c); return SD.comparar(e, SD.diagnostico(e, c), { extra: 1e5 }); };
  const dos = [deuda("a", 1e6, 1e5, 0.5), deuda("b", 8e6, 3e5, 3)];
  assert.equal(rec([deuda("a", 1e6, 1e5), deuda("b", 2e6, 1e5)]).elegida, "flujo");
  assert.equal(rec(dos, { ingreso: 1e7 }).elegida, "avalancha");
  assert.equal(rec(dos, { ingreso: 5e5 }).elegida, "flujo");
  assert.equal(rec([deuda("a", 1e6, 1e5, 1)]).elegida, null);
  assert.equal(SD.comparar([], SD.diagnostico([], {}), {}).elegida, null);
});

test("los insights salen de los datos de cada persona", () => {
  const e = est([deuda("x", 8800, 100, 1, "2026-12-15"), deuda("y", 1200, 400, 1)]);
  const t = ab => SD.insights(e, SD.diagnostico(e, {}), ab, HOY, "COP").map(i => i.texto);
  const base = t({});
  for (const frase of [
    "Tu deuda con X concentra el 88% de lo que debes.",
    "Liquidando Y liberas $400 al mes.",
    "X lleva 4 días vencida: paga primero esa cuota.",
    "Con $800 más, además de la próxima cuota, podrías cerrar Y."
  ]) assert.ok(base.includes(frase), frase + "\n" + base.join("\n"));
  assert.ok(t({ y: 1100 }).includes("Con $100 más podrías cerrar Y."));
});

test("vencimientos: atrasadas, dentro de 60 días y sin pasar de las cuotas que faltan", () => {
  const v = SD.vencimientos(est([deuda("a", 1e6, 100, 0, "2026-11-30"), deuda("b", 150, 100, 0, "2026-12-20")]), HOY, 60);
  assert.deepEqual(v.filter(x => x.id === "a").map(x => x.fecha), ["2026-11-30", "2026-12-30", "2027-01-30"]);
  assert.deepEqual(v.filter(x => x.id === "b").map(x => x.monto), [100, 50]);
});

test("el progreso cuenta también lo ya liquidado", () => {
  const p = SD.progreso(est([deuda("a", 400, 100), deuda("b", 600, 100)], [pago("a", 400)]));
  assert.equal(p.reducido, 400); assert.equal(p.parte, 0.4);
});

test("una copia válida va y vuelve; una dañada se rechaza con motivo", () => {
  const ej = SD.ejemplo(HOY);
  assert.deepEqual(SD.validar(JSON.parse(JSON.stringify(ej))), ej);
  const rompe = f => { const x = JSON.parse(JSON.stringify(ej)); f(x); return () => SD.validar(x); };
  assert.throws(() => SD.validar({}), /no es una copia/);
  assert.throws(rompe(x => { x.deudas[0].id = '"><img>'; }), /identificador/);
  assert.throws(rompe(x => { x.deudas[1].saldoInicial = "9"; }), /saldo/);
  assert.throws(rompe(x => { x.deudas[1].vence = "2026-99-99"; }), /fecha/);
  assert.throws(rompe(x => { x.pagos[0].deudaId = "nadie"; }), /Pago 1/);
  assert.throws(rompe(x => { x.pagos[0].monto = 9e9; }), /superan/);
  assert.equal(SD.esc('<b a="1">'), "&lt;b a=&quot;1&quot;&gt;");
});

test("los pantallazos de una copia: solo imágenes JPEG de pagos que existen", () => {
  const pagos = [{ id: "p1" }], img = "data:image/jpeg;base64,/9j/4AAQ";
  assert.deepEqual(SD.validarRecibos(undefined, pagos), {});
  assert.deepEqual(SD.validarRecibos({ p1: img }, pagos), { p1: img });
  for (const malo of [{ otro: img }, { p1: "data:image/svg+xml;base64,AAAA" }, { p1: "javascript:alert(1)" }, { p1: 5 }, [img], "x"])
    assert.throws(() => SD.validarRecibos(malo, pagos), /dañados/);
});
