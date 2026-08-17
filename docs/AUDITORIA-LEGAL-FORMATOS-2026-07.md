# Auditoría jurídica de los formatos — Capital Humano MX

**Revisado:** `app/js/pdfs.js`, `app/js/plantillas.js`, `app/js/calculo.js` (catálogo de faltas y constantes), `app/js/kit_defensa.js`
**Enfoque:** defensa patronal en juicio laboral y cumplimiento normativo (LFT, LSS, LFPDPPP, NOMs)
**Fecha:** 26 de julio de 2026

---

## Resumen ejecutivo

La arquitectura documental está bien pensada: separas plantillas de generación, tienes catálogo de causales vinculadas a fracciones del art. 47, período de prueba parametrizado, prestaciones superiores a la ley detectadas dinámicamente, y un kit de expediente que entiende el art. 784. Eso ya está por encima de la mayoría de los "generadores de contratos" del mercado.

El problema es que hay **cinco defectos que no sólo no protegen al patrón: lo condenan**. Un abogado de trabajador que reciba estos documentos en un juicio tiene material para ganar sin desahogar prueba. Están marcados como P0 y deben corregirse antes de cualquier lanzamiento comercial.

| Prioridad | Hallazgos | Efecto |
|---|---|---|
| **P0 — Crítico** | 6 | Confesión de despido injustificado, nulidad, o pérdida automática del juicio |
| **P1 — Alto** | 11 | Cláusulas nulas, plazos perdidos, pasivo económico regalado |
| **P2 — Medio** | 9 | Debilidad probatoria, faltantes de compliance |
| **P3 — Forma** | 4 | Presentación y credibilidad documental |

---

# P0 — CRÍTICOS

## P0-1. El "Aviso de Rescisión" es una confesión de despido injustificado

**Archivo:** `pdfs.js` → `generateAvisoRecision()` (línea ~972)

El documento mezcla tres figuras jurídicas incompatibles:

| Elemento | Lo que dice | Lo que significa jurídicamente |
|---|---|---|
| Nombre de la función | `generateAvisoRecision` | Rescisión (art. 47) |
| Título del PDF | "AVISO DE TERMINACIÓN DE RELACIÓN LABORAL" | Terminación (art. 53) |
| Subtítulo | "Artículo 53 fracción I" | Mutuo consentimiento |
| Cuerpo (línea 992) | "en términos de los **artículos 49 y 50** de la LFT" | **Negativa a reinstalar + monto de indemnización por despido injustificado** |
| Cuerpo (línea 994) | "procede al pago de la **indemnización**" | Confesión de que hubo despido indemnizable |

Los artículos 49 y 50 LFT sólo operan cuando **el patrón ya perdió el juicio** y se le condena. Son la regla de cuantificación de la indemnización constitucional. Un patrón que emite un aviso invocándolos está declarando por escrito, antes de cualquier litigio, que despidió sin causa y que debe indemnizar.

**Si el trabajador exhibe este documento, la litis se cierra: no hay nada que probar.**

Además el art. 53 fr. I (mutuo consentimiento) es incompatible con un aviso unilateral: si es mutuo consentimiento se firma convenio, no se "avisa".

### Corrección
Separar en **cuatro documentos distintos**, cada uno con su propio fundamento:

| Documento | Fundamento | Cuándo |
|---|---|---|
| **Aviso de rescisión** | Art. 47 LFT | Hay causa justificada imputable al trabajador |
| **Aviso de terminación** | Art. 53 fr. III (obra/tiempo), 53 fr. IV (incapacidad) | Se agotó la materia del contrato |
| **Convenio de terminación por mutuo consentimiento** | Art. 53 fr. I + ratificación | Salida negociada |
| **Notificación de no acreditación de período de prueba** | Art. 39-A | Termina la prueba |

En **ninguno** de ellos deben aparecer los artículos 49, 50 ni la palabra "indemnización" (salvo el convenio ratificado, donde se documenta como pago por convenio, no como indemnización reconocida).

---

## P0-2. Falta el aviso del art. 47 con sus requisitos de forma — y la omisión es causa automática de despido injustificado

