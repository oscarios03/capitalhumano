# Segmentación de mercado y funnel de beta — Capital Humano MX

*Agosto 2026. Basado en el código real del producto (`app/js/`, 50 migraciones), en
`docs/ANALISIS-COMPETENCIA-Y-ROADMAP-2026.md` y en `docs/ESTRATEGIA-PRECIOS-MX.md`.*

---

## 0. Advertencia que condiciona todo lo demás

Tres brechas del producto definen a quién se le puede vender hoy y a quién no:

| Brecha | Consecuencia comercial |
|---|---|
| **No hay timbrado CFDI de nómina** | No puedes venderte como reemplazo del sistema de nómina de una empresa formal. Puedes venderte como **la capa legal y operativa que vive encima de lo que ya tienen**. El timbrado lo sigue haciendo su contador. Si un prospecto pide "quiero dejar ContPAQi", ese prospecto no es tuyo todavía. |
| **No hay firma con NOM-151** | Los documentos se firman a mano y se escanean al expediente. Es lo que hace hoy el 90% de la PyME mexicana, así que no descalifica — pero no presumas "firma digital" porque Sora te gana ahí. |
| **No hay portal del empleado** | Toda la captura la hace RH. Está bien hasta ~100 trabajadores; arriba de eso empieza a doler. |

Todo lo que sigue está construido para que estas tres brechas **no aparezcan en la
conversación de venta**, porque el segmento elegido no las necesita para arrancar.

Segunda advertencia, sobre el beta en sí: **los datos que necesitas para mejorar el
producto llegan en las primeras 3–5 semanas de uso real, no en 13.** Tres meses gratis es
más tiempo del que necesitas para aprender, y sin una fecha de cobro visible desde el día
uno, entrenas al usuario a esperar que sea gratis. La estructura de abajo respeta los tres
meses que pediste, pero concentra el aprendizaje en las semanas 1–6 y usa los meses 2 y 3
para convertir, no para seguir recolectando.

---

## 1. Segmentación por tamaño

El eje de tamaño lo define el producto mismo: los límites del plan (`21_migration_planes.sql`),
el costo económico del checador físico y el punto donde aparece una persona dedicada a RH.

| Rango | Veredicto | Razón |
|---|---|---|
| **1–9 trabajadores** | **No vender** | El dueño hace la nómina en Excel el domingo. No hay presupuesto ni dolor recurrente. Es público de **LiquidaLFT** (calculadora gratuita), no de la plataforma. Sirven para lista de correo, no para beta. |
| **10–19** | **Borde. Solo si hay rotación alta** | Un restaurante o una empresa de seguridad de 15 personas duele más que una oficina de 40. Filtra por rotación, no por tamaño. |
| **20–100** | **NÚCLEO. Aquí va todo el esfuerzo** | Ya existe "la persona de administración que también ve al personal". Ya hubo por lo menos un susto legal. No hay presupuesto para Worky ($3,950/mes a 50 trabajadores) ni Runa. El checador ZKTeco se paga solo. El plan PyME (50 trabajadores, 5 sucursales) y el Full les quedan sin fricción. |
| **100–250** | **Selectivo** | Alcanzable con plan Full y económicamente muy atractivo (a 150 trabajadores son ~$10/trabajador/mes). Pero empiezan a exigir portal del empleado y timbrado propio. Vender **solo** cuando el contacto es el dueño y el dolor que expresa es legal, no de nómina. |
| **250+** | **No vender todavía** | Ya tienen Worky/Runa/Buk. Exigen timbrado, portal, SSO, integración con ERP. El ciclo de venta te consume el año. |

**Punto dulce declarado: 25 a 80 trabajadores.**

### Segmento paralelo: despachos

Aparte del eje de tamaño existe un comprador distinto: **el despacho contable o el
despacho laboralista que lleva de 5 a 20 empresas PyME**. Ya tienes plan Despacho
(10 empresas), multi-empresa con RLS y una landing dedicada
([despachos-contables.html](app/landing/despachos-contables.html)).

