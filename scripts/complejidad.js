#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// Capital Humano MX — complejidad ciclomática (McCabe)
//
// Mide la complejidad ciclomática de cada función del proyecto replicando la
// regla `complexity` de ESLint: base 1 por función, +1 por cada `if`, `for`,
// `for-in`, `for-of`, `while`, `do-while`, `catch`, ternario, operador lógico
// (`&&`, `||`, `??`), `case` con test y asignación lógica (`&&=`, `||=`, `??=`).
// Cada punto de decisión se atribuye a la función que lo contiene: las
// funciones anidadas y los callbacks cuentan por separado, igual que ESLint.
//
// POR QUÉ ESTE SCRIPT Y NO ESLINT
// El proyecto no tiene package.json ni build de Node: es HTML+JS servido tal
// cual por Netlify. Meter ESLint significaría meter node_modules, un lockfile y
// un paso de build a un repo que hoy no lo necesita. En vez de eso este script
// usa el parser acorn que Node YA trae embebido (es literalmente el mismo
// parser que usa ESLint por dentro), así que no instala absolutamente nada.
//
// El precio es que acorn embebido vive en un módulo interno de Node y sólo es
// accesible con la bandera --expose-internals. El script se re-lanza solo con
// esa bandera, así que se invoca normal:
//
//     node scripts/complejidad.js
//
// Si algún día una versión de Node mueve esa ruta interna, el script lo dice
// con un mensaje claro en vez de reventar; el arreglo es `npm i -g acorn` (lo
// intenta como respaldo) o migrar a ESLint. Verificado con Node v24.
//
// USO
//     node scripts/complejidad.js                        informe completo
//     node scripts/complejidad.js app/js/nomina.js       sólo unos archivos
//     node scripts/complejidad.js --limite 15            cambia el umbral
//     node scripts/complejidad.js --desglose             qué infla cada función
//     node scripts/complejidad.js --json                 salida para otro script
//     node scripts/complejidad.js --guardar-base         fija la línea base
//     node scripts/complejidad.js --base --fallar        falla sólo si EMPEORA
//
// LA LÍNEA BASE (por qué existe)
// Hoy hay decenas de funciones por encima del umbral. Poner un `--fallar` seco
// significaría tener el check en rojo permanente, que es lo mismo que no
// tenerlo. Con `--base` el script sólo falla si una función EMPEORA o si
// aparece una función nueva por encima del límite: el código viejo se puede ir
// arreglando sin prisa y el nuevo ya no puede añadir deuda.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

const fs = require('fs');
const path = require('path');

// ═══════════════════════════════════════════════════════════════════════════
//  ARRANQUE: acorn vive en los internals de Node, hay que re-lanzarse
// ═══════════════════════════════════════════════════════════════════════════

function cargarAcorn() {
  try {
    return require('internal/deps/acorn/acorn/dist/acorn');
  } catch (e) {
    try {
      return require('acorn'); // respaldo si alguien lo instaló aparte
    } catch (e2) {
      return null;
    }
  }
}

if (!process.execArgv.includes('--expose-internals') && !cargarAcorn()) {
  // --no-warnings silencia el aviso de experimental de stripTypeScriptTypes,
  // que se usa para las Edge Functions en TypeScript.
  const r = require('child_process').spawnSync(
    process.execPath,
    ['--expose-internals', '--no-warnings', __filename, ...process.argv.slice(2)],
    { stdio: 'inherit' },
  );
  process.exit(r.status === null ? 1 : r.status);
}

const acorn = cargarAcorn();
if (!acorn) {
  console.error('complejidad: no se encontró acorn.');
  console.error('  Node dejó de exponer internal/deps/acorn en esta versión (' + process.version + ').');
  console.error('  Solución rápida: npm i -g acorn   ·   Solución de fondo: migrar a ESLint.');
  process.exit(2);
}

let stripTypes = null;
try {
  stripTypes = require('node:module').stripTypeScriptTypes;
} catch (e) { /* Node viejo: las .ts se reportarán como no analizables */ }

// ═══════════════════════════════════════════════════════════════════════════
//  QUÉ CUENTA COMO PUNTO DE DECISIÓN (idéntico a la regla `complexity`)
// ═══════════════════════════════════════════════════════════════════════════