El art. 47 LFT (párrafos finales) impone al patrón:

1. Dar aviso **por escrito** al trabajador;
2. Que contenga **fecha y causa o causas** de la rescisión;
3. Entregarlo **personalmente al momento del despido**;
4. Si el trabajador se niega a recibirlo, el patrón debe hacerlo del conocimiento del **Tribunal dentro de los cinco días hábiles siguientes**, proporcionando el último domicilio registrado;
5. **La falta del aviso, por sí sola, determina la separación como injustificada.**

El sistema no genera ninguno de los instrumentos necesarios:

- [ ] Aviso de rescisión con causa específica (fracción exacta del art. 47) y fecha
- [ ] **Acta circunstanciada de negativa a recibir el aviso** (con dos testigos identificados)
- [ ] **Escrito de aviso al Tribunal Laboral** (formato de presentación)
- [ ] Alerta del plazo fatal de **5 días hábiles** para presentarlo ante el Tribunal
- [ ] Alerta del plazo de **prescripción de un mes** del art. 517 fr. I para rescindir, contado desde el día siguiente a la fecha en que se tuvo conocimiento de la causa

> El plazo de un mes del art. 517 fr. I es, en la práctica, lo que más despidos justificados tumba. El patrón "junta expediente" tres meses y cuando por fin rescinde, la causa ya prescribió. La plataforma debería bloquear la generación del acta rescisoria cuando la fecha de los hechos tenga más de 30 días, o al menos disparar una advertencia roja.

---

## P0-3. El plazo que se le informa al trabajador está mal en ambas plantillas

| Ubicación | Texto | Correcto |
|---|---|---|
| `pdfs.js` línea 1341 | "30 días naturales para impugnar (Art. 518 LFT)" | El art. 518 da **dos meses** para acciones derivadas de despido |
| `plantillas.js` (acta_rescisoria, sección V) | "30 días naturales... art. 47 último párrafo" | El art. 47 no contiene ese plazo |

Consignar por escrito un plazo equivocado y más corto del que la ley concede es un error que se voltea contra el patrón: acredita mala fe y puede fundar una acción por inducción al error. Lo correcto es **no informar plazos de impugnación en el aviso** — no es obligación del patrón asesorar al trabajador — o citar correctamente el art. 518.

---

## P0-4. El finiquito/liquidación no cierra nada: falta el convenio ratificado

**Archivo:** `pdfs.js` → `generateRecibo()`, declaración legal (líneas 1220-1222)

El texto actual dice que el trabajador *"no tiene reclamación adicional alguna en contra del Patrón por concepto de salarios, prestaciones, indemnizaciones o cualquier otro concepto"*.

Esa cláusula es **inoperante y contraproducente**:

- Art. 5 fr. XIII LFT: es **nula** la renuncia de derechos, aunque conste por escrito.
- Art. 33 LFT: la renuncia de derechos es nula; los convenios sólo son válidos si **se celebran ante el Centro de Conciliación o el Tribunal**, se **ratifican**, y contienen una **relación circunstanciada de los hechos que los motiven y de los derechos comprendidos**.
- Efecto real: el trabajador demanda igual, el recibo sólo sirve para descontar lo pagado, y la cláusula de renuncia se lee como intento de defraudar derechos.

**Este es el hueco más valioso de tu producto.** El documento que realmente blinda al patrón — y que no existe en la plataforma — es el:

### Convenio de terminación de la relación laboral ratificado ante el Centro de Conciliación

Ese sí produce cosa juzgada (arts. 684-E, 897-A y concordantes). Debe contener:

- Relación circunstanciada de los hechos (fecha de ingreso, salario, puesto, motivo de la separación)
- Desglose concepto por concepto de lo que se paga y **por qué**
- Manifestación de que no existe renuncia de derechos, sino transacción sobre prestaciones ya generadas
- Espacio para el sello de ratificación y número de expediente del Centro de Conciliación
- Instructivo de ratificación (a quién se presenta, plazos, comparecencia personal)

Adicionalmente, el recibo actual debe **desglosar por concepto con su fundamento y periodo**, no sólo el total, y separar percepciones exentas de gravadas.

---

