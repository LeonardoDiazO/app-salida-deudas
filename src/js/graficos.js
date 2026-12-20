/* Los cuatro gráficos (Chart.js) y sus tablas equivalentes. */
(function (SD) {
  "use strict";
  const $ = id => document.getElementById(id), vivos = {};
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const corto = t => t.length > 16 ? t.slice(0, 15) + "…" : t;

  function pinta(id, type, data, options) {
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const op = Object.assign({ responsive: true, maintainAspectRatio: false, animation: quieto ? false : { duration: 250 } }, options);
    if (vivos[id]) { vivos[id].data = data; vivos[id].options = op; vivos[id].update(); }
    else vivos[id] = new Chart($(id), { type, data, options: op });
  }

  SD.vistaGraficos = function ({ diag, esc: e, estados, hoy, m, moneda, horizonte, hayPrueba }) {
    const b = diag.base, act = diag.activas;
    const tinta = css("--tinta"), t2 = css("--tinta2"), linea = css("--linea"), papel = css("--fondo");
    Chart.defaults.color = t2;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.font.size = 14;
    const compacto = new Intl.NumberFormat(SD.MONEDAS[moneda][1], { notation: "compact", maximumFractionDigits: 1 });
    const ejeDinero = { beginAtZero: true, grid: { color: linea }, border: { display: false }, ticks: { maxTicksLimit: 6, callback: v => compacto.format(v) } };
    const leyenda = { position: "top", align: "start", labels: { color: tinta, boxWidth: 14, boxHeight: 14 } };
    const filas = act.length, alto = n => Math.max(11, 4 + n * 3.6) + "rem";

    /* Línea: un plan que no termina se dibuja hasta 5 años, o hasta donde llegue el otro. */
    const H = Math.max(1, ...[b, e].map(r => r.termina ? r.meses : 60));
    const eti = Array.from({ length: H + 1 }, (_, k) => SD.mesCorto(SD.sumarMeses(hoy, k)));
    const serie = (r, label, color, dash) => ({ label, data: r.serie.slice(0, H + 1), borderColor: color, backgroundColor: color, borderWidth: 2, borderDash: dash, pointRadius: 0, pointHoverRadius: 5, pointStyle: "line", tension: 0 });
    const series = [serie(b, "Plan actual", css("--s1"), [])];
    if (hayPrueba) series.push(serie(e, "Tu prueba", css("--s2"), [7, 4]));
    pinta("g-linea", "line", { labels: eti, datasets: series }, {
      interaction: { mode: "index", intersect: false },
      scales: { y: ejeDinero, x: { grid: { display: false }, ticks: { maxTicksLimit: 8, maxRotation: 0 } } },
      plugins: { legend: Object.assign({ display: hayPrueba }, leyenda, { labels: Object.assign({}, leyenda.labels, { usePointStyle: true, pointStyleWidth: 28 }) }), tooltip: { callbacks: { label: c => c.dataset.label + ": " + m(c.parsed.y) } } }
    });
    const paso = Math.max(1, Math.ceil(H / 24)), val = (r, k) => k < r.serie.length ? m(r.serie[k]) : m(0);
    const ks = [];
    for (let k = 0; k <= H; k += paso) ks.push(k);
    if (ks[ks.length - 1] !== H) ks.push(H);
    $("tb-linea").innerHTML = SD.tabla(["Mes", "Plan actual"].concat(hayPrueba ? ["Tu prueba"] : []), ks.map(k => [eti[k], val(b, k)].concat(hayPrueba ? [val(e, k)] : [])));

    /* Barras antes y después */
    const foto = e.porDeuda[Math.min(horizonte, e.porDeuda.length - 1)] || {};
    const antes = act.map(d => d.saldo), luego = act.map(d => foto[d.id] || 0);
    $("g-barras").parentNode.style.height = alto(filas);
    const barra = (label, data, color) => ({ label, data, backgroundColor: color, borderRadius: 4, maxBarThickness: 18, categoryPercentage: .75, barPercentage: .9 });
    pinta("g-barras", "bar", { labels: act.map(d => corto(d.acreedor)), datasets: [barra("Hoy", antes, css("--s1")), barra("Después", luego, css("--s2"))] }, {
      indexAxis: "y", interaction: { mode: "index", axis: "y", intersect: false },
      scales: { x: ejeDinero, y: { grid: { display: false }, ticks: { color: tinta } } },
      plugins: { legend: leyenda, tooltip: { callbacks: { title: c => act[c[0].dataIndex].acreedor, label: c => c.dataset.label + ": " + m(c.parsed.x) } } }
    });
    $("tb-barras").innerHTML = SD.tabla(["Deuda", "Hoy", "Después"], act.map((d, k) => [d.acreedor, m(antes[k]), m(luego[k])]));

    /* Dona: el color sigue a la deuda, no a su puesto. Desde la novena, se agrupan las menores. */
    const mayor = act.slice().sort((x, y) => y.saldo - x.saldo);
    const ver = mayor.length > 8 ? mayor.slice(0, 7) : mayor, resto = mayor.slice(ver.length);
    const usados = new Set(), color = {};
    for (const d of ver) { const k = estados.findIndex(x => x.id === d.id); if (k < 8) { color[d.id] = k; usados.add(k); } }
    for (const d of ver) if (!(d.id in color)) { let k = 0; while (usados.has(k)) k++; color[d.id] = k; usados.add(k); }
    const partes = ver.map(d => ({ n: d.acreedor, v: d.saldo, c: css("--s" + (color[d.id] + 1)) }));
    if (resto.length) partes.push({ n: "Otras " + resto.length, v: resto.reduce((s, d) => s + d.saldo, 0), c: css("--otras") });
    pinta("g-dona", "doughnut", { labels: partes.map(p => p.n), datasets: [{ data: partes.map(p => p.v), backgroundColor: partes.map(p => p.c), borderColor: papel, borderWidth: 2 }] }, {
      cutout: "62%", plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => m(c.parsed) + " (" + SD.porcentaje(c.parsed / diag.deuda, 1) + ")" } } }
    });
    $("ley-dona").innerHTML = partes.map(p => '<li><i style="background:' + p.c + '"></i><span>' + SD.esc(p.n) + '</span><strong class="cifra">' + SD.porcentaje(p.v / diag.deuda, 1) + "</strong></li>").join("");

    /* Línea de tiempo: días desde hoy en X, una fila por deuda en Y. */
    const ven = SD.vencimientos(act, hoy, 60), fila = id => act.findIndex(d => d.id === id);
    const min = Math.max(-60, Math.min(-3, ...ven.map(v => v.en - 3)));
    const puntos = (label, lista, c, forma) => ({ type: "scatter", label, data: lista.map(v => ({ x: v.en, y: fila(v.id), v })), backgroundColor: c, borderColor: c, pointStyle: forma, pointRadius: 7, pointHoverRadius: 9, clip: false });
    $("g-tiempo").parentNode.style.height = alto(filas);
    pinta("g-tiempo", "scatter", { datasets: [
      puntos("Por vencer", ven.filter(v => v.en >= 0), css("--s1"), "circle"),
      puntos("Vencida", ven.filter(v => v.en < 0), css("--critico"), "triangle"),
      { type: "line", label: "Hoy", data: [{ x: 0, y: -.5 }, { x: 0, y: filas - .5 }], borderColor: t2, backgroundColor: t2, borderWidth: 1, borderDash: [4, 4], pointRadius: 0, pointHitRadius: 0, pointStyle: "line" }
    ] }, {
      scales: {
        x: { type: "linear", min, max: 60, grid: { display: false }, ticks: { stepSize: 10, maxTicksLimit: 9, maxRotation: 0, callback: v => SD.fechaCorta(SD.sumarDias(hoy, Math.round(v))) } },
        y: { type: "linear", min: -.5, max: filas - .5, reverse: true, border: { display: false }, grid: { color: linea }, afterBuildTicks: a => { a.ticks = act.map((_, value) => ({ value })); }, ticks: { color: tinta, autoSkip: false, callback: v => act[v] ? corto(act[v].acreedor) : "" } }
      },
      plugins: { legend: Object.assign({}, leyenda, { labels: Object.assign({ usePointStyle: true }, leyenda.labels) }),
        tooltip: { filter: i => i.datasetIndex < 2, callbacks: { label: c => c.raw.v.acreedor + ": " + m(c.raw.v.monto) + ", " + SD.fechaLarga(c.raw.v.fecha) } } }
    });
    $("tb-tiempo").innerHTML = ven.length ? SD.tabla(["Fecha", "Deuda", "Cuota", "Estado"], ven.map(v => [SD.fechaLarga(v.fecha), v.acreedor, m(v.monto), v.en < 0 ? "Vencida hace " + SD.plural(-v.en, "día", "días") : v.en === 0 ? "Vence hoy" : "Faltan " + SD.plural(v.en, "día", "días")]))
      : "<p>Ninguna deuda tiene fecha de vencimiento en este periodo.</p>";
  };
})(window.SD);