const FUNCIONES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const SUMAN_UNO = new Set([
  'IfStatement', 'ForStatement', 'ForInStatement', 'ForOfStatement',
  'WhileStatement', 'DoWhileStatement', 'CatchClause', 'ConditionalExpression',
  'LogicalExpression',
]);
const ASIGNACION_LOGICA = new Set(['&&=', '||=', '??=']);
const IGNORAR_CLAVES = new Set(['type', 'loc', 'start', 'end', 'range']);

// Etiqueta legible del punto de decisión, para --desglose. Distinguir `||` de
// `if` importa: 40 `||` de valores por defecto no son el mismo riesgo que 40
// `if` de flujo real, aunque McCabe los sume igual.
function etiqueta(nodo) {
  switch (nodo.type) {
    case 'IfStatement': return 'if';
    case 'ConditionalExpression': return 'ternario ?:';
    case 'LogicalExpression': return 'lógico ' + nodo.operator;
    case 'CatchClause': return 'catch';
    case 'SwitchCase': return 'case';
    case 'AssignmentExpression': return 'asignación ' + nodo.operator;
    default: return 'bucle';
  }
}

// ═══════════════════════════════════════════════════════════════════════════
//  DESCUBRIMIENTO DE ARCHIVOS
// ═══════════════════════════════════════════════════════════════════════════

const RUTAS_POR_DEFECTO = ['app', 'supabase/functions', 'docs'];
// .claude/worktrees guarda copias completas del código de ramas viejas: si no
// se excluyen, cada función se cuenta media docena de veces.
const CARPETAS_EXCLUIDAS = new Set(['node_modules', '.git', '.claude', '_revisar_para_borrar']);

function normalizar(p) {
  return p.split(path.sep).join('/');
}

function recolectar(ruta, acc) {
  let st;
  try {
    st = fs.statSync(ruta);
  } catch (e) {
    console.error('complejidad: no existe ' + ruta);
    return acc;
  }
  if (st.isFile()) {
    if (ruta.endsWith('.js') || ruta.endsWith('.ts')) acc.push(normalizar(ruta));
    return acc;
  }
  for (const ent of fs.readdirSync(ruta, { withFileTypes: true })) {
    if (ent.isDirectory()) {
      if (CARPETAS_EXCLUIDAS.has(ent.name)) continue;
      recolectar(path.join(ruta, ent.name), acc);
    } else if (ent.name.endsWith('.js') || ent.name.endsWith('.ts')) {
      acc.push(normalizar(path.join(ruta, ent.name)));
    }
  }
  return acc;
}

// ═══════════════════════════════════════════════════════════════════════════
//  ANÁLISIS
// ═══════════════════════════════════════════════════════════════════════════

// Nombre legible de una función anónima a partir de dónde está colgada.
function nombreDe(nodo, padre) {
  if (nodo.id && nodo.id.name) return nodo.id.name;
  if (padre) {
    if (padre.type === 'VariableDeclarator' && padre.id && padre.id.name) return padre.id.name;
    if (padre.type === 'Property' || padre.type === 'MethodDefinition' || padre.type === 'PropertyDefinition') {
      if (padre.key) return padre.key.name || padre.key.value || '<clave>';
    }
    if (padre.type === 'AssignmentExpression' && padre.left) {
      const izq = padre.left;
      if (izq.type === 'Identifier') return izq.name;
      if (izq.type === 'MemberExpression' && izq.property) {
        return izq.property.name || izq.property.value || '<propiedad>';
      }
    }
    if (padre.type === 'CallExpression' || padre.type === 'NewExpression') return '<callback>';
  }
  return '<anónima>';
}