## P0-5. Cálculo de exención de ISR mal fundamentado

**Archivo:** `pdfs.js` línea 1197-1198

```js
const montoExento = 90 * result.smg * Math.max(result.completed, 1);
```

El texto del PDF dice *"90 veces el SMG por año de servicio"*.

El art. 93 fr. XIII LISR exenta el equivalente a **90 veces la UMA** (no el salario mínimo) por cada año de servicio, respecto de primas de antigüedad, retiro e indemnizaciones. Desde el desindexamiento de 2016 el salario mínimo dejó de ser unidad de referencia fiscal.

Errores derivados:
- Usa `result.smg` (315.04 / 419.88) en lugar de la UMA
- La fracción superior a seis meses debe contar como año completo — `Math.max(result.completed, 1)` no lo hace
- El texto se imprime en un documento que el trabajador firma: consignar una exención mal calculada es exposición fiscal y civil

---

## P0-6. La cláusula de jurisdicción es nula y está codificada a Guanajuato para todos los clientes

**Archivos:** `pdfs.js` línea 340 (`ciudadFirma: 'Leon, Guanajuato'`), línea 594 (cláusula de jurisdicción)

```
"...se someten a la jurisdicción del Tribunal Laboral del Centro de Justicia Laboral
del Estado de Guanajuato, con sede en Leon, Guanajuato, renunciando al fuero que
pudiera corresponderles..."
```

Dos problemas:

1. **Jurídico:** en materia laboral la competencia es **improrrogable**. El art. 700 LFT la fija por el lugar de prestación de los servicios, el domicilio del demandado o el lugar de celebración, **a elección del trabajador**. Una cláusula de sumisión expresa con renuncia de fuero es nula (art. 5 fr. XIII) y proyecta mala fe procesal.
2. **De producto:** un cliente en Monterrey firma contratos que lo someten a tribunales de León. Es un bug que escala con cada cliente nuevo.

**Corrección:** eliminar la cláusula, o sustituirla por redacción neutra: *"Para la interpretación y cumplimiento del presente contrato las partes estarán a lo dispuesto por la Ley Federal del Trabajo y se someterán a la autoridad laboral competente conforme al artículo 700 de dicho ordenamiento."*

---

# P1 — ALTOS

## P1-1. La cláusula de 40 horas semanales regala 8 horas por trabajador — y la cita es incorrecta

**Archivo:** `pdfs.js` línea 651

```
"La jornada semanal no excedera las 40 horas (Reforma LFT 2023, Art. 61)."
```

Estado real de la norma (verificado):

- La reforma se publicó en el **DOF el 1 de mayo de 2026** — no en 2023.
- La reducción es **gradual: 48 horas en 2026, 46 en 2027, 44 en 2028, 42 en 2029, y 40 hasta 2030.**
- En 2026 el art. 61 sigue estableciendo jornada diaria de 8 horas diurna, 7 nocturna y 7.5 mixta.

Consecuencia de pactar 40 horas hoy: por los arts. 31, 56 y 57 LFT y el principio de irreversibilidad de las condiciones de trabajo, **lo pactado por encima del mínimo legal se convierte en condición adquirida**. El patrón que firme estos contratos en 2026 no podrá volver a 48 horas, y todo lo que exceda de 40 será tiempo extraordinario pagado al doble o triple.

**Corrección:** la jornada semanal debe salir de configuración por año, con la tabla de transición 2026-2030, y el contrato debe expresar la jornada realmente pactada, no la meta legislativa.

## P1-2. El "descuento por no dar aviso de renuncia" no existe en la ley

**Archivo:** `pdfs.js` línea 576

```
"En caso de renuncia voluntaria, EL TRABAJADOR dara un aviso previo de 15 dias
naturales... El incumplimiento del aviso puede dar lugar a descuento de un dia de
salario por cada dia de incumplimiento (Art. 49 LFT)."
```

- El art. 49 LFT regula la **eximente de reinstalación** del patrón. No tiene nada que ver.
- La LFT **no impone al trabajador obligación de preaviso** ni autoriza descuento alguno por renunciar sin avisar.
- El art. 110 LFT es **limitativo**: sólo permite las deducciones que enumera. Un descuento así es ilegal y expone a multa de la STPS (art. 1002) y a demanda por descuentos indebidos.

