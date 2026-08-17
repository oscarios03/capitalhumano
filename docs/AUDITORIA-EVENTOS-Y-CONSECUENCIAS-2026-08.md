# Auditoría de eventos, consecuencias e imprimibles — main

**Fecha:** 2026-08-16 · **Rama:** `main` · **Método:** 3 loops sobre el código real de
`app/js` ejecutado en un arnés Node con Supabase simulado (no re-implementación: se
invoca `generarNominaPeriodo`, `calcFiniquito`, `calcLiquidacion`,
`calcularDescuentosPeriodo`, `_saldoVacaciones`, etc. tal como corren en producción).

**Trabajador simulado:** Ricardo Molina Vega — ingreso **2024-08-16** (2 años exactos),
$9,000 quincenales ($600 diarios / $18,000 mensuales), jornada diurna L-V, zona general,
SBC 631.26, contrato indeterminado.

---

## 1. Inventario de eventos susceptibles de registro y sus consecuencias

### 1.1 Asistencia (`asistencia.tipo`, 11 valores)

| Evento | ¿Descuenta? | ¿Cotiza IMSS? | Otras consecuencias |
|---|---|---|---|
| `asistencia` | No | Sí | Habilita horas extra, prima dominical, prima festivo |
| `falta` | **Sí, 1 día** | No | Alerta `tres_faltas`; acta; causal Art. 47 fr. X |
| `falta_justif` | **Sí, 1 día** (regla de la empresa) | No | No alimenta el Art. 47 fr. X |
| `retardo` | No | Sí | Insumo de amonestación / acta (Art. 134 fr. IV) |
| `retardo_grave` | No | Sí | Idem, escalable a rescisoria |
| `incapacidad` | Suspende (Art. 42 fr. II) | No | Patrón cubre 3 primeros días de enf. general |
| `vacaciones` | No | Sí | Prima vacacional 25% (Art. 80) |
| `permiso_goce` | No | Sí | — |
| `permiso_sin` | **Sí, 1 día** | No | — |
| `descanso` | No | Sí | Se paga íntegro (Arts. 69-72) |
| `festivo` | No | Sí | Con `trabajo_festivo` → prima Art. 75 |
| Domingo trabajado | No | Sí | Prima dominical 25% (Art. 71) |
| `horas_extra` | No | Sí | 2× hasta tope semanal, 3× excedente (Arts. 67-68) |

### 1.2 Prestaciones devengadas
Vacaciones (Art. 76) · prima vacacional (Art. 80) · aguinaldo (Art. 87) ·
prima dominical (Art. 71) · prima festivo (Art. 75) · PTU (Arts. 117-131) ·
prima de antigüedad (Art. 162) · SDI/SBC (Art. 84 LFT, 27 LSS).

### 1.3 Descuentos
INFONAVIT · FONACOT · pensión alimenticia · préstamo de empresa · caja de ahorro ·
fondo de ahorro obrero · cuota obrera IMSS · ISR (Art. 96 LISR) · ajuste anual (Art. 97).

### 1.4 Alertas
`contrato_vencimiento` · `periodo_prueba` · `capacitacion_inicial` · `vacaciones_pendientes` ·
`aniversario` · `aguinaldo` · `ptu` · `prima_antiguedad_15` · `revision_salarial` ·
`nomina_por_pagar` · `tres_faltas` · `descuento_liquidado` · `vigencias_caducas` ·
`rit_no_depositado` · `aviso_privacidad_faltante`.

### 1.5 Imprimibles auditados
Recibo de nómina · constancia de vacaciones (Art. 81) · finiquito/liquidación ·
acta administrativa · aviso de rescisión Art. 47 · carátula PTU · aguinaldo.

---

## 2. Lo que quedó verificado como CORRECTO

