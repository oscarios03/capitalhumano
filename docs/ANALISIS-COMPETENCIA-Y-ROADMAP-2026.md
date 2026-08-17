# Análisis competitivo y roadmap de funciones — Capital Humano MX

*Julio 2026. Investigación de mercado con precios públicos verificados + diagnóstico de brechas
contra `docs/ESTADO-MEJORAS-RH.md`.*

---

## 0. Hallazgo principal (leer esto primero)

`docs/ESTRATEGIA-PRECIOS-MX.md` afirma que **"ninguno de los competidores ofrece generación de
documentos legales con respaldo jurídico... ahí está el espacio libre"**.

**Eso ya no es cierto.** Existen al menos tres jugadores mexicanos posicionados exactamente en
"blindaje legal laboral", dos de ellos con IA:

- **Sora** (sora.mx, Monterrey) — se anuncia como *"Abogado IA Laboral"*: agentes que evalúan el
  expediente y proponen el plan de baja con fundamentos LFT, consulta de ley con artículos citados,
  onboarding con IA que genera contratos y políticas, firma electrónica con **biometría facial y
  NOM-151**, auditoría en tiempo real de documentos faltantes, app iOS/Android. Presume 100+
  clientes, 50k expedientes y 3M firmas. **Desde $299 MXN** (1–50 empleados).
- **LaboralSoft** (laboralsoft.com.mx) — documentación laboral + **asesoría legal humana** +
  litigio. $80 / $120 / $199 MXN **por trabajador/mes** (mínimo 50 trabajadores). El plan
  "Blindaje" incluye asesoría legal ilimitada, seguridad e higiene y respaldo de PTU.
- **Worky SophIA** — el gigante de nómina ya lanzó su agente de IA transversal y vende firma
  **NOM-151** dentro del plan base de $30/empleado.

Conclusión estratégica: **la ventana de "somos los únicos con IA legal" se cerró.** Lo que
todavía te distingue no es el blindaje legal *per se*, sino la **combinación** motor de nómina
fiscal real + blindaje legal + **precio plano por rango, no por cabeza**. Ese último punto sigue
siendo único, y ahora es el diferenciador principal, no el secundario.

---

## 1. Qué es la plataforma (archivo fuente)

El documento que explica la plataforma es **`docs/ESTRATEGIA-PRECIOS-MX.md`**, sección 1
(complementado por `README.md` y `docs/ESTADO-MEJORAS-RH.md`).

**Capital Humano MX**: SaaS de RRHH/nómina para México conforme a LFT 2026. Vanilla JS + Supabase,
desplegado en Netlify.

- 15+ módulos: trabajadores, asistencia, checador físico (ZKTeco) y kiosco, nómina con motor fiscal
  patronal (ISR 2026, IMSS, INFONAVIT, ISN, subsidio, ajuste anual), vacaciones, incapacidades,
  aguinaldo, PTU, organigrama, resguardos, préstamos/descuentos, alertas, reportes, roles con RLS.
- 40+ documentos legales con citas a artículos de la LFT + **Agente IA Legal (Claude)**.
- Kit de defensa (ZIP probatorio por trabajador), semáforo de expediente ponderado por valor
  probatorio, simulador de despido, calendario de obligaciones patronales.
- Multi-empresa, planes con límites por trabajadores/sucursales/empresas (`free`, `pyme`, `full`,
  `despacho`), forzados con triggers en Postgres.
- LiquidaLFT: calculadora pública gratuita como lead magnet.

---

## 2. Competidores — servicios y precios (verificados julio 2026)

### 2.1 Suites de RRHH/nómina

| Competidor | Modelo | Precio público real | IA | Firma NOM-151 | Timbrado CFDI |
|---|---|---|---|---|---|
| **Worky** | Base + módulos, **por empleado/mes**, mín. 30 usuarios | Core **$30**, Worky IA **$59**; + Nómina **$49**, + Turnos/asistencia **$45**, + Talento **$30**. Super admin extra $299/mes. Ej. real de su sitio: 100 empleados con Core+Nómina = **$7,900/mes + IVA** | SophIA (transversal) | ✅ incluida en Core | ✅ + IDSE, INFONAVIT, FONACOT, ISN, STPS. "Garantía Cero Multas" |
| **Runa** | Base fija + licencia por empleado | Nómina Básico **$2,200 + $1,100/empleado**; Integral **$6,400 + $1,100/empleado**; Maquila desde **$11,000 + $1,100/empleado**. Beneficios $25–$210/empleado | Limitada | — | ✅ |
| **Buk** | Plataforma (Esencial/Pro) + módulos, por colaborador, precio unitario decreciente; cotizador web | No publica cifras; implementación, capacitación, soporte y actualizaciones **incluidas**. **Buk Starter gratis** para mipymes | Buk AI (reclutamiento/análisis) | ✅ módulo firma digital | ✅ + IDSE |
| **Factorial** | Por empleado | ~€5.50/empleado/mes (≈$110 MXN) | Sí | Sí | Parcial MX |
| **Aspel NOI / ContPAQi** | Licencia anual | Aspel desde ~$5,880/año + IVA; ContPAQi +12–15% en 2026 | No | No | ✅ |
| **Maquila tradicional** | Tercerización | ~$200–$400/empleado/mes + 12–15% sobre cuotas patronales | No | No | ✅ |

