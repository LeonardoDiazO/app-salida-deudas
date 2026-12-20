/* HTML de cada sección. Recibe datos ya calculados; todo texto de la persona pasa por SD.esc. */
(function (SD) {
  "use strict";
  const $ = id => document.getElementById(id), esc = SD.esc;
  const EST = ' <span class="est" title="Depende de una tasa que no has registrado">estimado</span>';
  const est = si => si ? EST : "";
  const formula = lista => "<details><summary>Cómo se calcula</summary><ul>" + lista.map(t => "<li>" + t + "</li>").join("") + "</ul></details>";
  const CHULO = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8.5 3.2 3.2L13 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const NUNCA = "No termina";
  SD.tabla = (cab, filas) => "<table><thead><tr>" + cab.map(c => '<th scope="col">' + esc(c) + "</th>").join("") +
    "</tr></thead><tbody>" + filas.map(f => "<tr>" + f.map(c => "<td>" + esc(c) + "</td>").join("") + "</tr>").join("") + "</tbody></table>";

  const fechaDe = (hoy, r) => SD.mesLargo(SD.sumarMeses(hoy, r.meses));

  SD.vistaSalida = function ({ diag, esc: e, hoy, hayPrueba }) {
    const b = diag.base;
    let titulo, sub = "";
    if (!diag.activas.length) titulo = "No debes nada. Terminaste.";
    else if (e.termina && e.meses === 0) titulo = "Con esos abonos quedas libre de deudas hoy";
    else if (e.termina) titulo = "Quedas libre de deudas en " + fechaDe(hoy, e);
    else titulo = "Con lo que pagas hoy, la deuda no se acaba";
    if (e.termina && e.meses > 0) sub = "Faltan " + SD.duracion(e.meses) + (hayPrueba ? " en el escenario que estás probando" : " con tu plan actual") + "." +
      (b.termina && b.meses > e.meses ? " Son " + SD.duracion(b.meses - e.meses) + " menos que con tu plan actual." : !b.termina ? " Con tu plan actual no terminarías." : "");
    else if (!e.termina) sub = "Hay cuotas que no alcanzan a cubrir los intereses. Prueba con un extra mensual.";

    const llenos = e.termina ? e.meses : 0, fin = e.termina ? Math.max(e.meses, b.meses || 0) : 0;
    let cal = "";
    if (fin) {
      const cierra = {};
      e.deudas.forEach(d => { if (d.mesCierre) (cierra[d.mesCierre] = cierra[d.mesCierre] || []).push(d.acreedor); });
      const anios = {};
      for (let k = 1; k <= fin; k++) {
        const f = SD.sumarMeses(hoy, k), a = f.slice(0, 4);
        (anios[a] = anios[a] || []).push([k, Number(f.slice(5, 7)), f]);
      }
      const claves = Object.keys(anios), TOPE = 15;
      cal = '<div class="meses" role="img" aria-label="' + esc(SD.plural(llenos, "mes", "meses") + " por pagar" + (fin > llenos ? " y " + (fin - llenos) + " que te ahorras" : "")) + '">' +
        claves.slice(0, TOPE).map(a => '<div class="anio"><b>' + a + "</b>" + anios[a].map(([k, m, f]) => {
          const c = cierra[k];
          return '<i style="grid-column:' + (m + 1) + '" class="' + (k <= llenos ? "debe" : "libre") + '" title="' +
            esc(SD.mesLargo(f) + (k > llenos ? ": ya no pagas" : c ? ": cierras " + c.join(", ") : "")) + '">' + (k <= llenos && c ? CHULO : "") + "</i>";
        }).join("") + "</div>").join("") + "</div>" +
        (claves.length > TOPE ? "<p class=\"nota\">Y " + SD.plural(claves.length - TOPE, "año", "años") + " más.</p>" : "") +
        '<ul class="claves"><li>Cada casilla es un mes por pagar</li><li>' + CHULO + ' cierras una deuda</li>' + (fin > llenos ? "<li>Casilla tachada: mes que te ahorras</li>" : "") + "</ul>";
    }
    $("salida").innerHTML = '<h1 id="t-salida">' + esc(titulo) + (e.termina && e.meses ? est(e.estimado) : "") + "</h1><p>" + esc(sub) + "</p>" + cal;
  };

  SD.vistaSalud = function ({ diag, estados, hoy, m, config }) {
    const T = { verde: "Verde: vas bien", amarillo: "Amarillo: con cuidado", rojo: "Rojo: necesita atención", pendiente: "Escribe tu ingreso para ver el semáforo" };
    const nivel = diag.nivel, b = diag.base;
    const luz = n => "<i" + (n === nivel ? ' class="' + n + '"' : "") + "></i>";
    const fila = (t, v) => "<div><dt>" + t + '</dt><dd class="cifra">' + v + "</dd></div>";
    $("salud").innerHTML =
      '<p class="semaforo"><span class="luces" aria-hidden="true">' + ["rojo", "amarillo", "verde"].map(luz).join("") + "</span>" + T[nivel] + "</p>" +
      diag.senales.map(s => "<p>" + esc(s.texto) + "</p>").join("") +
      '<dl class="datos">' + fila("Deuda total", m(diag.deuda)) + fila("Cuotas al mes", m(diag.cuotas)) +
      fila("Ingreso que se va en cuotas", diag.carga === null ? "Falta tu ingreso" : SD.porcentaje(diag.carga, 1)) +
      fila("Tiempo para quedar libre", b.termina ? SD.duracion(b.meses) + est(b.estimado) : NUNCA) +
      fila("Deudas vencidas", diag.vencidas.length ? diag.vencidas.length + " (hasta " + SD.plural(diag.vencidas[0].diasAtraso, "día", "días") + ")" : "Ninguna") + "</dl>" +
      formula([
        "Deuda total = suma de saldo registrado − pagos: " + (estados.map(e => m(e.saldoInicial) + " − " + m(e.pagado)).join(" + ") || "0") + " = " + m(diag.deuda),
        "Ingreso en cuotas = cuotas al mes ÷ ingreso" + (diag.carga === null ? "" : " = " + m(diag.cuotas) + " ÷ " + m(config.ingreso) + " = " + SD.porcentaje(diag.carga, 1)) + ". Verde: menos de 30%. Amarillo: 30% a 40%. Rojo: más de 40%.",
        "También es rojo si hay una deuda vencida o una que no termina con su cuota.",
        "Tiempo = cada mes se suma el interés al saldo y se resta la cuota, hasta que todas llegan a cero.",
        "Días de atraso = hoy (" + SD.fechaLarga(hoy) + ") − fecha de la cuota más antigua sin pagar."
      ]);
  };

  const ICONO = {
    alerta: '<svg viewBox="0 0 20 20" role="img" aria-label="Urgente"><path d="M10 1 19 18H1Z" fill="var(--critico)"/><path d="M10 7v5m0 2v2" stroke="#fff" stroke-width="2"/></svg>',
    aviso: '<svg viewBox="0 0 20 20" role="img" aria-label="Atención"><circle cx="10" cy="10" r="9" fill="var(--alerta)"/><path d="M10 5v5l3 2" stroke="#17213c" stroke-width="2" fill="none"/></svg>',
    dato: '<svg viewBox="0 0 20 20" role="img" aria-label="Dato"><circle cx="10" cy="10" r="9" fill="var(--calco)"/><path d="M10 9v6m0-10v2" stroke="var(--sobre-calco)" stroke-width="2"/></svg>'
  };
  SD.vistaInsights = lista => {
    $("insights").innerHTML = lista.map(i => "<li>" + ICONO[i.tipo] + "<span>" + esc(i.texto) + "</span></li>").join("") || "<li><span></span><span>Nada pendiente por ahora.</span></li>";
  };

  SD.vistaDeudas = function ({ estados, metricas, deudas, m, hoy }) {
    const botones = (id, pagada) => '<div class="acciones">' + (pagada ? "" : '<button type="button" class="btn discreto" data-accion="pagar" data-id="' + id + '">Registrar pago</button>') +
      '<button type="button" class="btn discreto" data-accion="editar" data-id="' + id + '">Editar</button>' +
      '<button type="button" class="btn discreto peligro" data-accion="borrar-deuda" data-id="' + id + '">Borrar</button></div>';
    const dato = (t, v) => "<div><dt>" + t + '</dt><dd class="cifra">' + v + "</dd></div>";
    $("deudas").innerHTML = metricas.map(x => {
      const e = estados.find(e => e.id === x.id), d = deudas.find(d => d.id === x.id);
      const tasa = e.sinTasa ? "Sin registrar" : SD.numero(d.tasa, 3) + "% " + (d.tipoTasa === "EA" ? "E.A." : "mensual");
      return '<article class="deuda"><div><h3>' + x.prioridad + ". " + esc(e.acreedor) + '</h3><p class="saldo cifra">' + m(e.saldo) + "</p>" +
        (e.vencida ? '<p class="mora">Vencida hace ' + SD.plural(e.diasAtraso, "día", "días") + "</p>" : "<p>" + (e.vence ? "Vence el " + SD.fechaLarga(e.vence) : "Sin fecha de vencimiento") + "</p>") +
        botones(e.id) + "</div><div><p>" + esc(x.porque) + "</p><dl>" +
        dato("Cuota mensual", e.cuota ? m(e.cuota) : "Sin cuota") + dato("Tasa", tasa) +
        dato("Cuotas que faltan", x.cuotasFaltan === null ? "Sin cuota" : SD.numero(x.cuotasFaltan)) +
        dato("Alivio por cada $100", "$" + SD.numero(x.alivio) + " al mes") +
        dato("La cierras en", x.meses ? SD.mesCorto(SD.sumarMeses(hoy, x.meses)) + est(e.sinTasa) : NUNCA) +
        dato("Intereses restantes", e.sinTasa ? "Falta la tasa" : x.intereses === null ? NUNCA : m(x.intereses)) + "</dl>" +
        formula([
          "Saldo = " + m(e.saldoInicial) + " registrado − " + m(e.pagado) + " en pagos = " + m(e.saldo),
          e.cuota ? "Cuotas que faltan = " + m(e.saldo) + " ÷ " + m(e.cuota) + " = " + SD.numero(x.cuotasFaltan, 2) + ", sin contar intereses." : "Sin cuota no se puede dividir el saldo.",
          "Alivio = cuota ÷ saldo × 100 = $" + SD.numero(x.alivio, 2) + " de cuota por cada $100 pagados.",
          e.sinTasa ? "Los intereses necesitan la tasa: agrégala con Editar."
            : "Intereses = suma de saldo × " + SD.porcentaje(e.i, 3) + " de cada mes" + (x.meses ? ", durante " + SD.plural(x.meses, "mes", "meses") : "") + "." +
              (d.tipoTasa === "EA" ? " Tasa mensual = (1 + " + SD.numero(d.tasa, 3) + "%)^(1/12) − 1." : "")
        ]) + "</div></article>";
    }).join("") + estados.filter(e => !e.saldo).map(e => '<article class="deuda pagada"><div><h3>' + esc(e.acreedor) + "</h3><p>Liquidada. Pagaste " + m(e.pagado) + ".</p></div>" + botones(e.id, true) + "</article>").join("");
  };

  SD.vistaAbonos = function (activas, abonos, m, texto) {
    $("abonos").innerHTML = activas.map(e => '<div class="abono"><label for="ab-' + e.id + '">' + esc(e.acreedor) + "<small>Debes " + m(e.saldo) + '</small></label><input id="ab-' + e.id +
      '" data-abono="' + e.id + '" inputmode="decimal" autocomplete="off" placeholder="0" value="' + (abonos[e.id] ? esc(texto(abonos[e.id])) : "") +
      '"><button type="button" class="btn discreto" data-accion="abonar-todo" data-id="' + e.id + '" aria-label="Abonar todo a ' + esc(e.acreedor) + '">Todo</button><small class="error" id="eab-' + e.id + '"></small></div>').join("");
  };

  SD.vistaResultado = function ({ diag, esc: e, hoy, m, hayPrueba, extra, reinvertir, estrategia }) {
    const b = diag.base, salida = r => r.termina ? (r.meses ? SD.mesCorto(SD.sumarMeses(hoy, r.meses)) : "Hoy") : NUNCA;
    let titulo = "Escribe un abono o mueve el extra mensual para comparar";
    const menosMeses = b.termina && e.termina ? b.meses - e.meses : null;
    const menosInt = b.termina && e.termina ? b.intereses - e.intereses : null;
    if (hayPrueba) {
      if (!e.termina) titulo = "Aún no alcanza para terminar de pagar";
      else if (!b.termina) titulo = "Así sí terminas de pagar";
      else {
        const p = [];
        if (menosMeses > 0) p.push("terminas " + SD.duracion(menosMeses) + " antes");
        if (menosInt >= 1) p.push("ahorras " + m(menosInt) + " en intereses");
        titulo = p.length ? (p.join(" y ").replace(/^./, c => c.toUpperCase())) : "No cambia la fecha ni los intereses";
      }
    }
    const tr = (t, x, y, z) => '<tr><th scope="row">' + t + "</th><td>" + x + "</td><td>" + y + "</td><td>" + z + "</td></tr>";
    const E = est(b.estimado || e.estimado);
    $("efecto").textContent = hayPrueba ? titulo + "." : "Muévelo y mira cómo cambia la fecha.";
    $("resultado").innerHTML = "<h3>" + esc(titulo) + (hayPrueba && e.termina ? E : "") + '</h3><div class="tabla"><table><thead><tr><td></td><th scope="col">Plan actual</th><th scope="col">Tu prueba</th><th scope="col">Diferencia</th></tr></thead><tbody>' +
      tr("Fecha de salida" + E, salida(b), salida(e), menosMeses === null ? "—" : menosMeses === 0 ? "Igual" : SD.plural(menosMeses, "mes", "meses") + " menos") +
      tr("Intereses" + E, b.termina ? m(b.intereses) : NUNCA, e.termina ? m(e.intereses) : NUNCA, menosInt === null ? "—" : menosInt < 1 ? "Igual" : m(menosInt) + " menos") +
      tr("Cuotas al mes", m(diag.cuotas), m(e.cuotaResultante), diag.cuotas === e.cuotaResultante ? "Igual" : m(diag.cuotas - e.cuotaResultante) + " menos") +
      "</tbody></table></div>" + formula([
        "Plan actual: cada deuda paga su cuota y, al cerrarse, esa cuota queda libre.",
        "Tu prueba: hoy restas " + m(e.abonado) + " de los saldos y cada mes agregas " + m(extra) + " a la primera deuda según " + SD.ESTRATEGIAS[estrategia].nombre.toLowerCase() + (reinvertir ? ", más las cuotas que se van liberando." : "."),
        "Cuotas al mes = suma de las cuotas de las deudas que siguen abiertas, sin el extra.",
        "Cada mes: saldo + saldo × tasa mensual − pagos."
      ]);
  };

  SD.vistaComparador = function ({ comp, hoy, m, estrategia, extra, abonado }) {
    const rec = comp.elegida && SD.ESTRATEGIAS[comp.elegida].nombre, f0 = comp.filas[0];
    $("comparador").innerHTML = '<p class="recomienda">' + (rec ? "<strong>Te recomendamos " + rec.toLowerCase() + ".</strong> " : "") + esc(comp.razon) + "</p>" +
      '<div class="tabla"><table><thead><tr><th scope="col">Estrategia en uso</th><th scope="col">Quedas libre</th><th scope="col">Intereses</th><th scope="col">Primera deuda cerrada</th></tr></thead><tbody>' +
      comp.filas.map(f => "<tr" + (f.id === comp.elegida ? ' class="elegida"' : "") + '><td><label><input type="radio" name="estrategia" value="' + f.id + '"' + (f.id === estrategia ? " checked" : "") + "><strong>" +
        SD.ESTRATEGIAS[f.id].nombre + "</strong>" + (f.id === comp.elegida ? " Recomendada" : "") + "</label><small>" + SD.ESTRATEGIAS[f.id].idea + "</small></td><td data-t=\"Quedas libre\">" +
        (f.termina ? (f.meses ? SD.mesLargo(SD.sumarMeses(hoy, f.meses)) : "Hoy") + est(f.estimado) : NUNCA) + '</td><td data-t="Intereses">' + (f.termina ? m(f.intereses) + est(f.estimado) : NUNCA) + '</td><td data-t="Primera deuda cerrada">' +
        (f.primerCierre === null ? "Ninguna" : f.primerCierre === 0 ? "Hoy" : "En " + SD.plural(f.primerCierre, "mes", "meses") + est(f.estimado)) + "</td></tr>").join("") +
      "</tbody></table></div>" + formula([
        "Las tres pagan lo mismo cada mes: cuotas " + m(f0.cuotaResultante) + " + extra " + m(extra) + " = " + m(f0.presupuesto) + (abonado ? ", tras abonar hoy " + m(abonado) : "") + ". Cuando una deuda se cierra, su cuota pasa a la siguiente.",
        "Sin ninguna tasa registrada, o si las cuotas pasan del 40% del ingreso, se recomienda flujo de caja.",
        "En los demás casos, la de menos intereses. Si la diferencia es de 1% o menos, la que cierre antes la primera deuda."
      ]);
  };

  SD.vistaHistorial = function ({ prog, pagos, estados, m }) {
    const nombre = id => estados.find(e => e.id === id).acreedor;
    const meta = [.25, .5, .75, 1].find(x => prog.parte < x - 1e-9);
    $("historial").innerHTML = "<p>Has pagado <strong>" + m(prog.reducido) + "</strong> de " + m(prog.inicial) + ", el " + SD.porcentaje(prog.parte, 1) + ".</p>" +
      '<progress max="1" value="' + prog.parte + '" aria-label="Parte de la deuda ya pagada"></progress><div class="hitos" aria-hidden="true"><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>' +
      (meta ? "<p>Te faltan " + m(prog.inicial * meta - prog.reducido) + " para llegar al " + SD.porcentaje(meta) + ".</p>" : "<p>Pagaste todo lo que registraste.</p>") +
      formula(["Reducción = suma de pagos registrados ÷ suma de saldos registrados = " + m(prog.reducido) + " ÷ " + m(prog.inicial) + ".", "Si corriges el saldo de una deuda, su saldo registrado pasa a ser el nuevo saldo más lo que ya pagaste."]) +
      (pagos.length ? '<div class="tabla"><table><thead><tr><th scope="col">Fecha</th><th scope="col">Deuda</th><th scope="col">Pago</th><td></td></tr></thead><tbody>' +
        pagos.map((p, k) => [p, k]).sort(([a, i], [b, j]) => b.fecha.localeCompare(a.fecha) || j - i).map(([p]) => "<tr><td>" + SD.fechaLarga(p.fecha) + "</td><td>" + esc(nombre(p.deudaId)) + "</td><td>" + m(p.monto) +
          '</td><td><button type="button" class="btn discreto" data-accion="recibo" data-id="' + p.id + '" aria-label="' + (p.recibo ? "Ver" : "Agregar") + " pantallazo del pago a " + esc(nombre(p.deudaId)) + '">' + (p.recibo ? "Ver pantallazo" : "Agregar pantallazo") +
          '</button> <button type="button" class="btn discreto peligro" data-accion="borrar-pago" data-id="' + p.id + '" aria-label="Borrar el pago de ' + esc(m(p.monto) + " a " + nombre(p.deudaId)) + '">Borrar</button></td></tr>').join("") + "</tbody></table></div>"
        : "<p>Cuando registres un pago en una deuda, aparecerá aquí.</p>");
  };
})(window.SD);