| # | Comprobación | Resultado |
|---|---|---|
| P-1 | Faltas, faltas justificadas y permisos sin goce se descuentan 1 día cada uno | 3×$600 + $600 + $600 = $3,000 |
| P-2 | Permiso con goce y descanso **no** se descuentan | Paga 16/16 días naturales |
| P-3 | Retardos **no** generan descuento salarial (Art. 107 LFT prohíbe multas) | 6 retardos → $0 de deducción |
| P-4 | Horas extra: tope semanal sobre semana completa, no sobre la quincena | 14 h dobles, 0 triples |
| P-5 | Exención Art. 93 fr. I: 50% del extra, tope 5 SMG/semana | $1,050 de $2,100 |
| P-6 | Exención Art. 93 fr. XIV: 1 UMA por domingo, 15 UMA prima vacacional | $117.31 / $750 |
| P-7 | Tope Art. 110 fr. I (30% del excedente del mínimo) | $4,000 recortado a $1,282.32 |
| P-8 | Pensión alimenticia: prioridad 1, sin topes | Se aplica completa antes que todo |
| P-9 | Incapacidad suspende el salario y el patrón cubre 3 días de enf. general | 2 días suspendidos, $1,200 a cargo del patrón |
| P-10 | Factor de integración con los días del año EN CURSO (16, no 14) | 1.052055 |
| P-11 | Ventana de la alerta `tres_faltas` y su prescripción a 30 días | Vence 2026-09-24, desaparece después |
| P-12 | Cuadre aritmético neto = percepciones − deducciones | Exacto al centavo |

### 2.1 Loop 4 — horas extra, prima dominical y prima por día festivo a fondo

**Horas extra (Arts. 66-68 LFT · 93 fr. I LISR)**

| # | Comprobación | Resultado |
|---|---|---|
| A-1 | 12 h en una semana → 9 al doble + 3 al triple | Correcto (tope 2026 = 9 h) |
| A-2 | Importe 9×$75×2 + 3×$75×3 | $2,025.00 exacto |
| A-3 | Las horas al triple quedan 100% gravadas | Exento $675 = 50% de solo las dobles |
| A-5 | El tope sigue el Transitorio Cuarto de la reducción de jornada | 2026-27: 9 h · 2028: 10 · 2029: 11 · 2030: 12 |
| A-6 | Semana partida entre dos quincenas (lun 30-nov 6 h + mar 1-dic 6 h) | La quincena de diciembre paga 3 dobles + 3 triples: el contador **no** se reinicia |

**Prima dominical (Art. 71 LFT · 93 fr. XIV LISR)**

| # | Comprobación | Resultado |
|---|---|---|
| B-1 | 2 domingos trabajados × $600 × 25% | $300.00 |
| B-2 | Exención de **1 UMA por cada domingo**, no 1 por período | $234.62 |
| B-3 | Trabajador que descansa el lunes y labora domingo | Sí genera prima — es justo el supuesto del Art. 71 |
| B-4 | Domingo con retardo | Genera prima (sí prestó el servicio) |
| B-5 | Domingo marcado como falta | No genera prima |

**Prima por día festivo / inhábil (Arts. 74-75 LFT)**

| # | Comprobación | Resultado |
|---|---|---|
| C-1 | Festivo trabajado paga el doble **adicional** | $1,200; el día completo queda al triple ($1,800) |
| C-2 | Entra a la exención del Art. 93 fr. I junto con el tiempo extra | Exento $600 |
| C-4 | Festivo **no** trabajado: se paga el día sin prima | Correcto |
| C-5 | Festivo que además cae en domingo | Acumula ambas primas ($1,200 + $150) — correcto |

---

## 3. Hallazgos

### ALTA

**H-1 · El recibo de nómina no cuadra: conceptos que se pagan pero no se imprimen**
`app/js/pdfs.js:95-109` arma la tabla de percepciones con `salario_base`,
`monto_horas_extra`, `prima_dominical`, `prima_festivo`, `vales_despensa`, `bonos` y
`otros_ingresos`. `generarNominaPeriodo` (`app/js/nomina.js:2218`) suma además
`prima_vacacional` y `otrasPrestacionesMonto` (premios de puntualidad/asistencia, ayuda
de transporte), que **no tienen fila en el PDF**.