### 2.2 Nicho de blindaje legal (tus competidores REALES)

| Competidor | Propuesta | Precio |
|---|---|---|
| **Sora** | Expediente digital con validez legal, firma criptográfica + biometría facial, NOM-151, videoacuerdo, auditoría de cumplimiento en tiempo real, **Abogado IA Laboral** (asesoría de baja, consulta de ley con artículos), onboarding con IA, app móvil, integración HCM | **Desde $299 MXN** (1–50 empleados); Empresarial (51+) a cotizar. Plan gratuito |
| **LaboralSoft** | Documentación laboral, expedientes en nube, capacitación DC-3, NOMs de seguridad e higiene, asistencia, **asesoría legal humana** + litigio laboral/administrativo, atención de inspecciones STPS | **$80 / $120 / $199 por trabajador/mes**, desde 50 trabajadores |
| **LegalKit / IUX** | LegalTech para despachos: redacción de demandas, contestaciones, contratos con IA | Enfocados a abogados, no a patrones |

### 2.3 Lectura del mercado

1. **Todos cobran por cabeza.** Worky, Runa, Buk, Factorial, LaboralSoft — sin excepción. Tu
   precio plano por rango sigue siendo estructuralmente distinto.
2. **Referencia dura de precio:** Worky Core + Nómina = **$79/empleado/mes**. A 50 trabajadores son
   **$3,950/mes**. Tu plan PyME propuesto ($799) es **~5x más barato** en ese escenario.
   LaboralSoft "Blindaje" a 50 trabajadores = **$9,950/mes** solo por documentación legal.
3. **El punto ciego es Sora**, no Runa ni Worky. Sora ataca al mismo comprador (patrón PyME que
   teme una demanda), con narrativa casi idéntica a la tuya, precio de entrada a $299 y ya tiene
   tracción. **Pero Sora no hace nómina.** Ahí está tu ventaja: el patrón que usa Sora todavía
   necesita otro sistema para calcular y timbrar.
4. **La firma electrónica con validez legal se volvió estándar de la categoría.** Worky la incluye
   en su plan base de $30; Sora la vende como su núcleo. Tú generas PDFs para firmar a mano.
   Esto es hoy tu brecha competitiva más visible.

---

## 3. Qué te falta o está deficiente

Cruce entre lo que el mercado da por sentado y `docs/ESTADO-MEJORAS-RH.md`.

### Faltante crítico (rompe la venta)

| Brecha | Estado | Por qué duele |
|---|---|---|
| **Timbrado CFDI de nómina** | Explícitamente fuera del plan | Sin esto no eres un sistema de nómina en México, eres una calculadora. Ningún patrón formal puede sustituir su sistema actual. **Es la única brecha que descalifica.** El costo real es bajo: $0.80–$3.50 por timbre según volumen |
| **Firma electrónica con validez legal (NOM-151)** | Fuera del plan | Toda tu tesis es "documentos defendibles en juicio". Un PDF sin firma con sello de tiempo NOM-151 es exactamente lo que Sora te va a atacar. Contradicción interna del producto |
| **Portal / autoservicio del empleado** | Fuera del plan; decisión explícita de que empleados NO acceden | Worky, Buk, Factorial y Sora lo tienen. Sin portal, RH captura todo a mano y no puedes recolectar acuses de recibo digitales — que son justamente la prueba en juicio |

### Deficiente (implementado a medias)

