# Estrategia de precios — Capital Humano MX

*Análisis competitivo y propuesta de estructura de precios para entrar al mercado mexicano de software de RRHH/nómina.*

## 1. Qué es la plataforma (resumen)

**Capital Humano MX** es un SaaS de RRHH/nómina para México (conforme a LFT 2026), con un
diferenciador claro frente a todo lo que existe en el mercado: **blindaje legal generado con IA**.
No solo automatiza nómina y asistencia — genera la documentación jurídica defendible que la
mayoría de las plataformas no toca:

- 15+ módulos de RRHH (trabajadores, asistencia, nómina, vacaciones, incapacidades IMSS,
  aguinaldo, PTU, organigrama, reportes, alertas).
- 40+ tipos de documentos legales (contratos, actas disciplinarias, finiquitos/liquidaciones,
  cartas de renuncia) redactados con citas a artículos específicos de la LFT.
- **Agente de IA Legal** (Claude): describe la situación, el sistema redacta el documento con
  el lenguaje jurídico correcto.
- Calculadora pública gratuita (LiquidaLFT) como lead magnet.
- Multi-empresa, roles con RLS, planes con límites de trabajadores/sucursales/empresas.

Planes ya definidos técnicamente (sin precio asignado aún): `free`, `pyme`, `full`, `despacho`,
`legacy` (cuentas preexistentes).

## 2. Competidores en México — servicios y precios

La información pública de precios es escasa (la mayoría cotiza a la medida), pero se pudo
triangular lo siguiente de sitios oficiales, comparadores (Capterra, ComparaSoftware) y un
artículo comparativo de terceros:

| Competidor | Enfoque principal | Modelo de precio | Rango aproximado | Blindaje legal / IA jurídica |
|---|---|---|---|---|
| **Runa** | Nómina modular + beneficios | Base + por empleado | Reportado: ~$5,500 MXN base + ~$1,100 MXN/empleado/mes (software); maquila completa desde ~$11,000 MXN base + $1,100/empleado. Implementación ~$1,175 (USD, enterprise) | No — solo nómina/cumplimiento SAT-IMSS |
| **Worky** | Nómina SAT/IMSS + asistencia | Por empleado, mínimo 30 usuarios, anual si <50 empleados | Súper admin $299 MXN/mes + admins extra $250/mes; implementación $150–$500 (USD) | No |
| **Buk** | Suite integral + IA en reclutamiento + LMS | Por colaborador, escala descendente (Esencial/Pro + módulos) | Tiered, cotización personalizada; implementación hasta ~$1,765 (USD) | No (IA es de reclutamiento, no jurídica) |
| **ContPAQi Nóminas** | Software contable/nómina tradicional (licencia, no SaaS puro) | Licencia anual por RFC/usuario | Incrementos 12–15% en 2026 vs. 2025; cotización por distribuidor | No |
| **Aspel NOI** | Software de nómina tradicional (licencia) | Licencia anual | Desde ~$5,880 MXN + IVA/año | No |
| **Rankmi / Factorial** | Suite enterprise LatAm (nómina, talento, tiempo, gastos) | Por empleado, cotización | Sin precio público en MX; posicionamiento premium/enterprise | No |
| **GeoVictoria** | Control de asistencia / geolocalización | Por empleado | Especializado, más económico pero limitado en alcance | No |
| **Biocheck** | Asistencia biométrica + nómina + maquila | Por empleado, muy escalonado (7+ niveles) | El más agresivo en precio de entrada del mercado | No |
| **Maquila de nómina genérica** (outsourcing tradicional) | Procesamiento completo tercerizado | Por empleado + % sobre cuotas IMSS/Infonavit | ~$200–$400 MXN/empleado/mes + 12–15% sobre aportaciones patronales | No |

**Lectura del mercado:**

- Casi todos cobran **por empleado** (el costo sube linealmente con la plantilla), lo que
  castiga a la PyME que está creciendo — justo el segmento que más necesita certidumbre de
  gasto.
- El cumplimiento fiscal/SAT/IMSS está resuelto por varios jugadores (Runa, Worky, Buk).
  Es terreno disputado, no diferenciador.
- **Ninguno de los competidores investigados ofrece generación de documentos legales con
  respaldo jurídico (actas con valor probatorio, contratos a prueba de impugnación, cartas de
  renuncia blindadas) como parte del producto.** Esa función hoy la resuelven las PyMEs
  contratando un abogado laboral por evento (fácilmente $1,500–$5,000 MXN por documento, o una
  destajo/retainer mensual). Ahí está el espacio libre.
- Los que sí tienen IA (Buk, Factorial) la usan para reclutamiento/analítica, no para redacción
  jurídica defendible ante IMSS/STPS/tribunales.

## 3. Posicionamiento recomendado

> "La única plataforma de RRHH en México que además de calcular tu nómina, te blinda
> legalmente — a precio fijo, sin sorpresas al crecer tu plantilla."

Dos palancas para entrar agresivo al mercado:

1. **Precio plano por rango de trabajadores** (no por cabeza) — ya es la arquitectura actual
   del producto (`pyme`/`full`/`despacho` por límites, no por asiento). Esto es un
   diferenciador real: una empresa que pasa de 20 a 45 trabajadores en Runa/Worky/Buk ve
   subir su factura proporcionalmente; en Capital Humano MX no paga un peso más hasta topar
   el límite del plan.
2. **Blindaje legal con IA incluido, no como add-on.** Es el único punto donde no hay
   competencia directa — hay que dejar de "regalarlo" con precios tan bajos que no reflejen
   ese valor.

## 4. Estructura de precios propuesta

| Plan | Trabajadores | Sucursales | Empresas | Agente IA legal | Precio mensual sugerido | Precio anual sugerido (≈2 meses gratis) |
|---|---|---|---|---|---|---|
| **Free** (arranque) | 5 | 0 | 1 | ✗ | $0 — trial 7 días, luego solo lectura o upgrade | — |
| **PyME** | hasta 50 | hasta 5 | 1 | ✗ (plantillas con IA sí incluidas en actas/contratos) | **$799 MXN + IVA** | **$7,990 MXN + IVA** |
| **Full** | ilimitado | ilimitado | 1 | ✓ | **$1,499 MXN + IVA** | **$14,990 MXN + IVA** |
| **Despacho** | ilimitado por empresa | ilimitado | hasta 10 | ✓ | **$2,999 MXN + IVA** | **$29,990 MXN + IVA** |
| Empresa adicional en Despacho | — | — | c/u extra sobre 10 | ✓ | **+$250 MXN/mes por empresa** | — |

**Por qué estos números y no los del archivo actual (499/999/1999):**

- A 50 trabajadores, $799 MXN/mes equivale a ~$16 MXN/trabajador/mes — muy por debajo de
  cualquier competidor con funcionalidad comparable (que ronda $150–$400 MXN/trabajador/mes
  todo incluido), y aun así casi el doble del precio original planteado (499). Ese margen
  extra financia soporte y dejar el precio de entrada creíble para un producto que incluye
  documentos legales, no solo cálculo de nómina.
- **Full** a $1,499 es donde vive la propuesta de valor más fuerte: trabajadores ilimitados +
  IA legal completa por precio fijo. Aun con 150 trabajadores son ~$10 MXN/trabajador/mes —
  imposible de igualar por un competidor que cobra por cabeza. Subirlo de 999 a 1,499 sigue
  dejando un abismo de precio frente a Runa/Worky/Buk sin regalar el producto.
- **Despacho** apunta a contadores/abogados laboralistas que llevan varias PyMEs — hoy no hay
  nadie en el mercado mexicano ofreciendo blindaje legal multi-empresa a este precio; a
  $2,999/mes por 10 empresas son ~$300 MXN/empresa/mes, un ancla de venta muy fuerte para
  despachos que hoy cobran a cada cliente por redactar documentos a mano.
- El **free** tal cual está (trial de 7 días) es correcto para conversión, pero conviene
  evaluar un freemium permanente muy acotado (2–3 trabajadores, sin IA, con marca de agua en
  documentos) como imán de leads adicional a LiquidaLFT — así lo hace parte del mercado barato
  (Biocheck, Runa) para captar PyMEs micro antes de que decidan por precio.

## 5. Notas de implementación

- Todos los precios de competidores en México se listan **+ IVA**; mantener esa convención
  para no verse "más caro" en la comparación superficial.
- Varios competidores (Worky) exigen **pago anual obligatorio** para empresas <50
  trabajadores. Ofrecer mensualidad sin ese candado es otro diferenciador de fricción baja
  para la venta inicial — mantenerlo.
- Considerar un descuento de lanzamiento (ej. 20% los primeros 3 meses) para los primeros
  clientes reales en México, dado que la marca no tiene track record todavía frente a Runa/Buk.
- Actualizar `app/migrations/ADMIN_PLANES.md` con los nuevos precios una vez definidos:
  ```sql
  UPDATE public.planes SET precio_mensual = 799  WHERE codigo = 'pyme';
  UPDATE public.planes SET precio_mensual = 1499 WHERE codigo = 'full';
  UPDATE public.planes SET precio_mensual = 2999 WHERE codigo = 'despacho';
  ```

## 6. Limitaciones de esta investigación

Los precios de Runa, Worky, Buk, Rankmi y Factorial en su mayoría no están publicados con cifras
exactas y verificables (cotización personalizada); las cifras aquí vienen de comparadores de
terceros (ComparaSoftware, Capterra) y un artículo comparativo de Biocheck, que es a su vez un
competidor con interés en mostrarse como el más barato — tómense como **rangos orientativos**,
no como lista de precios oficial. Antes de fijar precio final conviene: (1) pedir cotización
real como prospecto a Runa/Worky/Buk para una PyME de ~30 trabajadores, y (2) validar con 3–5
clientes potenciales cuánto pagan hoy por nómina + asesoría legal laboral combinadas.
