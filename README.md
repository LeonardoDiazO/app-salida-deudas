# Salida de deudas

Página para que cualquier persona registre sus deudas, vea cuándo termina de pagar y compare qué le
conviene pagar primero. Todo se calcula en el navegador: no hay cuentas, servidor ni envío de datos.

## Usarla

En línea: <https://leonardodiazo.github.io/app-salida-deudas/>

O abre `index.html` en el navegador, o sírvela en local:

```bash
python -m http.server 8080 --bind 127.0.0.1
```

Los datos y los pantallazos de los pagos quedan en ese navegador. Para pasarlos a otro equipo, usa **Ajustes y copia**.

## Desarrollo

```bash
npm test          # pruebas del cálculo (Node 18 o superior, sin instalar nada)
npm install && npm run vendor   # solo para actualizar vendor/chart.umd.js
```

| Qué | Dónde |
|---|---|
| Montos, fechas y monedas | `src/js/util.js` |
| Saldos, vencimientos y simulación | `src/js/finanzas.js` |
| Semáforo, prioridades, recomendación e insights | `src/js/analisis.js` |
| Validación, copia, ejemplo y guardado | `src/js/datos.js` |
| Pantallazos de los pagos (IndexedDB) | `src/js/recibos.js` |
| HTML de cada sección | `src/js/vista.js` |
| Gráficos (Chart.js 4.6.3, MIT) | `src/js/graficos.js` |
| Estado, eventos y formularios | `src/js/main.js` |

Las reglas de cálculo y las decisiones están en [docs/ANALISIS.md](docs/ANALISIS.md). Si cambias una
regla, cambia también su prueba y el texto de "Cómo se calcula".

## Publicarla

GitHub Pages publica la rama `main` tal cual: cada push actualiza el sitio en un par de minutos.
