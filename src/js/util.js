/* Montos, fechas y texto. Sin DOM. */
(function (g) {
  "use strict";
  const SD = (g.SD = g.SD || {});

  SD.MONEDAS = {
    COP: ["Peso colombiano", "es-CO", 0], MXN: ["Peso mexicano", "es-MX", 2],
    USD: ["Dólar estadounidense", "es-US", 2], EUR: ["Euro", "es-ES", 2],
    PEN: ["Sol peruano", "es-PE", 2], CLP: ["Peso chileno", "es-CL", 0],
    ARS: ["Peso argentino", "es-AR", 2]
  };

  SD.esc = t => String(t).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  SD.dinero = function (n, moneda) {
    const m = SD.MONEDAS[moneda] || SD.MONEDAS.COP;
    const t = new Intl.NumberFormat(m[1], { minimumFractionDigits: 0, maximumFractionDigits: m[2] })
      .format(Math.abs(n));
    const signo = n < 0 && /[1-9]/.test(t) ? "−" : "";
    return signo + (moneda === "EUR" ? t + " €" : moneda === "PEN" ? "S/ " + t : "$" + t);
  };
  SD.numero = (n, dec = 1) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: dec }).format(n);
  SD.porcentaje = (n, dec = 0) => SD.numero(n * 100, dec) + "%";

  /* Acepta 1.500.000 · 1,500,000 · 1500000 · 1.500,50 · 1,500.50. Devuelve null si no es un monto.
     Un separador único seguido de 3 cifras es de miles; seguido de 1 o 2, es decimal. */
  SD.leerMonto = function (txt) {
    let s = String(txt == null ? "" : txt).replace(/S\/|[\s$€]/g, "");
    if (!/^\d[\d.,]*$/.test(s)) return null;
    const ult = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
    if (ult >= 0) {
      const sep = s[ult], cola = s.length - ult - 1;
      const decimal = s.split(sep).length === 2 && cola >= 1 && cola <= 2;
      const entero = decimal ? s.slice(0, ult) : s;
      if (!/^\d+$/.test(entero) && !/^\d{1,3}([.,])\d{3}(\1\d{3})*$/.test(entero)) return null;
      s = entero.replace(/[.,]/g, "") + (decimal ? "." + s.slice(ult + 1) : "");
    }
    const n = Number(s);
    return Number.isFinite(n) && n <= 1e13 ? n : null;
  };
  SD.leerTasa = function (txt) {
    const s = String(txt == null ? "" : txt).replace(/[\s%]/g, "").replace(",", ".");
    return /^\d+(\.\d+)?$/.test(s) && Number(s) <= 1000 ? Number(s) : null;
  };

  /* Las fechas son textos AAAA-MM-DD; se calculan en UTC para que la zona horaria no corra un día. */
  const p2 = n => String(n).padStart(2, "0");
  const utc = f => { const [a, m, d] = f.split("-").map(Number); return Date.UTC(a, m - 1, d); };
  SD.esFecha = f => {
    if (typeof f !== "string" || !/^(19|20|21)\d\d-\d\d-\d\d$/.test(f)) return false;
    const t = utc(f);
    return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === f;
  };
  SD.hoy = () => { const d = new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };
  SD.dias = (desde, hasta) => Math.round((utc(hasta) - utc(desde)) / 864e5);
  SD.sumarDias = (f, n) => new Date(utc(f) + n * 864e5).toISOString().slice(0, 10);
  SD.sumarMeses = function (f, n) {
    const [a, m, d] = f.split("-").map(Number);
    const t = a * 12 + m - 1 + n, an = Math.floor(t / 12), me = t - an * 12;
    return an + "-" + p2(me + 1) + "-" + p2(Math.min(d, new Date(Date.UTC(an, me + 1, 0)).getUTCDate()));
  };
  const fmt = o => { const f = new Intl.DateTimeFormat("es-CO", Object.assign({ timeZone: "UTC" }, o)); return x => f.format(utc(x)); };
  SD.fechaCorta = fmt({ day: "numeric", month: "short" });
  SD.fechaLarga = fmt({ day: "numeric", month: "long", year: "numeric" });
  SD.mesLargo = fmt({ month: "long", year: "numeric" });
  SD.mesCorto = fmt({ month: "short", year: "numeric" });

  SD.plural = (n, uno, varios) => n + " " + (n === 1 ? uno : varios);
  SD.duracion = function (meses) {
    const a = Math.floor(meses / 12), m = meses % 12;
    return [a && SD.plural(a, "año", "años"), (m || !a) && SD.plural(m, "mes", "meses")].filter(Boolean).join(" y ");
  };
})(typeof window !== "undefined" ? window : globalThis);