Escenario 1ª quincena de septiembre (5 días de vacaciones + premio $500 + transporte $300):

```
Salario base          7,800.00
Vales de despensa     1,200.00
Otros ingresos        1,200.00
SUMA DE FILAS        10,200.00
SUBTOTAL IMPRESO     11,750.00   ← descuadre de 1,550.00
```

El neto se calcula del subtotal, así que el importe pagado es correcto; lo que falla es
el documento que el trabajador firma (Art. 132 fr. VII y 804 LFT). Mismo defecto en el
otro camino de impresión, `app/js/nomina.js:3195`.

**H-2 · Vacaciones: el saldo no arrastra los ciclos anteriores**
`app/js/vacaciones.js:179-198` calcula `ganados = vacDaysForYear(cumplidos + 1)` y resta
solo lo gozado **dentro del ciclo vigente**. Consecuencia doble:
- concede los 16 días completos desde el primer día del 3er año (no proporcional);
- **borra** los 12 + 14 = 26 días de los ciclos 1 y 2 que nunca se tomaron.

| | Días |
|---|---|
| Devengado real (26 de ciclos cerrados + 1.32 proporcional − 5 gozados) | **22.32** |
| Lo que muestra la plataforma | **11** |

La constancia del Art. 81 (`app/js/pdfs.js:2814`, alimentada por
`vacaciones.js:365-402`) imprime ese mismo saldo subestimado en un documento firmado.

> El fix de arrastre está commiteado en una rama aparte y **no se ha mergeado a main**.

**H-3 · El finiquito omite por omisión las vacaciones acumuladas**
`app/js/bajas.js:444`: `vacacionesPendientes: vacGozadas ? 0 : (...)`, con
`vacGozadas = eid('baja-vac-gozadas')?.checked ?? true`. La casilla viene marcada, así
que el default es **0 días pendientes** y nadie los trae del módulo de vacaciones.

| Finiquito por renuncia al 2026-09-30 | Total |
|---|---|
| Default de la interfaz (0 pendientes) | $8,638.38 |
| Con los 26 días realmente devengados | $29,153.45 |
| **Omitido** | **$20,515.07** |

**H-4 · "Trabajadores en riesgo Art. 47 fr. X" se dispara con UNA falta**
`app/js/asistencia.js:667-669` filtra `v.fechas.length >= 1` bajo el encabezado
*"Trabajadores en riesgo — Art. 47 Fracc. X LFT"*. Desde ahí,
`generarActaDesdeAsistencia` (`asistencia.js:903-905`) redacta:

> *"El trabajador incurrió en 1 falta injustificada en los últimos 30 días, causal de
> rescisión conforme al Art. 47 Fracc. X de la Ley Federal del Trabajo."*

La propia aplicación transcribe la fracción como **"más de tres faltas"**
(`calculo.js:42`). Un acta rescisoria fundada en 1, 2 o 3 faltas es una rescisión
injustificada: la exposición es la liquidación completa ($108,309.21 en este escenario)
más salarios caídos.

**H-5 · La alerta `tres_faltas` también dispara con 3, no con más de tres**
Migración 48, bloque 10: `LAG(a.fecha, 2)` marca la **tercera** falta como causal y el
texto dice *"acumuló 3 o más faltas injustificadas… El derecho del patrón a rescindir…"*.
Mismo conflicto con el texto literal que la app cita.

**H-6 · La prima del Art. 75 es inalcanzable sin checador**
El motor calcula bien la prima por día festivo trabajado, pero depende de la bandera
`asistencia.trabajo_festivo`, que **solo escribe `registrar_checada()`** (migraciones 15 y
26) — es decir, el checador biométrico o el kiosco. La captura manual arma el registro en
`asistencia.js:549-563` (`_leerFila`) y esa función no incluye el campo.