Es el segmento **menos disputado del mercado**: Sora y LaboralSoft le venden al patrón,
Worky y Runa le venden a RH, nadie le vende bien al despacho. Y es multiplicador:
un despacho convencido arrastra entre 5 y 15 empresas, y esas empresas se quedan porque
quien las administra es el despacho, no ellas.

Para el beta, **2 de los 12 lugares deben ser despachos.**

---

## 2. Segmentación por sector

El criterio no es "qué industria suena bien" sino **qué tanto del producto que ya
construiste consume ese sector**. Los módulos que más valor entregan hoy son: checador y
kiosco, asistencia, actas y rescisiones, alertas de faltas Art. 47-X, kit de defensa,
bajas documentadas, contratos por obra/tiempo determinado y eventual.

Eso apunta a un perfil muy concreto: **mano de obra operativa, por turnos, con rotación
alta y con historial de conflictos individuales.** No a oficinas.

### Tier 1 — Encaje máximo (aquí van los primeros 60 correos)

| Sector | Por qué encaja | Módulos que consume desde el día 1 |
|---|---|---|
| **Manufactura ligera, metalmecánica, plástico, calzado, textil** | Corazón industrial del Bajío. Turnos, horas extra, incidencias diarias, sindicato o amenaza de él. Rotación de operarios del 40–80% anual. | Checador ZKTeco, asistencia, horas extra, actas, IMSS/SBC, contratos |
| **Alimentos y bebidas: restaurantes con 2+ sucursales, cocinas industriales, panificadoras** | Rotación extrema, propinas, jornadas partidas, faltas constantes, despidos frecuentes y mal documentados. | Kiosco (sin hardware), alertas Art. 47-X, actas, finiquitos, multi-sucursal |
| **Seguridad privada** | El sector con peor documentación laboral del país y el que más demandas recibe. Turnos 12×12, abandono de puesto, personal disperso en sitios de cliente. | Checador, actas de abandono, rescisiones, kit de defensa |
| **Limpieza, facility y mantenimiento** | Personal disperso en instalaciones del cliente, imposible de supervisar, altísima rotación. | Kiosco por sitio, asistencia, actas, contratos por obra |
| **Logística, transporte local y última milla** | Jornada real vs. jornada pagada, tiempos de espera, Art. 66–68, riesgo de reclamos de horas extra en bloque. | Asistencia, horas extra, resguardos (unidades, equipo) |
| **Agroindustria, empaque y agro de exportación** | Trabajo de temporada mal documentado es una bomba: el contrato eventual mal redactado se convierte en indeterminado. Ya tienes Art. 39-A/F verificados. | Contratos eventual/temporada, altas y bajas masivas, IMSS |

### Tier 2 — Buen encaje, ciclo de venta más largo

- **Construcción e instalaciones** — obra determinada (Art. 36), rotación altísima; pero cultura de informalidad y pagos en efectivo que el producto no acomoda bien.
- **Retail multi-sucursal** (tiendas, farmacias, refaccionarias, ferreterías) — multi-sucursal y checador sí, pero el dolor legal es menor.
- **Hotelería y salones de eventos** — estacionalidad y personal eventual; ciclo de decisión lento.
- **Call centers y BPO pequeños** — rotación brutal, pero suelen ser jóvenes y piden portal y app.

### Tier 3 — No perseguir por ahora

Corporativos de oficina, despachos de tecnología o software, agencias, sector salud
grande, gobierno, y cualquier empresa con **REPSE** (servicios especializados). Razones:
poca rotación, empleados de confianza, y lo que piden es justo lo que no tienes
(portal, app móvil, clima laboral, evaluación de desempeño, ICSOE-SISUB).

### Geografía