function analizar(archivo) {
  let fuente = fs.readFileSync(archivo, 'utf8');
  if (archivo.endsWith('.ts')) {
    if (!stripTypes) return { error: 'Node ' + process.version + ' no puede quitar los tipos de TypeScript' };
    try {
      fuente = stripTypes(fuente, { mode: 'strip' });
    } catch (e) {
      return { error: 'no se pudieron quitar los tipos: ' + e.message };
    }
  }

  const opciones = {
    ecmaVersion: 'latest', locations: true, allowHashBang: true,
    allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true,
  };
  let ast;
  try {
    ast = acorn.parse(fuente, Object.assign({ sourceType: 'module' }, opciones));
  } catch (e1) {
    try {
      ast = acorn.parse(fuente, Object.assign({ sourceType: 'script' }, opciones));
    } catch (e2) {
      return { error: e2.message };
    }
  }

  const encontradas = [];
  const pila = [{ nombre: '<nivel superior>', linea: 1, lineaFin: 0, cc: 1, puntos: {} }];

  (function recorrer(nodo, padre) {
    if (!nodo || typeof nodo.type !== 'string') return;

    const esFuncion = FUNCIONES.has(nodo.type);
    if (esFuncion) {
      pila.push({
        nombre: nombreDe(nodo, padre),
        linea: nodo.loc.start.line,
        lineaFin: nodo.loc.end.line,
        cc: 1,
        puntos: {},
      });
    }
    const actual = pila[pila.length - 1];

    const suma = SUMAN_UNO.has(nodo.type)
      || (nodo.type === 'SwitchCase' && nodo.test)
      || (nodo.type === 'AssignmentExpression' && ASIGNACION_LOGICA.has(nodo.operator));
    if (suma) {
      actual.cc++;
      const et = etiqueta(nodo);
      actual.puntos[et] = (actual.puntos[et] || 0) + 1;
    }

    for (const clave of Object.keys(nodo)) {
      if (IGNORAR_CLAVES.has(clave)) continue;
      const valor = nodo[clave];
      if (Array.isArray(valor)) {
        for (const hijo of valor) if (hijo && typeof hijo.type === 'string') recorrer(hijo, nodo);
      } else if (valor && typeof valor.type === 'string') {
        recorrer(valor, nodo);
      }
    }

    if (esFuncion) encontradas.push(pila.pop());
  })(ast, null);

  // El código a nivel de módulo sólo se reporta si de verdad ramifica.
  const nivelSuperior = pila.pop();
  if (nivelSuperior.cc > 1) {
    nivelSuperior.lineaFin = ast.loc.end.line;
    encontradas.push(nivelSuperior);
  }

  return { funciones: encontradas };
}

// ═══════════════════════════════════════════════════════════════════════════
//  ARGUMENTOS
// ═══════════════════════════════════════════════════════════════════════════

const args = process.argv.slice(2);
const opt = {
  limite: 20, // el mismo default que ESLint
  top: 25,
  desglose: false,
  json: false,
  base: false,
  guardarBase: false,
  fallar: false,
  rutas: [],
};
const RUTA_BASE = path.join(__dirname, 'complejidad.base.json');

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--limite') opt.limite = parseInt(args[++i], 10);
  else if (a === '--top') opt.top = parseInt(args[++i], 10);
  else if (a === '--desglose') opt.desglose = true;
  else if (a === '--json') opt.json = true;
  else if (a === '--base') opt.base = true;
  else if (a === '--guardar-base') opt.guardarBase = true;
  else if (a === '--fallar') opt.fallar = true;
  else if (a === '--ayuda' || a === '-h' || a === '--help') {
    console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 44).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
    process.exit(0);
  } else if (a.startsWith('--')) {
    console.error('complejidad: opción desconocida ' + a);
    process.exit(2);
  } else opt.rutas.push(a);
}

if (!opt.rutas.length) opt.rutas = RUTAS_POR_DEFECTO.filter(r => fs.existsSync(r));

// ═══════════════════════════════════════════════════════════════════════════
//  EJECUCIÓN
// ═══════════════════════════════════════════════════════════════════════════

const archivos = [];
for (const r of opt.rutas) recolectar(r, archivos);
archivos.sort();

const funciones = [];
const errores = [];
for (const archivo of archivos) {
  const res = analizar(archivo);
  if (res.error) {
    errores.push({ archivo, error: res.error });
    continue;
  }
  for (const fn of res.funciones) funciones.push(Object.assign({ archivo }, fn));
}

// Clave estable para la línea base: el número de línea se mueve con cualquier
// edición, así que no puede formar parte de la identidad de la función. Cuando
// hay varias con el mismo nombre en un archivo (callbacks, sobre todo) se
// desempata por orden de aparición.
const vistas = new Map();
for (const fn of funciones.slice().sort((a, b) => a.archivo.localeCompare(b.archivo) || a.linea - b.linea)) {
  const raiz = fn.archivo + '::' + fn.nombre;
  const n = (vistas.get(raiz) || 0) + 1;
  vistas.set(raiz, n);
  fn.clave = n === 1 ? raiz : raiz + '#' + n;
}

const ordenadas = funciones.slice().sort((a, b) => b.cc - a.cc || a.archivo.localeCompare(b.archivo));
const infractoras = ordenadas.filter(f => f.cc > opt.limite);