La pantalla de asistencia sí tiene un tipo `festivo`, pero significa "día festivo que no se
trabajó": paga el día y no genera prima. **No existe forma de decir "festivo trabajado"
capturando a mano.** Una empresa sin checador —el caso normal en PyME— nunca paga la prima
del Art. 75: $1,200 por festivo laborado en este escenario, y son 8 descansos obligatorios
al año más el 1 de diciembre de cada relevo presidencial.

### MEDIA

**M-1 · Art. 73 LFT no está modelado**
Trabajar en el día de descanso semanal obliga a pagar, además del salario del descanso,
**un salario doble por el servicio** (Art. 73). El sistema solo paga la prima dominical
del 25% (Art. 71) y únicamente si el día es domingo. Con domingo 18 y sábado 24
trabajados: faltan $2,400 (2 días × 2 × $600). El caso análogo del Art. 75 (festivo)
sí está resuelto vía `trabajo_festivo` → `calcularPagoFestivo`.

**M-2 · "Acumulado del año" del recibo es el período actual**
`app/js/pdfs.js:180-192` imprime `recibo.acum_percepciones || recibo.total_percepciones`.
Las columnas `acum_percepciones` / `acum_isr` **no existen** en ninguna migración ni las
llena `_getNominaData` (`nomina.js:3241`), así que siempre cae al respaldo. La vista en
pantalla sí lo advierte ("Solo este período: no hay acumulado del ejercicio",
`nomina.js:2983`); el PDF no.

**M-3 · PTU: los "días trabajados" no son días trabajados**
`app/js/ptu.js:173` acumula `recibos_nomina.dias_laborados`, que son los días **pagados**
(naturales de vigencia menos incapacidad). Doble error frente al Art. 123:
- **no resta** las faltas injustificadas (quien faltó reparte igual que quien no);
- **sí resta** los días de incapacidad por riesgo de trabajo y maternidad, que el
  Art. 127 fr. IV manda contar como servicio activo.

**M-4 · Aguinaldo y vacaciones del finiquito se pagan sobre el SDI**
`calculo.js:1065-1070` y `1170-1175` multiplican vacaciones, prima vacacional y aguinaldo
por `sdi` en vez del salario diario. Los Arts. 76, 80 y 87 se pagan sobre la cuota diaria;
el SDI (Art. 84) es para indemnizaciones. Además es circular: el SDI ya contiene el factor
de aguinaldo. Sobrepaga y contradice a `nomina.js`, que sí usa `daily` para la prima
vacacional del período.

**M-5 · El período de aguinaldo colisiona con la nómina ordinaria**
`aguinaldo.js:166-171` crea un período 1–20 de diciembre **sin `tipo`**. Como
`generarNominaPeriodo` solo filtra por frecuencia cuando `opts.tipoPeriodo` viene
cargado, pulsar "Recalcular todo" sobre ese período genera recibos ordinarios de 20 días
para toda la plantilla y sobrescribe `total_percepciones` / `neto_pagar`, dejando
`aguinaldo_prop` huérfano: el trabajador cobra salario duplicado y pierde el aguinaldo.

**M-6 · El ajuste anual del ISR no se imprime**
`ajuste_anual.js:341-348` suma `ajuste_anual_isr` a `total_deducciones`, pero la tabla de
deducciones del PDF no tiene fila para él: en diciembre el recibo no cuadra por el importe
del ajuste (Art. 97 LISR).

**M-7 · El límite diario de horas extra no se aplica ni se advierte**
`clasificarHorasExtraPeriodo` solo controla el tope **semanal**, que es lo que dice
literalmente el Art. 68 ("exceda de nueve horas a la semana"). Pero el Art. 66 fija un
límite conjunto de **tres horas diarias** y tres veces por semana, y la captura manual
(`asistencia.js:559`) admite hasta **12 h en un solo día** sin advertencia alguna.

Comprobado: 8 h extra en un mismo día se pagan **todas al doble**. Es una lectura
defendible del Art. 68, pero la plataforma no avisa que esa jornada es ilegal de origen
y en juicio el excedente diario suele reclamarse al triple.

