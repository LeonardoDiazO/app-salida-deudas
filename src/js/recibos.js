/* Pantallazos de los pagos. Van en IndexedDB porque localStorage no tiene espacio para imágenes.
   Un pantallazo por pago; la clave es el id del pago. */
(function (g) {
  "use strict";
  const SD = (g.SD = g.SD || {});
  const LADO = 2000, TOPE_MB = 25;

  function tienda(modo, hacer) {
    return new Promise((bien, mal) => {
      const abre = g.indexedDB.open("salida-deudas", 1);
      abre.onupgradeneeded = () => abre.result.createObjectStore("recibos");
      abre.onerror = () => mal(abre.error);
      abre.onsuccess = () => {
        const db = abre.result;
        let t, r;
        try { t = db.transaction("recibos", modo); r = hacer(t.objectStore("recibos")); } catch (e) { db.close(); return mal(e); }
        t.oncomplete = () => { db.close(); bien(r && r.result); };
        t.onabort = t.onerror = () => { db.close(); mal(t.error); };
      };
    });
  }

  const aTexto = blob => new Promise((bien, mal) => {
    const l = new FileReader();
    l.onload = () => bien(l.result); l.onerror = () => mal(l.error);
    l.readAsDataURL(blob);
  });

  /* Siempre se vuelve a dibujar: reduce el peso y descarta metadatos como la ubicación de la foto. */
  async function preparar(archivo) {
    if (archivo.size > TOPE_MB * 1048576) throw new Error("La imagen pesa más de " + TOPE_MB + " MB.");
    let mapa;
    try { mapa = await createImageBitmap(archivo); } catch (e) { throw new Error("Ese archivo no se puede abrir como imagen. Usa PNG o JPG."); }
    const k = Math.min(1, LADO / Math.max(mapa.width, mapa.height)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(mapa.width * k)); c.height = Math.max(1, Math.round(mapa.height * k));
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(mapa, 0, 0, c.width, c.height);
    mapa.close();
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
    if (!blob) throw new Error("No se pudo procesar la imagen.");
    return blob;
  }

  SD.recibos = {
    preparar,
    leer: id => tienda("readonly", s => s.get(id)),
    poner: (id, blob) => {
      /* Pide al navegador que no borre estos datos si le falta espacio. */
      if (g.navigator.storage && g.navigator.storage.persist) g.navigator.storage.persist().catch(() => {});
      return tienda("readwrite", s => s.put(blob, id));
    },
    quitar: ids => tienda("readwrite", s => { ids.forEach(id => s.delete(id)); }),
    /* Todo o nada: si algo falla, la transacción se deshace y quedan los anteriores. */
    reemplazar: mapa => tienda("readwrite", s => { s.clear(); Object.entries(mapa).forEach(([id, b]) => s.put(b, id)); }),
    exportar: async ids => {
      const r = {};
      for (const id of ids) { const b = await SD.recibos.leer(id); if (b) r[id] = await aTexto(b); }
      return r;
    },
    /* La página tiene prohibido usar fetch, así que el texto se decodifica a mano. */
    importar: async textos => {
      const r = {};
      for (const [id, t] of Object.entries(textos)) {
        const bytes = Uint8Array.from(atob(t.slice(t.indexOf(",") + 1)), c => c.charCodeAt(0));
        r[id] = await preparar(new Blob([bytes], { type: "image/jpeg" }));
      }
      return r;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
