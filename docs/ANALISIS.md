# Análisis previo: Salida de deudas

Resultado de la mesa BMAD (análisis, producto, arquitectura, UX y pruebas). 19 de diciembre de 2026.

## Propósito

Que cualquier persona registre sus deudas y entienda, en lenguaje sencillo, cuándo termina de pagar y
qué le conviene pagar primero. La app no trae acreedores, montos ni ingresos fijos: los nombres del
requerimiento original eran un ejemplo.

## Dónde va

Repositorio propio. Ninguno de los proyectos existentes comparte su público, sus datos ni la condición de
calcular todo en el navegador, así que sumarla a uno de ellos solo mezclaría lógicas distintas.

## Decisiones de arquitectura

1. **Sitio estático, sin servidor ni cuentas.** Los datos quedan en el `localStorage` de cada navegador.
   Costo: no se sincronizan entre dispositivos y se pierden si se borran los datos del sitio. Se mitiga
   con copia de seguridad en archivo.
2. **JS clásico sin bundler** bajo `window.SD`. Chart.js es la única
   dependencia y va en `vendor/`, así que funciona sin conexión y no avisa a terceros.
3. **El cálculo no toca el DOM** (`util`, `finanzas`, `analisis`, `datos`) y se prueba con `node --test`.
4. **Nada derivado se guarda.** Saldo y vencimiento se calculan desde la deuda y sus pagos; borrar un
   pago deshace todo su efecto.

## Reglas de cálculo

- **Saldo** = saldo registrado − pagos registrados. Los intereses que cobre el acreedor después del
  registro no se suman solos: la persona corrige el saldo con su extracto.
- **Tasa mensual** = `(1 + EA)^(1/12) − 1` si la tasa es efectiva anual; directa si es mensual.
- **Sin tasa**: se usa la tasa supuesta de la configuración (0 % al inicio) y toda cifra que dependa de
  ella dice "estimado". Una tasa de 0 % escrita por la persona sí es un dato, no un vacío.
- **Mes simulado**: se causa el interés, luego se paga. Los abonos extraordinarios entran hoy.
- **Plan actual (base)**: cada deuda paga su cuota; la cuota liberada no se reutiliza.
- **Estrategias**: mismo presupuesto mensual para las tres; lo liberado pasa a la siguiente deuda.
  - Flujo de caja: mayor cuota liberada por peso pagado.
  - Avalancha: mayor tasa.
  - Bola de nieve: menor saldo.
- **Deuda que no termina**: si la cuota no cubre el interés, o pasan 600 meses, se dice; no se inventa
  una fecha.
- **Semáforo**: el peor de tres: cuotas/ingreso (<30 verde, 30–40 amarillo, >40 rojo), atrasos, y
  deudas que nunca terminan. Sin ingreso no se da verde.
- **Recomendación**: sin ninguna tasa o con cuotas sobre 40 % del ingreso, flujo de caja. En otro caso,
  la de menos intereses; si la diferencia es menor al 1 %, la que cierre antes la primera deuda.

## Pantallazos de los pagos

Cada pago admite una imagen, al registrarlo o después desde el historial. Se guarda en IndexedDB, porque
`localStorage` no tiene espacio para imágenes. Antes se redibuja a 2000 px como máximo, lo que reduce el
peso y quita metadatos. La copia de seguridad las incluye. La app no lee el monto de la imagen.

## Interpretaciones del requerimiento

- "Costo por liquidar" es el número de cuotas que faltan sin contar intereses.
- "Con $X más podrías cerrar…" es lo que falta tras el abono simulado o, si no hay, tras la próxima cuota.
- "Antes y después del plan" permite elegir el momento (tras los abonos, 3, 6, 12 o 24 meses), porque al
  final del plan todo es cero.

## Fuera de alcance

Cuentas, sincronización, recordatorios, seguros y comisiones dentro de la cuota, y asesoría financiera.

## Riesgos

| Riesgo | Respuesta |
|---|---|
| Fechas demasiado optimistas sin tasa | Etiqueta "estimado", aviso y tasa supuesta configurable |
| Nombre de acreedor con HTML, o copia manipulada | Todo texto se escapa y toda copia se valida |
| Montos escritos con puntos o comas | Lector de montos probado con ambos formatos |
| Vencimiento el día 31 | El día se ajusta al fin de mes y se recupera el mes siguiente |

## Referencias de experiencia de usuario

Se revisaron las páginas de Debt Payoff Planner, Debt Free y Undebt.it (tiendas, sitio y una reseña; no
se probaron las apps).

| Lo visto | Lo que hace esta app |
|---|---|
| La fecha libre de deudas es la cifra principal y cambia en vivo con el presupuesto | El titular es la fecha y el extra mensual está a su lado |
| Escribir todas las deudas a mano cansa | Solo tres datos obligatorios y "Guardar y agregar otra" |
| Hitos de 25, 50, 75 y 100 % motivan | Barra con hitos y cuánto falta para el siguiente |
| Quejas por datos perdidos | Copia en archivo, validación al abrirla y los datos dañados se apartan sin borrarse |
| Quejas por pagos que no se reflejan en el calendario | Saldo, vencimiento y fecha se recalculan desde los pagos |
| Publicidad y funciones de pago | Ninguna |