### BAJA

- **B-0** El docstring de `calculo.js:626-627` describe la prima dominical al revés ("cuando ese día corresponde a su jornada ordinaria de descanso"); el Art. 71 la concede a quien labora en domingo, típicamente porque descansa otro día. El **código está bien**, el comentario induce a error a quien lo mantenga.
- **B-1** `aguinaldo.js:41` usa días naturales del ejercicio; no descuenta faltas injustificadas.
- **B-2** El descuento INFONAVIT en modalidad VSM se calcula sobre `diasPagados` sin restar faltas.
- **B-3** `calcIMSSPatronal` prorratea la cuota fija de EyM por ausencias; el Art. 31 fr. I LSS la mantiene íntegra en ausencias menores a 8 días (solo afecta el costo informativo).
- **B-4** La liquidación de referencia no incluye salarios caídos (Art. 48), así que subestima el costo real de un juicio.

---

## 4. Plan de resolución

Orden por relación impacto/esfuerzo. Los cuatro primeros son cambios de una sola función.

### Fase 1 — Documentos que se firman (1 sesión)

**1. H-1 · Cuadrar el recibo.** En `nomina.js`, guardar la previsión social en un campo
propio (reutilizar `otras_percepciones` o añadir `prestaciones_monto` en una migración
nueva) y en `pdfs.js:95-109` agregar dos filas condicionales:
```js
if (+recibo.prima_vacacional > 0)
  percRows.push(['Prima vacacional', 'Art. 80 LFT', fmt(recibo.prima_vacacional)]);
(recibo.prestaciones_detalle || []).forEach(p => {
  if (+p.montoAplicado > 0) percRows.push([_labelPrestacion(p.tipo), 'Previsión social', fmt(p.montoAplicado)]);
});
```
Replicar en `nomina.js:3195`. **Cierra también M-6** añadiendo la fila del ajuste anual.

**2. M-2 · Acumulado real o rótulo honesto.** Lo simple: consultar en `_getNominaData` la
suma del ejercicio del mismo trabajador y llenar `acum_percepciones` / `acum_isr`. Lo
mínimo: cambiar el encabezado a "Este período" cuando no haya acumulado, igual que ya
hace la vista en pantalla.

### Fase 2 — Riesgo legal (1 sesión)

**3. H-4 y H-5 · Alinear el umbral con el texto que la app cita.** Decidir el criterio
(recomendado: **4 faltas**, que es lo que dice "más de tres") y aplicarlo en los tres
puntos: `asistencia.js:668` (`>= 4`), el texto de `generarActaDesdeAsistencia`, y el
bloque 10 de la migración 48 (`LAG(a.fecha, 3)`). Si se prefiere conservar el aviso
temprano, separar los rótulos: "seguimiento de faltas" para 1-3 y "causal de rescisión"
solo a partir de 4 — pero el acta nunca debe afirmar causal por debajo del umbral.

**4. H-3 · Traer el saldo real al finiquito.** En `bajas.js:_paramsDesdeForm`, invertir
el default y precargar el campo desde el saldo calculado:
```js
vacacionesPendientes: parseFloat(eid('baja-vac-pend')?.value) || 0,  // sin la compuerta vacGozadas
```
poblando `baja-vac-pend` al seleccionar trabajador con el saldo de vacaciones. Depende de
que H-2 esté resuelto para que el número sea el correcto.

**4-bis. H-6 · Hacer alcanzable la prima del Art. 75.** Es el cambio más barato de todos y
paga una prestación que hoy nadie cobra. En `asistencia.js:_leerFila`, añadir la bandera al
upsert manual:
```js
trabajo_festivo: !!document.getElementById(`fest-${trabId}`)?.checked,
```
con una casilla que solo se muestre cuando la fecha exista en `dias_festivos` (el caché de
`festivos.js` ya la tiene) y el tipo sea `asistencia`/`retardo`. Alternativa sin tocar la
UI: derivarlo en `generarNominaPeriodo` — si el día está en `dias_festivos` y el tipo es
`asistencia`/`retardo`, es festivo trabajado. Esto último se implementa en una línea y no
requiere migración, pero pierde el caso del festivo que la empresa concede sin laborar.