Tus landings ya dicen "empresas del Bajío". Es la decisión correcta y hay que
concentrarla, no diluirla: **León, Irapuato, Celaya, Salamanca, Querétaro, San Luis
Potosí, Aguascalientes.** Densidad industrial altísima en Tier 1, cultura empresarial
donde la referencia personal pesa más que el anuncio, y puedes ir a comer con un cliente
si hace falta. Un beta con 12 empresas a 90 minutos de distancia es operable; uno con
12 empresas repartidas en el país, no.

---

## 3. El disparador que más convierte

Por encima de tamaño y sector hay una señal que predice la compra mejor que ninguna otra:

> **La empresa recibió un citatorio de conciliación, perdió un juicio o pagó un convenio
> en los últimos 24 meses.**

Un patrón que acaba de pagar $200,000 por un despido mal documentado no necesita que le
expliques el Art. 784. Ese es el prospecto que cierra en una llamada.

**Señales que sí puedes detectar desde afuera:**

| Señal | Dónde se ve | Qué significa |
|---|---|---|
| Publica la misma vacante operativa 3+ veces en 6 meses | OCC, Computrabajo, Indeed, grupos de Facebook de empleo local | Rotación alta = altas y bajas constantes = dolor diario |
| 2 o más sucursales | Google Maps, su propio sitio | Multi-sucursal, control de asistencia imposible en Excel |
| Reseñas de exempleados quejándose de pagos, horas o descuentos | Indeed, Google, Facebook | Riesgo laboral vivo, probablemente ya con demandas |
| Estrato de personal 21–50 / 51–100 | **DENUE (INEGI)** | Filtro de tamaño oficial y gratuito |
| Crecimiento reciente de plantilla | LinkedIn, notas locales, anuncios de expansión | Están contratando rápido y documentando mal |

### Cómo construir la lista (concreto)

1. **DENUE del INEGI** (denue.inegi.org.mx) — es la herramienta. Filtras por actividad
   SCIAN y por **estrato de personal ocupado**, que corresponde casi exactamente a tu
   segmentación (11–30, 31–50, 51–100, 101–250). Descargas CSV con razón social,
   domicilio, teléfono y actividad. Gratis y oficial.
   SCIAN útiles: 31–33 (manufactura), 722 (restaurantes), 5616 (seguridad privada),
   5617 (limpieza), 484–492 (transporte), 1151/3114 (agro y empaque).
2. **Cámaras y clusters** — CANACINTRA delegaciones del Bajío, COPARMEX, CANIRAC
   (restaurantes), CANACO, clusters automotrices, asociaciones de seguridad privada.
   Los directorios de socios son públicos y son exactamente Tier 1. Además, un
   *speaking slot* en una sesión de cámara vale más que 500 correos.
3. **El correo no viene en DENUE.** Se completa con el sitio de la empresa, LinkedIn del
   contacto, o los patrones habituales (`rh@`, `recursoshumanos@`, `contacto@`,
   `administracion@`, `nombre.apellido@`). Verifica antes de enviar; una lista con 30% de
   rebotes te quema el dominio.

**Nota de realidad:** en este segmento —dueño de 55 años de una empresa de 60 personas en
Celaya— **WhatsApp y teléfono convierten mejor que el correo**. El correo sirve para
abrir la puerta y para dejar rastro; la conversión ocurre por llamada. Por eso cada
secuencia de abajo trae variante de WhatsApp.

---

## 4. Diseño del programa beta

### 4.1 Cupo y forma

**12 empresas: 10 operativas Tier 1 + 2 despachos.** No más. Con onboarding asistido y
llamadas quincenales, 12 ya son ~10 horas semanales tuyas. Cuarenta cuentas muertas no
producen datos; ocho cuentas vivas sí. El cupo limitado además es cierto, y la escasez
verdadera se nota en el correo.

### 4.2 El trato explícito

Un beta sin obligaciones no genera datos. Ponlo por escrito (una hoja, sin lenguaje de
contrato):