| Brecha | Estado |
|---|---|
| **Layouts bancarios de dispersión** | Fase 6.1 bloqueada por no tener los formatos propietarios. Hoy solo hay CSV genérico |
| **Paquete para el contador** | Fase 6.2 pendiente. El contador es el influenciador #1 de la decisión de compra en PyME mexicana |
| **Variabilidad bimestral del SBC (IMSS)** | Fase 8 pendiente. Es obligación bimestral; no tenerla genera diferencias que el IMSS cobra con recargos |
| **Prima vacacional al gozar / constancia Art. 81** | Fase 7 pendiente (ya no requiere migración) |
| **Reportes gerenciales** (rotación, ausentismo, costo por depto., antigüedades) | Fase 9 pendiente |
| **WhatsApp (`wa.me`)** | Fase 10: existe `whatsapp.js` y el campo teléfono, faltan los botones |
| **Precios sin definir en BD** | `ADMIN_PLANES.md` sigue con 499/999/1999; la estrategia propone 799/1499/2999. Sin cobro automatizado (todo es SPEI + SQL manual) |
| **Migración 21 (planes) sin aplicar en producción** | Trampa documentada: si se aplica, hay que re-correr la 33 |
| **NOM-035, DC-3, REPSE/ICSOE-SISUB** | Fuera del plan. LaboralSoft y Worky sí los venden |

---

## 4. Qué agregar — priorizado

### 🟢 Lo MÁS conveniente (alto impacto / esfuerzo razonable)

**1. Timbrado CFDI de nómina vía PAC** — *no negociable*
Integrar un PAC (Prodigia, FiscalCloud, Facturama…) en una Edge Function. Costo variable de
$0.80–$3.50/timbre, absorbible en el precio del plan o cobrado como paquete. Sin esto, tu mercado
direccionable son empresas informales; con esto, compites de frente con Worky y Runa.
*Argumento de venta que desbloquea: "timbrado ilimitado incluido a precio plano" — mata al modelo
por empleado.*

**2. Firma electrónica con NOM-151 sobre los documentos que ya generas** — *cierra la contradicción*
Ya tienes 40+ documentos, kit de defensa y semáforo de expediente ponderado por valor probatorio.
Firmarlos con sello de tiempo NOM-151 convierte "PDF bonito" en "prueba plena". Es la mejora que
más multiplica el valor de lo ya construido, no un módulo nuevo desde cero.

**3. Paquete del contador + póliza contable** (Fase 6.2)
El contador externo decide o veta la compra en la PyME mexicana. Un ZIP mensual con XLSX por
período, provisiones, cuotas patronales, CSV SUA y póliza contable convierte al contador de
obstáculo en canal de referidos. Esfuerzo bajo: el patrón de exportación XLSX ya existe.

**4. Portal del empleado, versión mínima (solo lectura + acuse)**
No hace falta el portal completo. Con que el trabajador consulte su recibo, su saldo de vacaciones
y **acuse de recibido con sello de tiempo**, ya obtienes: (a) paridad de checklist con Worky/Buk,
(b) evidencia probatoria que hoy no tienes, (c) reduces la carga de captura de RH.
*Revisar la decisión previa de "empleados sin acceso" — se tomó antes de saber que Sora tiene app móvil.*

**5. Modo despacho de verdad** (para contadores y abogados laboralistas)
Es tu segmento menos disputado. Sora y LaboralSoft venden al patrón; Worky y Runa venden a RH.
Nadie vende bien al despacho que lleva 15 PyMEs. Ya tienes multi-empresa: falta el tablero
consolidado (semáforo de cumplimiento y obligaciones de TODAS las empresas en una pantalla),
alta rápida de empresa y facturación por despacho. Un despacho vendido = 10 empresas retenidas.

**6. Variabilidad bimestral del SBC** (Fase 8)
Obligación legal real y bimestral. Es el tipo de función que los patrones no saben que necesitan
hasta que el IMSS les cobra diferencias — buen material de contenido y de venta.

### 🟡 Conveniente pero después

- **Layouts bancarios** (Fase 6.1) — construir la arquitectura con advertencia "verifica contra el
  manual de tu banco"; no inventes formatos. Alternativa mejor: integrar **STP** (dispersión por
  SPEI vía API), que es un formato documentado y público, en vez de perseguir el layout de cada banco.
- **Reportes gerenciales** (Fase 9) — necesarios para empresas de 100+, no para cerrar tus primeras ventas.
- **WhatsApp `wa.me`** (Fase 10) — barato, visible, buen efecto demo. Hazlo cuando quieras un
  quick win.
- **DC-3 / capacitación y NOM-035** — LaboralSoft los cobra; son checklist de inspección STPS. Buen
  add-on una vez que tengas clientes, no antes.
- **Cobro automatizado** (Stripe/Mercado Pago + webhook a `admin_set_plan`) — hoy cobras por SPEI y
  activas con SQL a mano. Escala hasta ~30 clientes; después es un cuello de botella.

### 🔴 Lo MENOS conveniente (evitar por ahora)