### Fase 3 — Vacaciones (1 sesión)

**5. H-2 · Mergear el arrastre.** El trabajo ya existe en la rama de vacaciones
(saldo = devengado proporcional + arrastre acumulativo FIFO). Es un merge, no un
desarrollo: revisar conflictos contra los cambios de Fase 1 y verificar que la constancia
del Art. 81 (`pdfs.js:2814`) tome el saldo nuevo.

### Fase 4 — Precisión de cálculo (1 sesión)

**6. M-1 · Art. 73.** Añadir `trabajo_descanso` (boolean) a `asistencia`, como ya existe
`trabajo_festivo`, y en `generarNominaPeriodo` calcular
`pagoDescanso = daily * 2 * diasDescansoTrabajados`, sumarlo a percepciones y a la base
de la exención del Art. 93 fr. I (junto a `primaFestivo`, que ya está ahí). Alternativa
sin migración: derivarlo de `diasLaborablesDe(t)` — si el día registrado como
`asistencia` no está en los días pactados, es descanso trabajado.

**7. M-3 · PTU.** Cambiar `ptu.js:173` de `dias_laborados` a
`dias_laborados − dias_falta − dias_permiso_sin + dias_incapacidad_riesgo`. Los tres
primeros ya son columnas del recibo; el último sale de `incapacidad_detalle` (migración 50).

**8. M-4 · Base de aguinaldo y vacaciones.** En `calcLiquidacion` y `calcFiniquito`,
cambiar `sdi` por `daily` en `vac`, `pv` y `ag`, y dejar `sdi` solo en `ic`,
`veintePorAnio` y `pa`. Actualizar las cadenas `calc:` de los `items` para que el PDF
muestre la base correcta. Revisar los casos de prueba de `docs/casos-prueba-fiscal.md`.

**9. M-5 · Blindar el período de aguinaldo.** Lo mínimo: marcar el período con
`tipo: 'aguinaldo'` y que `recalcularTodo` se niegue a correr sobre él. Lo correcto:
que `generarNominaPeriodo` conserve `aguinaldo_prop` y lo sume a `total_percepciones`.

### Fase 5 — Menores
B-1 a B-4 en una sola pasada; ninguno afecta el neto que cobra el trabajador salvo B-1
y B-2, ambos en favor del trabajador.

---

## 5. Estado de resolución — todas las fases aplicadas

Implementado y verificado con el mismo arnés que levantó los hallazgos
(`verif_final.js`: 16/16 comprobaciones en verde, incluida la regresión de lo que ya
estaba bien). Los scripts cargan sin error en navegador real.