**Lo que recibe la empresa**
- Acceso total a la plataforma durante 3 meses, sin costo y sin tarjeta.
- Carga de su plantilla hecha por ti (ellos mandan Excel o layout del IMSS; tú lo subes).
- Capacitación inicial de 1 hora al equipo.
- Atención directa contigo por WhatsApp, sin ticket ni mesa de ayuda.
- **Precio de fundador:** 50% de descuento los primeros 12 meses de pago y 25% permanente
  después, si continúan al terminar el beta.
- Sus datos y sus documentos son suyos; si no continúan, se los entregas exportados.

**Lo que aporta la empresa**
- Cargar su plantilla real completa en la primera semana. No datos de prueba.
- Usar el sistema en al menos **dos periodos reales de nómina**.
- Una llamada de 20 minutos cada 15 días (6 llamadas en total).
- Reportar lo que falle, con el botón que ya trae la app.
- Autorizar que se midan sus datos de uso de forma agregada y anónima.
- Al final: 20 minutos para una carta o testimonio, si el producto les sirvió.

### 4.3 Lo que NO se promete (escríbelo tú antes de que lo pregunten)

- **Timbrado de CFDI de nómina.** El sistema calcula, genera recibos y exporta para tu
  contador; el timbrado lo sigue haciendo quien lo hace hoy. Decirlo en la primera
  llamada te ahorra tres semanas de un prospecto equivocado.
- Firma electrónica con NOM-151.
- Acceso de los trabajadores (portal o app).
- Dispersión bancaria con layout propietario.

Decir esto de frente es una ventaja de venta, no una desventaja: el prospecto que ha
oído promesas de todos los proveedores reacciona bien a alguien que enumera sus límites.

### 4.4 Calendario de 13 semanas

| Semana | Qué pasa | Objetivo medible |
|---|---|---|
| **0** | Llamada de diagnóstico (15 min), alta de cuenta, recepción de su Excel de plantilla | Plantilla en tus manos en ≤48 h |
| **1** | Tú cargas la plantilla. Capacitación de 1 h. Configuración de empresa, puestos, jornadas | Empresa "activada": ≥10 trabajadores + 1 documento generado |
| **2–3** | Uso libre. Primer periodo de nómina. Primer contacto con checador o kiosco | ≥3 días de uso a la semana |
| **4** | **Llamada 1.** Qué usaron, qué no encontraron, qué siguen haciendo en Excel | 5 hallazgos escritos |
| **5–6** | Segundo periodo de nómina. Aquí llega el grueso del aprendizaje | Segundo periodo cerrado |
| **6** | **Llamada 2.** Ya tienen opinión real | Corte de aprendizaje: aquí ya sabes qué arreglar |
| **7–8** | Iteras el producto con lo aprendido. Les avisas: "esto lo cambié por lo que me dijiste" | 1 mejora visible por empresa |
| **8** | **Llamada 3.** Primera mención del precio: "faltan 5 semanas, quiero que sepas cómo sigue" | Sin sorpresas al final |
| **9–11** | Uso estable. Aparecen los casos de alto valor (una baja real, un acta real, una inspección) | Momento de valor documentado |
| **12** | **Llamada 4: conversión.** Propuesta formal con precio de fundador | Decisión: sigue / no sigue |
| **13** | Cierre. Cobro o exportación de datos y salida limpia. Pedir referidos y testimonio | ≥4 de 12 convertidas |

### 4.5 Qué es éxito

Con 12 empresas, esto es un beta exitoso:

- **8 o más** cargan su plantilla real y llegan a la semana 4.
- **6 o más** cierran dos periodos de nómina.
- **4 o más** pagan al terminar (33% de conversión desde gratis es una cifra fuerte).
- **≥40 hallazgos** de producto con nombre, pantalla y frecuencia.
- **2 testimonios** en video o carta, y **3 referidos**.