// ── Línea base ──────────────────────────────────────────────────────────────
if (opt.guardarBase) {
  const base = {};
  for (const f of funciones) if (f.cc > opt.limite) base[f.clave] = f.cc;
  fs.writeFileSync(RUTA_BASE, JSON.stringify({ limite: opt.limite, funciones: base }, null, 2) + '\n');
  console.log('complejidad: línea base guardada en ' + normalizar(path.relative(process.cwd(), RUTA_BASE)) +
    ' (' + Object.keys(base).length + ' funciones por encima de ' + opt.limite + ')');
  process.exit(0);
}

let regresiones = [];
let nuevas = [];
if (opt.base) {
  if (!fs.existsSync(RUTA_BASE)) {
    console.error('complejidad: no hay línea base. Créala con --guardar-base.');
    process.exit(2);
  }
  const base = JSON.parse(fs.readFileSync(RUTA_BASE, 'utf8')).funciones;
  for (const f of funciones) {
    const previo = base[f.clave];
    if (previo === undefined) {
      if (f.cc > opt.limite) nuevas.push(f);
    } else if (f.cc > previo) {
      regresiones.push(Object.assign({ previo }, f));
    }
  }
}

// ── Salida ──────────────────────────────────────────────────────────────────
if (opt.json) {
  console.log(JSON.stringify({ limite: opt.limite, funciones: ordenadas, infractoras: infractoras.length, regresiones, nuevas, errores }, null, 2));
} else {
  const ccs = funciones.map(f => f.cc).sort((a, b) => a - b);
  const suma = ccs.reduce((a, b) => a + b, 0);
  const pct = p => ccs[Math.min(ccs.length - 1, Math.floor(ccs.length * p))];

  console.log('');
  console.log('COMPLEJIDAD CICLOMÁTICA — ' + archivos.length + ' archivos, ' + funciones.length + ' funciones');
  console.log('media ' + (suma / (funciones.length || 1)).toFixed(2) +
    '   mediana ' + pct(0.5) + '   p90 ' + pct(0.9) + '   p95 ' + pct(0.95) +
    '   máx ' + (ccs[ccs.length - 1] || 0));
  console.log('');

  for (const u of [10, 15, 20, 30]) {
    const n = funciones.filter(f => f.cc > u).length;
    const marca = u === opt.limite ? ' <- límite' : '';
    console.log('  > ' + String(u).padStart(2) + ':  ' + String(n).padStart(4) + ' funciones  (' +
      (100 * n / (funciones.length || 1)).toFixed(1) + '%)' + marca);
  }

  if (infractoras.length) {
    console.log('');
    console.log('POR ENCIMA DE ' + opt.limite + ' (' + infractoras.length + ')');
    for (const f of infractoras.slice(0, opt.top)) {
      const largo = f.lineaFin ? String(f.lineaFin - f.linea + 1) + ' ln' : '';
      console.log('  ' + String(f.cc).padStart(4) + '  ' + largo.padStart(7) + '  ' +
        f.archivo + ':' + f.linea + '  ' + f.nombre);
      if (opt.desglose) {
        const detalle = Object.entries(f.puntos).sort((a, b) => b[1] - a[1])
          .map(([k, v]) => v + ' ' + k).join(', ');
        console.log('        ' + detalle);
      }
    }
    if (infractoras.length > opt.top) {
      console.log('  ... y ' + (infractoras.length - opt.top) + ' más (usa --top ' + infractoras.length + ')');
    }
  }

  if (opt.base) {
    console.log('');
    if (!regresiones.length && !nuevas.length) {
      console.log('LÍNEA BASE: sin regresiones.');
    } else {
      for (const f of regresiones) {
        console.log('  REGRESIÓN  ' + f.previo + ' -> ' + f.cc + '   ' + f.archivo + ':' + f.linea + '  ' + f.nombre);
      }
      for (const f of nuevas) {
        console.log('  NUEVA      ' + f.cc + ' (límite ' + opt.limite + ')   ' + f.archivo + ':' + f.linea + '  ' + f.nombre);
      }
    }
  }

  if (errores.length) {
    console.log('');
    console.log('NO ANALIZADOS');
    for (const e of errores) console.log('  ' + e.archivo + ': ' + e.error);
  }
  console.log('');
}

// Con --base sólo importa empeorar; sin ella, cualquier función sobre el límite.
if (opt.fallar) {
  const mal = opt.base ? (regresiones.length + nuevas.length) : infractoras.length;
  process.exit(mal > 0 ? 1 : 0);
}
process.exit(0);