**Corrección:** eliminar la sanción. Puede conservarse la solicitud de preaviso como buena práctica, sin consecuencia económica.

## P1-3. Período de prueba: valores inválidos y falta el dictamen de la Comisión Mixta

**Archivos:** `pdfs.js` líneas 364, 639-641, 769-770

Requisitos del art. 39-A LFT:

| Requisito | Estado en el sistema |
|---|---|
| Sólo en contratos por tiempo indeterminado o determinado mayor a 180 días | Correcto en el indeterminado; **el de comisión fija 60 días hardcodeados** — valor no previsto por la ley |
| 30 días regla general; **180 días exclusivamente** para dirección, gerencia y labores técnicas o profesionales especializadas | El campo acepta cualquier número; sólo hay un aviso visual si > 30 |
| Debe constar por escrito | Correcto |
| Al término, para dar por terminada la relación se debe **oír previamente la opinión de la Comisión Mixta de Productividad y Capacitación**, considerando la naturaleza del puesto | **No existe** |
| Art. 39-D: prueba y capacitación inicial no pueden aplicarse al mismo trabajador simultánea ni sucesivamente, ni más de una vez | **Sin control** |

Sin el dictamen de la Comisión Mixta, la terminación durante el período de prueba **es despido injustificado**. Faltan dos documentos: acta de integración de la Comisión Mixta y dictamen/notificación de no acreditación.

**Corrección de validación:** el campo debe ser un `select` con valores 30 o 180 únicamente, y 180 debe exigir justificación del puesto.

## P1-4. Cláusula de movilidad abierta ("o el lugar que EL PATRON designe")

**Archivos:** `pdfs.js` líneas 651, 707, 746

El art. 25 fr. IV LFT exige que el contrato señale **"el lugar o los lugares donde deba prestarse el trabajo"**. Una designación abierta es indeterminada y, en su aplicación, puede constituir causa de rescisión **a favor del trabajador** por modificación unilateral de condiciones.

**Corrección:** delimitar geográficamente (sucursales enumeradas, zona metropolitana, radio en km) y prever aviso previo y compensación de gastos.

## P1-5. Cesión global e ilimitada de derechos de autor

**Archivo:** `pdfs.js` línea 573

*"cede en este acto todos los derechos patrimoniales de autor que pudieran corresponderle."*

- Art. 33 LFDA: no se admite transmisión de derechos patrimoniales por término mayor a **15 años** salvo causa justificada por la magnitud de la inversión.
- Los **derechos morales son irrenunciables e intransmisibles** (art. 19 LFDA).
- En invenciones, el art. 163 LFT reconoce al trabajador inventor derecho a **compensación complementaria** cuando el valor del invento no guarde proporción con su salario.

Una cláusula sobreextendida se declara nula en la porción excedente y, peor, invita al litigio.

**Corrección:** cláusula de obra por encargo (art. 83 LFDA) con reconocimiento expreso de la compensación del art. 163 LFT, y remisión a convenio anexo de PI.

## P1-6. Confidencialidad sin temporalidad, y ausencia de convenio anexo

La cláusula obliga *"durante y después de la relación laboral"* sin límite temporal ni contraprestación. Sin plazo determinado y sin pago, es inejecutable frente al art. 5º constitucional (libertad de trabajo).

**Falta el documento que en la práctica se firma aparte:** Convenio de Confidencialidad, Propiedad Intelectual y No Divulgación, con plazo definido (típicamente 2-3 años post-relación para información no calificada como secreto industrial), definición precisa de información confidencial, excepciones (información pública, desarrollada independientemente, requerida por autoridad) y pena convencional.

## P1-7. Contrato por temporada: causal de rescisión inventada

**Archivo:** `pdfs.js` línea 737

*"Si EL TRABAJADOR no se presenta dentro de los 15 días siguientes sin causa justificada, se entenderá rescindida la relación sin responsabilidad para EL PATRON (Art. 42 Bis LFT)."*