Si conviertes 4 empresas al plan Full con 50% de descuento el primer año, son ~$36,000
MXN de ingreso anual. Eso no es el punto. El punto son los 40 hallazgos y los 3 referidos.

---

## 5. El funnel completo

### 5.1 Vista general

```
FUENTES                          →  CONTACTO  →  CONVERSACIÓN  →  ALTA  →  USO  →  PAGO

DENUE + cámaras (lista fría)     ┐
LiquidaLFT (calculadora)         │
Despachos contables (canal)      ├→  Correo 1-4  →  Llamada     →  Onboard →  Sem. →  Mes 3
Cámaras y eventos                │    + WhatsApp     15 min         asistido   1-6
LinkedIn / grupos de RH          ┘
Landings SEM (ya construidas)
```

### 5.2 Etapa por etapa, con metas

| Etapa | Qué es | Meta | Cómo se mide |
|---|---|---|---|
| **Fuente** | Lista construida y verificada | 800 contactos Tier 1 en el Bajío | Hoja de cálculo o CRM |
| **Contacto** | Secuencia de 4 correos + WhatsApp | 800 enviados, ~35% de apertura | Herramienta de envío |
| **Respuesta** | Cualquier contestación | 8–10% → 64–80 respuestas | Bandeja |
| **Interesados** | Respuestas positivas | ~40% de las respuestas → 25–30 | CRM |
| **Llamada** | Diagnóstico de 15 min | 20–25 llamadas | Calendario |
| **Alta** | Cuenta creada + plantilla recibida | 12 (el cupo) | Supabase |
| **Activación** | ≥10 trabajadores + 1 documento en 7 días | 10 de 12 | SQL (§6) |
| **Hábito** | ≥3 días de uso por semana en semanas 2–6 | 8 de 12 | SQL (§6) |
| **Valor** | 2 periodos de nómina cerrados | 6 de 12 | SQL (§6) |
| **Pago** | Suscripción activa al mes 3 | 4 de 12 | `suscripciones` |

Las tasas de contacto y respuesta son un modelo, no una promesa: con lista bien
construida y correo bien escrito en un nicho específico, 8–10% de respuesta es
alcanzable en B2B mexicano; con lista genérica, será 2%. **La calidad de la lista domina
todo lo demás del funnel.**

### 5.3 Multicanal por persona

| Persona | Canal principal | Secundario | Cuándo |
|---|---|---|---|
| Dueño / Director | Correo + **llamada** | WhatsApp tras la 2ª respuesta | Martes a jueves, 8:00–9:30 |
| Gerente / Planta | **WhatsApp** + correo | LinkedIn | Lunes y martes temprano |
| RH / Administración | Correo | LinkedIn, grupos de RH MX | Martes a jueves, 10:00–12:00 |
| Despacho contable | Correo + LinkedIn | Llamada | Fuera de cierre mensual y lejos de enero, febrero y abril |

### 5.4 Lo que hay que preparar antes de mandar el primer correo

Esto es la fase 0 del funnel, y saltársela arruina el resto:

1. **Aplicar la migración 51** (§6). El código ya está escrito —migración, `uso.js` y el
   cableado en `app.js`—; falta correrla en el SQL Editor. Sin esto el beta no cumple su
   objetivo declarado, porque `uso.js` degrada en silencio si la tabla no existe.
2. **Aplicar la migración 37** (reportes de bug) con su bucket y su cron. El botón de
   reporte dentro de la app es tu canal cualitativo principal; hoy está en el código pero
   la migración sigue pendiente.
3. **Decidir la migración 21 (planes).** Recomendación: **no aplicarla durante el beta.**
   Rompe el Agente IA y el webhook de Stripe, y en el beta todos deben tener acceso total
   de todas formas. Aplícala cuando vayas a cobrar, en la semana 10.