| Hallazgo | Resuelto en | Cómo |
|---|---|---|
| **H-1** recibo descuadrado | `pdfs.js`, `nomina.js`, migración 52 | Filas nuevas de prima vacacional, previsión social (una por prestación), Art. 73 y ajuste anual. Columnas `pago_descanso`, `dias_descanso_trab`, `dias_festivo_trab`, `otras_prestaciones`. **Filas = subtotal, exacto** |
| **H-2** vacaciones sin arrastre | `vacaciones.js`, `pdfs.js` | Traído de la rama `claude/vacation-balance-virtualization-bug-b28ffc`. Saldo pasa de 11 a **22.32** días; la constancia del Art. 81 lleva anexo de ciclos anteriores con plazos Art. 81/516 |
| **H-3** finiquito sin pendientes | `bajas.js` | `_precargarArrastreVacaciones` precarga el arrastre exigible y desmarca la casilla. Recupera **$16,569.86** en el escenario |
| **H-4** riesgo 47-X con 1 falta | `asistencia.js`, `calculo.js` | `FALTAS_CAUSAL_47X = 4`. La sección pasa a "Seguimiento de faltas"; con 1-3 ofrece acta **formal** (Art. 134 fr. IV) y su texto apercibe en vez de afirmar la causal |
| **H-5** alerta con 3 faltas | migración 53 | `LAG(fecha, 2)` → `LAG(fecha, 3)`. Con 3 ya no dispara; con 4 sí, y prescribe 30 días después de la cuarta |
| **H-6** prima Art. 75 inalcanzable | `nomina.js` | Se deriva del calendario: día en `dias_festivos` capturado como asistencia/retardo = festivo trabajado. Sin migración ni cambio de UI |
| **M-1** Art. 73 no modelado | `calculo.js`, `nomina.js`, migración 52 | `calcularPagoDescansoSemanal`. Detecta el día fuera de `dias_semana`, excluye los que ya pagaron como festivo, entra a la exención del Art. 93 fr. I |
| **M-2** acumulado falso | `nomina.js`, `pdfs.js` | `_adjuntarAcumuladoEjercicio` suma los recibos del ejercicio. Sin datos, el rótulo cambia a "Importes de este período" con las fechas |
| **M-3** PTU con días pagados | `ptu.js` | Resta faltas y permisos sin goce; **regresa** los días de riesgo de trabajo y maternidad (Art. 127 fr. IV) |
| **M-4** aguinaldo/vacaciones sobre SDI | `calculo.js` | Pasan a salario diario (Arts. 76, 80, 87). El SDI queda en indemnización, 20 días/año y prima de antigüedad (Art. 89) |
| **M-5** período de aguinaldo | `aguinaldo.js`, `nomina.js`, migración 54 | `tipo='aguinaldo'`; `recalcularTodo` se niega a correr sobre él. La migración reclasifica los ya creados |
| **M-7** límite diario de HE | — | **No cambiado a propósito.** El Art. 68 habla de la semana y el motor lo aplica bien; el tope de 3 h/día del Art. 66 es una advertencia de UI pendiente de decidir |
| **B-0** docstring prima dominical | `calculo.js` | Corregido |
| **B-1** aguinaldo sin faltas | `aguinaldo.js` | Resta ausencias sin goce del ejercicio; la tabla muestra `(−N)` |
| **B-2** INFONAVIT VSM | `calculo.js`, `nomina.js` | Parámetro `diasDevengados`. El piso del Art. 110 sigue sobre el período completo (más protector) |
| **B-3** cuota fija IMSS | `calculo.js` | Íntegra en ausencias menores a 8 días (Art. 31 fr. I LSS) |
| **B-4** salarios caídos | `calculo.js` | `salariosCaidos` y `totalConSalariosCaidos`, **fuera** del total exigible |

### Migraciones por aplicar

Ninguna es destructiva y las tres son idempotentes. El código degrada solo si no están:
los importes salen correctos, solo no se guarda el desglose.

1. `52_migration_descanso_trabajado.sql` — columnas del Art. 73 y previsión social.
2. `53_fix_umbral_art47x.sql` — umbral de la alerta.
3. `54_migration_periodo_aguinaldo.sql` — `tipo='aguinaldo'` y reclasificación.

### Cambio de comportamiento a vigilar

**M-4 baja los importes de finiquito y liquidación.** El aguinaldo del escenario pasa de
$7,081.91 a $6,731.51 (−5.2%) y las vacaciones bajan en la misma proporción. Es la
corrección correcta —esas prestaciones se pagan sobre cuota diaria—, pero si hay
finiquitos ya firmados con la base anterior, no hay que recalcularlos: se pagó de más, no
de menos.

---

## 6. Cómo reproducir

Los tres loops viven en el scratchpad de la sesión:
`harness.js` (arnés que carga `app/js` real con Supabase simulado), `loop1.js`
(nómina con incidencias), `loop1b.js` (escenario rico + descuadre del PDF),
`loop2.js` (finiquito/liquidación, alertas, exenciones), `loop3.js` (reverificación).