El art. 42 Bis LFT no contiene ese mecanismo, y **pactar causales de rescisión distintas a las del art. 47 es nulo** (art. 5 fr. XIII). La inasistencia debe encuadrarse necesariamente en el art. 47 fr. X (más de tres faltas en 30 días), con su propio aviso.

## P1-8. Contrato por comisión: regla de SDI equivocada

**Archivo:** `pdfs.js` línea 785

*"el SDI se calculará conforme al promedio de comisiones percibidas en los últimos 30 días"*

Para efectos de IMSS, el salario variable se determina conforme al **art. 30 fr. II LSS: promedio de las percepciones obtenidas en el bimestre inmediato anterior**, con presentación de la modificación salarial dentro de los primeros 5 días hábiles de enero, marzo, mayo, julio, septiembre y noviembre. La regla de 30 días no existe.

## P1-9. Prima de antigüedad: verificar el supuesto de procedencia

**Archivo:** `calculo.js` → `calcFiniquito()` (revisar)

Art. 162 fr. III LFT: en **separación voluntaria** la prima de antigüedad sólo procede si el trabajador cumplió **quince años o más** de servicios. En despido —justificado o injustificado— procede siempre.

Si el generador la paga en toda renuncia, el patrón regala dinero; si no la paga a quien tiene 15+ años, se genera pasivo oculto. Debe validarse el motivo de baja antes de incluir el concepto.

## P1-10. Constantes salariales y fiscales congeladas en valores 2025

**Archivo:** `calculo.js` líneas 10-12

```js
const SMG_GENERAL      = 315.04;
const SMG_FRONTERA     = 419.88;
const UMA_DIARIA_FALLBACK = 113.14;
```

Son los valores de 2025. El fallback silencioso es peligroso: si `getConfigValor` falla, el sistema calcula prima de antigüedad (tope de 2 SMG, art. 162 fr. II) y exenciones fiscales con base obsoleta, sin avisar a nadie.

**Corrección:** convertir el fallback en error bloqueante con mensaje explícito ("actualiza el SMG/UMA vigente antes de generar este documento"), y agregar alerta anual automática en enero y en febrero (publicación de UMA por INEGI).

## P1-11. Contrato determinado: falta control de la prórroga tácita del art. 39

El contrato dice *"concluye automáticamente... salvo renovación por escrito"*, pero el art. 39 LFT dispone que **si vencido el término subsiste la materia del trabajo, la relación queda prorrogada por todo el tiempo que perdure dicha circunstancia**. Y las renovaciones sucesivas sin causa objetiva convierten la relación en indeterminada.

**Corrección:** alerta automática 15 días antes del vencimiento + registro del número de renovaciones + bloqueo/advertencia a partir de la segunda renovación sin causa objetiva documentada.

---

# P2 — MEDIOS (debilidad probatoria y compliance)

## P2-1. El acta administrativa no reúne los requisitos de un acta circunstanciada

Para que un acta sea prueba idónea ante el Tribunal necesita elementos que hoy no se capturan:

| Elemento | ¿Está? |
|---|---|
| Circunstancias de **modo, tiempo y lugar** detalladas | Parcial (hay campos, pero sin guía obligatoria) |
| **Hora de inicio y hora de cierre** de la diligencia | Sólo hora de inicio |
| **Derecho de audiencia**: que el trabajador manifieste lo que a su derecho convenga, transcrito textualmente | Campo libre "posición del trabajador", no obligatorio |
| Testigos identificados con **nombre completo, INE y domicilio** | Sólo nombre y puesto — así no se les puede ofrecer ni citar después en juicio |
| **Rúbrica al calce de cada hoja** | No |
| Huella digital cuando hay negativa a firmar | No |
| Constancia de lectura del acta a los presentes | No |

Un acta sin datos localizables de los testigos es prácticamente inútil: cuando llega el juicio, dos años después, el "Testigo 1 — Almacenista" ya no trabaja ahí y nadie sabe dónde vive.

## P2-2. La carta de renuncia prellenada es un riesgo de nulidad

**Archivo:** `pdfs.js` → `generateCartaRenuncia()`