4. **Plantilla de Excel de captura de plantilla** — una sola hoja con las columnas que
   necesitas (nombre, CURP, RFC, NSS, fecha de ingreso, salario diario, puesto,
   sucursal, jornada). Es el artefacto que más acelera el onboarding.
5. **Aviso de privacidad y consentimiento del beta.** Tú eres el experto legal; solo el
   recordatorio de que hoy hay placeholders sin llenar en los documentos legales del sitio.
6. **Infraestructura de correo:** dominio secundario para prospección (no el dominio
   principal), SPF, DKIM y DMARC configurados, y 2–3 semanas de calentamiento subiendo
   de 10 a 40 correos diarios. Enviar 800 correos desde un dominio frío en una semana
   garantiza que terminen en spam y te quema el dominio.
7. **Precio post-beta definido y publicado.** No puedes decir "después cuesta X" si no
   sabes cuánto es X. Usa 799 / 1,499 / 2,999 de `ESTRATEGIA-PRECIOS-MX.md`.

### 5.5 Nota práctica sobre correo frío y LFPDPPP

Para prospección B2B en México, tres puntos que conviene tener resueltos (los verificas
tú, que es tu terreno):

- Los datos de una **persona moral** no son datos personales; los del **contacto
  identificado** (correo nominativo, nombre, puesto) sí lo son.
- Los datos obtenidos de **fuentes de acceso público** —DENUE, directorios de cámaras,
  sitio de la empresa— pueden tratarse sin consentimiento para el fin de la fuente, con
  aviso de privacidad disponible.
- Todo correo debe traer **aviso de privacidad accesible y baja en un clic**, y la baja
  se respeta de inmediato y para siempre. Recuerda que la LFPDPPP de 2025 renumeró todo
  y la autoridad ya no es el INAI.

No compres listas de correos personales scrapeadas: además del problema legal, destruyen
la entregabilidad.

---

## 6. Instrumentación: cómo obtener los datos de uso diario

Este es el objetivo declarado del beta, así que merece ser tratado como un entregable de
producto, no como una ocurrencia.

### 6.1 Diagnóstico: hoy no existe

- `tracking.js` mide **conversiones de marketing** (Google Ads, Meta), no uso del producto.
- `bitacora_auditoria` (migración 39) solo tiene disparadores en tres tablas: `bajas`,
  `documentos_trabajador` y `perfiles`. No es un registro general de uso.
- `agente_ia_uso` y `documentos_generados` (migración 47) sí son señales excelentes, pero
  cubren dos funciones de quince.

**Conclusión: hoy no puedes responder "¿cuántas empresas usaron el sistema ayer?".** Eso
hay que arreglarlo antes del primer alta.

### 6.2 Lo que ya se puede derivar sin escribir código

Casi todas las tablas del dominio tienen `creado_en`. Eso basta para una vista de
actividad diaria por empresa:

Esa vista es `public.v_uso_diario` y ya está escrita en
[`51_migration_uso_producto.sql`](../app/migrations/51_migration_uso_producto.sql), sección 4.

Un detalle que costó descubrir y que invalida cualquier versión escrita a mano: **las
columnas de fecha no son uniformes**. Conviven `creado_en` (trabajadores, asistencia,
checadas, actas, bajas, rescisiones, vacaciones, incapacidades, ptu_ejercicios,
acuses_documentos, agente_ia_uso, reportes_bug), `created_at` (periodos_nomina,
recibos_nomina, resguardos, movimientos_imss, prestaciones_trabajador,
documentos_trabajador, puestos, sucursales), `generado_en` (documentos_generados),
`fecha_generacion` (contratos) y `fecha_aplicacion` (descuentos_aplicados). Una vista que
asuma `creado_en` en todas simplemente no se crea.

Por eso la vista se construye con SQL dinámico: recorre una lista de tripletas
(tabla, columna de fecha, etiqueta) y solo incluye las que existen de verdad — así
tampoco se rompe cuando falta una migración (37, 39, 40, 44 o 47). Las fechas se
convierten a `America/Mexico_City` para que "el día" coincida con el día laboral del
cliente y no con UTC.