| No hagas | Por qué |
|---|---|
| **Reclutamiento, ATS, evaluación de desempeño, LMS, encuestas de clima** | Es donde Buk, Worky y Factorial tienen años de ventaja y equipos grandes. Compites en su terreno, sin diferenciador, y diluyes el mensaje. Ninguna PyME mexicana cambia de sistema por un módulo de clima laboral |
| **Beneficios, vales de despensa, marketplace de descuentos** | Requiere alianzas comerciales, operación financiera y volumen. Es el modelo de Runa y Buk, no el tuyo |
| **Maquila de nómina (servicio operado)** | Deja de ser software y se vuelve un despacho con personal. Márgenes distintos, riesgo laboral propio y no escala con tu estructura actual |
| **App móvil nativa iOS/Android** | Sora la tiene y presiona, pero una PWA sobre tu SPA existente da el 80% del beneficio a una fracción del costo. No abras un frente de desarrollo nativo |
| **REPSE / ICSOE-SISUB** | Nicho muy específico (empresas de servicios especializados), alta complejidad regulatoria, mercado chico. Worky Pro Max ya lo cubre |
| **Nómina multipaís / expansión LatAm** | Buk ya opera en 5 países. Tu ventaja es ser hiperespecífico en LFT/SAT/IMSS mexicano; perderla es perderlo todo |
| **Competir por precio hacia abajo** | Buk Starter es **gratis**. No hay fondo en esa carrera. Compite en cobertura por precio fijo, no en ser el más barato |

---

## 5. Posicionamiento sugerido (ajustado al hallazgo)

El mensaje de `ESTRATEGIA-PRECIOS-MX.md` debe ajustarse. Ya no puede ser "los únicos con blindaje
legal". Propuesta:

> **"Nómina timbrada + blindaje legal en un solo sistema, a precio fijo. Tu factura no sube
> porque contrataste a diez personas más."**

Tres flancos, uno por competidor:

- **vs. Worky/Runa/Buk:** ellos calculan y timbran, pero cuando llega la demanda te dejan solo. Y
  te cobran por cabeza.
- **vs. Sora/LaboralSoft:** ellos te dan el expediente legal, pero no calculan tu nómina ni la
  timbran — necesitas dos sistemas y pagas dos veces.
- **vs. despacho/abogado por evento:** $1,500–$5,000 por documento redactado a mano, contra tu
  mensualidad completa.

### Precios: recomendación revisada

Los números propuestos (799/1499/2999) siguen siendo defendibles y con **mucho aire**:
a 50 trabajadores, Worky Core+Nómina cuesta $3,950/mes y LaboralSoft Blindaje $9,950/mes.
Considerar:

- **Subir PyME a $899–$999** una vez que exista timbrado: el ancla ya no es "software barato",
  es "nómina + legal". El margen paga los timbres.
- **Cobrar los timbres aparte al inicio** (paquete de N timbres) hasta conocer el consumo real por
  cliente; migrar a "ilimitado incluido" cuando tengas datos.
- **Plan Despacho:** ese sí subirlo. $2,999 por 10 empresas es regalado frente a lo que un despacho
  factura por documentación laboral.

---

## 6. Orden de ejecución sugerido

1. Fase 6.2 — paquete del contador *(rápido, desbloquea canal)*
2. Timbrado CFDI vía PAC *(el que abre el mercado)*
3. Firma NOM-151 sobre documentos existentes *(el que defiende la tesis)*
4. Portal del empleado mínimo — recibo + vacaciones + acuse
5. Fase 8 — variabilidad SBC
6. Tablero consolidado de despacho
7. Fases 7, 9, 10 y cobro automatizado

---

## 7. Limitaciones de esta investigación

- **Worky** es el único con precios unitarios completamente públicos y verificados (su cotizador web).
- **Runa**: cifras de una reseña de tercero (Mundo Ejecutivo), no de su sitio oficial. Tratar como orientativas.
- **Buk**: no publica cifras; su cotizador requiere interacción. Precio unitario decreciente por volumen.
- **Sora**: solo publica "desde $299"; no se conoce si es por empresa o por empleado, ni el desglose
  del Empresarial. **Vale la pena pedir una demo como prospecto** — es tu competidor más directo.
- **LaboralSoft**: precios "desde" y con mínimo de 50 trabajadores; el precio real probablemente se
  negocia.
- Antes de fijar precio final: pedir cotización real a Sora y Worky para una PyME de ~30
  trabajadores, y validar con 3–5 patrones cuánto pagan hoy por nómina + asesoría legal por separado.