El sistema genera la renuncia completa, con datos del patrón, fecha impresa y la frase *"sin que medie presión o condicionamiento alguno de parte de la empresa"*. Eso es exactamente el patrón que los tribunales identifican como renuncia prefabricada, sobre todo cuando aparecen varias con formato idéntico.

**Mitigaciones a implementar:**
- Dejar **fecha y lugar en blanco** para que el trabajador los escriba de puño y letra
- Eliminar la frase "sin que medie presión" (nadie escribe eso voluntariamente; su presencia es indicio de lo contrario)
- Agregar espacio para escritura manuscrita de al menos una línea
- Bloquear la generación en lote de renuncias
- Recomendar en la UI: ratificación ante el Centro de Conciliación, o acuse con huella + dos testigos

## P2-3. Faltan documentos que el art. 804 LFT obliga a conservar y exhibir

El art. 804 LFT obliga al patrón a **conservar y exhibir en juicio**, bajo apercibimiento de presumir ciertos los hechos alegados por el trabajador (art. 805):

| Documento | ¿Está en el Kit? |
|---|---|
| Contratos individuales | Sí |
| **Listas de raya o nómina del último año** | Parcial (recibos individuales) |
| Recibos de pago de salarios | Sí |
| Controles de asistencia | Sí (Excel) |
| Comprobantes de pago de **PTU** | No |
| Comprobantes de pago de **vacaciones y aguinaldo** | No (sólo constancia de vacaciones) |
| Comprobantes de pago de **primas** | No |
| **Altas, bajas y modificaciones salariales del IMSS** | No |

Plazo de conservación: el último año y **hasta un año después de terminada la relación**.

## P2-4. Faltan los documentos de compliance que revisa la inspección STPS

Ninguno existe hoy, y todos son obligatorios o casi:

- **Reglamento Interior de Trabajo depositado** ante el Centro Federal de Conciliación y Registro Laboral (arts. 422-425). ⚠️ Esto es urgente: **varias de tus causales de amonestación se fundan en "Reglamento Interior de Trabajo"** (`calculo.js` líneas 30, 63). Sin RIT depositado, esas actas carecen de sustento normativo.
- **Comisión Mixta de Seguridad e Higiene** — acta de integración (art. 509 LFT, NOM-019). Punto fijo de inspección.
- **Comisión Mixta de Capacitación y Adiestramiento** + planes y programas (arts. 153-A a 153-X).
- **Constancias DC-3** de competencias laborales (art. 153-V).
- **NOM-035-STPS**: política de prevención de riesgos psicosociales, cuestionarios aplicados, evidencia de difusión, registro de casos.
- **Protocolo de prevención de la discriminación, violencia laboral y hostigamiento sexual** (art. 132 fr. XXXI LFT). Obligatorio y casi nadie lo tiene; encaja perfecto con tu módulo disciplinario, y es prerrequisito para poder rescindir por acoso (art. 47 fr. XI Bis).
- **Aviso de privacidad para el trabajador** (LFPDPPP). Manejas incapacidades (datos de salud = sensibles) y checador (posible biométrico). El art. 9 LFPDPPP exige **consentimiento expreso y por escrito** para datos sensibles y biométricos. Falta el formato de consentimiento.

## P2-5. Falta cláusula y anexo de teletrabajo (Cap. XII Bis LFT / NOM-037)

Si el trabajador presta más del **40% de su tiempo** fuera del centro de trabajo, el contrato debe contener (art. 330-E LFT y NOM-037-STPS-2023):

- Inventario de equipos entregados (número de serie, estado)
- **Pago por el patrón** de los costos proporcionales de internet y electricidad
- Mecanismos de contacto y supervisión
- **Derecho a la desconexión**
- Reversibilidad del esquema

No existe ninguna variante de contrato o anexo de teletrabajo. Es un hueco de mercado, además de un riesgo.

## P2-6. Faltan documentos operativos de alto valor probatorio

Ordenados por lo que más se pelea en juicio:

| Documento | Por qué importa |
|---|---|
| **Autorización previa de tiempo extraordinario** | Las horas extra son la reclamación #1 y la más difícil de desvirtuar. Un formato de autorización previa firmada por el jefe convierte la carga en tu favor |
| **Constancia de entrega del RIT y políticas** (con acuse) | Sin acuse no puedes sancionar por incumplirlos |
| **Solicitud y autorización de permisos/incidencias** | Desactiva el "me dieron permiso" |
| **Convenio de modificación de condiciones de trabajo** | Cambios de horario, puesto, salario o lugar sin convenio = art. 51 a favor del trabajador |
| **Aviso de suspensión de la relación laboral** (arts. 42, 43) | Prisión preventiva, incapacidad, permisos sin goce |
| **Acta de entrega-recepción del puesto** | Faltantes de inventario y cartera |
| **Carta de no adeudo** | Cierre operativo |
| **Autorización de descuento por préstamo** (art. 110 fr. I) | Los descuentos sin convenio escrito son ilegales |
| **Carta oferta** | Documenta condiciones antes del ingreso |
| **Acta de investigación de hostigamiento/acoso** | Requisito del protocolo del art. 132 fr. XXXI |

## P2-7. Sin trazabilidad de firma ni integridad documental

Los PDFs traen líneas para firma autógrafa, lo cual está bien, pero una plataforma de blindaje debería además:

- Calcular y almacenar el **hash SHA-256** del PDF generado
- Registrar sello de tiempo y usuario que lo generó
- Ofrecer **constancia de conservación NOM-151-SCFI-2016** para los documentos firmados electrónicamente
- Guardar el PDF firmado escaneado ligado al hash del original, para acreditar que no hubo alteración entre generación y firma

Sin esto, en juicio la contraparte objeta el documento y no tienes cómo acreditar integridad.

## P2-8. Beneficiarios: falta la advertencia del art. 115

La cláusula de designación de beneficiarios es correcta (art. 25 fr. X), pero conviene advertir que el pago de las prestaciones a beneficiarios en caso de muerte requiere **resolución del Tribunal** (art. 115 LFT). Pagar directamente contra la designación contractual no libera al patrón.

## P2-9. La plantilla de texto y el generador PDF están desincronizados

`plantillas.js` (base de conocimiento del agente IA) y `pdfs.js` (lo que realmente se imprime) tienen redacciones distintas, plazos distintos y cláusulas que existen en uno y no en el otro. Ejemplo: la advertencia de 30 días aparece en ambos con fundamentos diferentes; las prestaciones adicionales están parametrizadas en `pdfs.js` pero como placeholder en `plantillas.js`.

Riesgo: el agente IA le explica al usuario un documento distinto del que la plataforma genera. **Debe existir una sola fuente de verdad**: que `plantillas.js` se derive del generador, o que el agente lea el PDF real.

---

# P3 — FORMA Y PRESENTACIÓN

## P3-1. Los documentos se imprimen sin acentos ni eñes

La función `np()` (línea 257) elimina diacríticos para evitar problemas de codificación en jsPDF. Resultado: *"Clausula", "antiguedad", "ano de servicio", "dias"*.

*"90 días por cada **ano** de servicio"* en un contrato que el trabajador firma es un problema de credibilidad serio, y en algunos casos de comicidad involuntaria.

**Corrección:** embeber una fuente TTF con soporte Latin-1 en jsPDF (Roboto, Open Sans, o Noto Sans) mediante `doc.addFileToVFS()` + `doc.addFont()`, y eliminar `np()`.

## P3-2. Numeración de cláusulas incorrecta

`_h(state, num, ...)` imprime `CLAUSULA 7a`, `CLAUSULA 11a`. En español jurídico las cláusulas se numeran con ordinales escritos: PRIMERA, SEGUNDA... DÉCIMA PRIMERA. Además "11a" no es una forma ordinal válida.

## P3-3. El disclaimer en el pie del documento firmado juega en contra

Todos los PDFs llevan al pie: *"Carácter referencial, no sustituye asesoría jurídica"*.

En la app y en los términos de uso, correcto y necesario. **En el papel que se firma y se exhibe en juicio, es un regalo para la contraparte**: permite argumentar que ni el propio patrón consideraba el documento como instrumento formal.