Con esa vista salen de inmediato las métricas del beta:

```sql
-- Empresas activas por día (últimos 30 días)
SELECT dia, count(DISTINCT empresa_id) AS empresas_activas
FROM public.v_uso_diario
WHERE dia > current_date - 30
GROUP BY 1 ORDER BY 1;

-- Días activos por empresa esta semana (el indicador de hábito)
SELECT empresa_id, count(DISTINCT dia) AS dias_activos
FROM public.v_uso_diario
WHERE dia > current_date - 7
GROUP BY 1 ORDER BY 2 DESC;

-- Qué módulos se usan de verdad y cuáles nadie tocó
SELECT accion, count(DISTINCT empresa_id) AS empresas, sum(n) AS veces
FROM public.v_uso_diario
WHERE dia > current_date - 30
GROUP BY 1 ORDER BY 2 DESC, 3 DESC;
```

La tercera consulta es la más valiosa del beta: **te dice qué módulos de los quince que
construiste nadie abrió.** Esa respuesta cambia el roadmap más que cualquier entrevista.

### 6.3 Intención y fricción (migración 51 — ya escrita)

Lo anterior mide *resultados* pero no *intención ni fricción*. Faltaban tres señales, y
las tres quedan cubiertas por `public.uso_eventos`:

1. **Sesiones.** Quién entró y qué día. `auth.users.last_sign_in_at` solo guarda el último acceso.
2. **Navegación.** A qué pantallas entran y en cuáles se quedan.
3. **Fricción.** Candado de plan, candado de rol, ruta inexistente, búsqueda sin
   resultados, error de JS. **Es la única señal imposible de reconstruir después:** quien
   topó con un candado y se fue no deja ni una fila en ninguna tabla del dominio.

Piezas entregadas:

| Archivo | Qué hace |
|---|---|
| [`51_migration_uso_producto.sql`](../app/migrations/51_migration_uso_producto.sql) | Tabla `uso_eventos`, funciones `registrar_uso_lote()` / `registrar_uso()`, vistas `v_uso_diario` y `v_uso_beta`, purga `limpiar_uso_eventos()` |
| [`app/js/uso.js`](../app/js/uso.js) | Cola en memoria, vaciado en lote cada 20 s y al ocultar la pestaña, manejadores globales de error |
| `app/js/app.js` | `initUso()` al arrancar; `usoVista()` en `_renderRoute`; `usoFriccion()` en los gates de plan y de rol, en la ruta inexistente y en la búsqueda vacía |

Tres decisiones que conviene tener presentes:

- **`uso_eventos` NO se agrega al FOREACH de la migración 21.** Ese bloque adjunta
  `zz_solo_lectura`, que bloquea escrituras cuando la suscripción está vencida. Con ese
  trigger, la telemetría dejaría de registrar justo en el momento que más interesa
  observar: cuando el usuario topa con el muro de solo lectura.
- **La lectura es solo del desarrollador** (`es_desarrollador()`, migración 37). Es
  telemetría transversal del producto, no datos del inquilino. Si la 37 no está aplicada,
  la política se omite con un aviso y se consulta desde el SQL Editor.
- **Nunca se mandan datos personales.** Ni nombres, ni CURP/RFC/NSS, ni salarios, ni el
  texto que teclea el usuario — `_limpiarDetalle()` en `uso.js` descarta cualquier cadena
  de más de 80 caracteres, porque una cadena larga casi nunca es una etiqueta y casi
  siempre es contenido. Si esa frontera se rompe, `uso_eventos` pasa a ser un tratamiento
  de datos personales con todo lo que implica bajo la LFPDPPP.