**Corrección:** mantener el disclaimer en la UI, en el ToS y en el correo de entrega. Retirarlo del cuerpo del documento. En su lugar, en el pie: folio, hash, número de página y razón social.

## P3-4. Falta rúbrica marginal por página

En juicio se alega con frecuencia sustitución de hojas en contratos de varias páginas. El estándar defensivo es rúbrica de ambas partes al calce de **cada** hoja. Hoy sólo hay firma al final.

---

# Plan de corrección sugerido

### Sprint 1 — Bloqueantes (no lanzar sin esto)
1. Reescribir `generateAvisoRecision` → separar en 4 documentos con fundamento correcto (P0-1)
2. Crear aviso de rescisión art. 47 + acta de negativa a recibir + escrito al Tribunal (P0-2)
3. Corregir/eliminar los plazos de impugnación (P0-3)
4. Corregir exención ISR a UMA + fracción > 6 meses (P0-5)
5. Eliminar cláusula de jurisdicción / hacerla neutra y quitar el hardcode de León (P0-6)
6. Corregir jornada: tabla de transición 2026-2030 configurable (P1-1)
7. Eliminar el descuento por falta de preaviso de renuncia (P1-2)

### Sprint 2 — Cierre jurídico real
8. **Convenio de terminación ratificado ante Centro de Conciliación** — la pieza de mayor valor comercial (P0-4)
9. Rediseñar el acta como acta circunstanciada con datos completos de testigos (P2-1)
10. Validar período de prueba (30/180) + dictamen de Comisión Mixta (P1-3)
11. Endurecer la carta de renuncia (P2-2)
12. Constantes SMG/UMA como error bloqueante + alerta anual (P1-10)

### Sprint 3 — Compliance y expediente
13. Reglamento Interior de Trabajo + constancia de entrega (habilita todo el módulo disciplinario)
14. Aviso de privacidad + consentimiento de datos biométricos y sensibles
15. Protocolo art. 132 fr. XXXI + acta de investigación de acoso
16. Actas de Comisiones Mixtas (Seguridad e Higiene, Capacitación) + DC-3
17. Completar el Kit de defensa con lo que exige el art. 804
18. Autorización previa de tiempo extraordinario

### Sprint 4 — Producto
19. Anexo de teletrabajo (NOM-037) — hueco de mercado
20. Hash + sello de tiempo + NOM-151
21. Fuente con acentos, ordinales, rúbrica por página, mover el disclaimer
22. Unificar `plantillas.js` con `pdfs.js` en una sola fuente de verdad

---

## Nota final

Dos observaciones estratégicas, más allá del código:

**El diferenciador real no son los formatos, son los plazos.** Cualquiera genera un contrato en PDF. Lo que ningún competidor hace bien es avisarle al patrón que el mes del art. 517 fr. I se le vence el martes, que tiene 5 días hábiles para presentar el aviso al Tribunal, o que el contrato determinado de Juan se prorroga tácitamente el viernes. Tu módulo de alertas ya existe — ahí está el foso defensivo del producto.

**Cuidado con la línea de la asesoría jurídica.** Una plataforma que sugiere causales del art. 47, redacta actas rescisorias y calcula liquidaciones está muy cerca de prestar servicios profesionales. Vale la pena revisar la redacción de los ToS, el seguro de responsabilidad, y considerar un esquema de validación por abogado para los documentos de mayor riesgo (rescisiones y convenios).

---

**Fuentes consultadas para la verificación de la reforma de jornada:**
- [Reforma a la Ley Federal del Trabajo — Reducción Gradual de la Jornada Laboral, Greenberg Traurig](https://www.gtlaw.com/en/insights/2026/5/reforma-a-la-ley-federal-del-trabajo---reduccion)
- [Publican en DOF reforma para jornada laboral de 40 horas, La Jornada](https://www.jornada.com.mx/noticia/2026/05/01/politica/publican-en-dof-reforma-para-jornada-laboral-de-40-horas)
- [Reforma laboral 2026: qué está en discusión y qué está vigente, Tress](https://tress.com.mx/blog/reforma-laboral-2026-que-esta-en-discusion-y-que-esta-vigente/)