Además de `v_uso_diario` hay una segunda vista, **`v_uso_beta`**: una empresa por renglón
con días activos, hitos de valor y su etapa del funnel ya calculada con los mismos cortes
del §5.2 (10 trabajadores = activada, 3 días/semana = hábito, 2 períodos = valor). Es la
consulta del tablero semanal:

```sql
SELECT empresa, etapa, dias_activos_7, dias_activos_30, dias_sin_usar,
       trabajadores, periodos_nomina, documentos, fricciones, errores
  FROM public.v_uso_beta
 ORDER BY etapa, dias_sin_usar DESC NULLS FIRST;
```

### 6.4 El dato cualitativo, que vale más que el cuantitativo

Los números dicen *qué* pasó; las llamadas dicen *por qué*. Seis llamadas de 20 minutos
por empresa, siempre las mismas cinco preguntas:

1. ¿Qué hiciste esta quincena que **seguiste haciendo en Excel o en papel** aunque el
   sistema lo tenga? *(la pregunta más reveladora del guion)*
2. ¿Qué buscaste y no encontraste?
3. ¿Qué te dio miedo apretar?
4. Si mañana te quito el sistema, ¿qué es lo primero que extrañarías?
5. ¿Qué le has enseñado a alguien más de tu equipo? *(lo que se enseña es lo que se usa)*

Todo se anota en un solo documento por empresa, con fecha. Al final del beta tienes 72
llamadas registradas: eso es el roadmap del 2027, escrito por los clientes.

---

## 7. Del beta al pago

El error clásico es llegar a la semana 12 y recién ahí hablar de dinero. La secuencia
correcta:

- **Semana 0 (primer correo):** "son 3 meses sin costo; después cuesta $X y usted decide".
- **Semana 8:** "faltan 5 semanas. Esto es lo que costaría en tu caso: $X con precio de
  fundador. Te lo digo ahora para que no sea sorpresa".
- **Semana 12:** propuesta formal, con un resumen de lo que hicieron dentro del sistema
  —número de documentos generados, periodos calculados, expedientes completados. **Ese
  resumen lo produce la vista de uso de §6.** Enseñarle a un dueño "generaste 47
  documentos y cerraste 6 nóminas en 3 meses" es el mejor argumento de renovación que
  existe, y sale gratis de la instrumentación.
- **Semana 13:** cobro (SPEI y activación manual sirve perfectamente para 4 clientes) o
  salida limpia con exportación de sus datos.

Para quien no convierte: no se les corta el acceso de golpe. Se les baja a plan Free de
solo lectura y se les deja exportar. Un beta que sale contento igual te da referidos.

---

## 8. Resumen ejecutable

1. **A quién:** empresas de **25 a 80 trabajadores**, de **mano de obra operativa**
   (manufactura, restaurantes, seguridad privada, limpieza, transporte, agro), en el
   **Bajío**, con **rotación alta**, y que **ya tienen contador que timbra**.
   Más 2 despachos contables como canal.
2. **Con qué mensaje:** no "cambia tu sistema de nómina", sino **"documenta lo que
   tendrías que probar en un juicio, y de paso ordena asistencia y cálculo"**.
3. **Cómo se construye la lista:** DENUE por SCIAN y estrato de personal + directorios de
   cámaras + señales de rotación en bolsas de trabajo.
4. **Cuántos:** 12 lugares, no más, con compromiso escrito de ambas partes.
5. **Antes del primer correo:** migraciones 51 y 37 aplicadas, plantilla de carga en
   Excel, dominio de correo calentado, precio post-beta definido.
6. **Qué se mide:** empresas activas por día, días activos por semana, módulos jamás
   usados, y 72 llamadas de 20 minutos.
7. **Cómo termina:** propuesta en semana 12 con el reporte de uso propio de cada empresa
   como argumento, precio de fundador 50%/25%, y salida limpia para quien no siga.

Los correos están en [CORREOS-FRIOS-BETA.md](CORREOS-FRIOS-BETA.md).
