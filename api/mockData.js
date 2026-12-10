// api/mockData.js
// Datos sintéticos y determinísticos para modo DEMO (portafolio / entrevista).
// Sin conexión a base de datos ni datos reales corporativos.

import crypto from 'crypto';
import * as xlsx from 'xlsx';

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const REGION_ESTADOS = [
  { region: 'CENTRAL', estado: 'Miranda' },
  { region: 'CENTRAL', estado: 'Distrito Capital' },
  { region: 'CENTRAL', estado: 'Carabobo' },
  { region: 'CENTRAL', estado: 'Aragua' },
  { region: 'OCCIDENTE', estado: 'Zulia' },
  { region: 'OCCIDENTE', estado: 'Lara' },
  { region: 'OCCIDENTE', estado: 'Falcón' },
  { region: 'ORIENTE', estado: 'Anzoátegui' },
  { region: 'ORIENTE', estado: 'Sucre' },
  { region: 'ORIENTE', estado: 'Monagas' },
  { region: 'ANDES', estado: 'Táchira' },
  { region: 'ANDES', estado: 'Mérida' },
  { region: 'LLANOS', estado: 'Barinas' },
  { region: 'GUAYANA', estado: 'Bolívar' },
];

const SUB_MODALIDADES = ['ESFUERZO PROPIO', 'LLAVE EN MANO', 'ALIANZA'];

const PREFIJOS_CENTRAL = [
  'CENTRAL NORTE',
  'NODO DEMO',
  'CENTRAL SUR',
  'CENTRAL ESTE',
  'CENTRAL OESTE',
  'NODO METRO',
  'ESTACIÓN CENTRAL',
];

const MUNICIPIOS_DEMO = [
  'Municipio Demo A',
  'Municipio Demo B',
  'Municipio Demo C',
  'Municipio Demo D',
  'Municipio Demo E',
];

const PROVEEDORES_OLT = [
  { proveedor: 'HUAWEI', modelos: ['MA5800-X15', 'MA5800-X7', 'MA5608T'] },
  { proveedor: 'ZTE', modelos: ['ZXA10 C600', 'ZXA10 C650', 'ZXA10 C300'] },
  { proveedor: 'NOKIA', modelos: ['ISAM 7360 FX-16', 'ISAM 7360 FX-8'] },
  { proveedor: 'FIBERHOME', modelos: ['AN5516-06', 'AN6000-17'] },
];

const MODELOS_CONTRATACION = ['LLAVE EN MANO', 'ESFUERZO PROPIO', 'ALIANZA'];

/**
 * Generador pseudoaleatorio determinístico (Mulberry32) con semilla fija.
 */
function createSeededRng(seed = 20260401) {
  let state = seed >>> 0;
  return function next() {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function buildDate(year, monthIndex, day) {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function buildDemoUsuarios() {
  return [
    {
      id: 1,
      nombre: 'Administrador Demo',
      email: 'admin@demo.local',
      password_hash: 'demo123',
      rol: 'admin',
      created_at: '2026-01-10T09:00:00.000Z',
    },
    {
      id: 2,
      nombre: 'Gerente Proyectos Demo',
      email: 'gerente@demo.local',
      password_hash: 'demo123',
      rol: 'admin',
      created_at: '2026-01-15T10:30:00.000Z',
    },
    {
      id: 3,
      nombre: 'Analista Datos Demo',
      email: 'analista@demo.local',
      password_hash: 'demo123',
      rol: 'viewer',
      created_at: '2026-02-01T14:15:00.000Z',
    },
  ];
}

function buildGponHistorico(rng) {
  const rows = [];
  const years = [2022, 2023, 2024, 2025, 2026];
  const portChoices = [128, 192, 256, 384, 512, 640, 768, 1024];

  // 250 filas determinísticas: ~40 por año 2022-2025 y ~90 en 2026 para buena densidad mensual/semanal
  const countsByYear = {
    2022: 36,
    2023: 38,
    2024: 42,
    2025: 44,
    2026: 90,
  };

  let odnCounter = 1;
  for (const year of years) {
    const count = countsByYear[year];
    for (let i = 0; i < count; i++) {
      const geo = REGION_ESTADOS[(i + year) % REGION_ESTADOS.length];
      const mesIdx = year === 2026 ? (i + Math.floor(i / REGION_ESTADOS.length)) % 12 : Math.floor(rng() * 12);
      const mes = MESES[mesIdx];
      const day = 1 + Math.floor(rng() * 28);
      const prefix = PREFIJOS_CENTRAL[(i + mesIdx) % PREFIJOS_CENTRAL.length];
      const centralNum = pad2(((i + 1) % 24) + 1);
      const central = `${prefix} ${centralNum}`;
      const odn = `ODN-DEMO-${String(odnCounter++).padStart(3, '0')}`;
      const sub_modalidad = SUB_MODALIDADES[Math.floor(rng() * SUB_MODALIDADES.length)];
      const puertos_certificados = pick(rng, portChoices);

      rows.push({
        region: geo.region,
        central,
        anio_entrega: year,
        estado: geo.estado,
        puertos_certificados,
        odn,
        sub_modalidad,
        mes,
        mes_2: mes,
        fecha_de_publicacion_de_ggpm_informa: buildDate(year, mesIdx, day),
      });
    }
  }
  return rows;
}

function buildPlanPoa(rng) {
  const rows = [];
  const poaPortChoices = [256, 384, 512, 640, 768, 896, 1024];

  // 120 filas cubriendo los 14 estados y los 12 meses para un cruce realista con GPON 2026
  for (let i = 0; i < 120; i++) {
    const geo = REGION_ESTADOS[i % REGION_ESTADOS.length];
    const mesIdx = Math.floor(i / REGION_ESTADOS.length) * 1 + (i % 12);
    const mes = MESES[mesIdx % 12];
    const municipio = MUNICIPIOS_DEMO[(i + Math.floor(rng() * 3)) % MUNICIPIOS_DEMO.length];
    const puertos_construir = pick(rng, poaPortChoices);

    rows.push({
      region: geo.region,
      estado: geo.estado,
      municipio,
      mes,
      puertos_construir,
    });
  }
  return rows;
}

function buildAvanceOlt(rng) {
  const rows = [];
  const total = 80;
  const avanceSteps = [0.15, 0.25, 0.4, 0.55, 0.65, 0.75, 0.85, 0.92];

  for (let i = 0; i < total; i++) {
    const geo = REGION_ESTADOS[i % REGION_ESTADOS.length];
    const prefix = PREFIJOS_CENTRAL[i % PREFIJOS_CENTRAL.length];
    const cc_central = `CC-DEMO-${String(i + 1).padStart(3, '0')}`;
    const nombre_central = `${prefix} ${pad2((i % 20) + 1)} (${geo.estado.toUpperCase()})`;

    const origProvObj = PROVEEDORES_OLT[i % PROVEEDORES_OLT.length];
    const proveedor_original = origProvObj.proveedor;
    const modelo_original = pick(rng, origProvObj.modelos);
    const modelo_contratacion = pick(rng, MODELOS_CONTRATACION);

    // Distribución de estatus:
    // 0..39 -> Instalada (40)
    // 40..54 -> En Construcción (15)
    // 55..64 -> En Migración (10)
    // 65..79 -> Reubicado / cambio de tecnología (15)
    let estatus_olt = 'Instalada';
    let proveedor_actual = null;
    let modelo_actual = null;
    let avance = 1.0;

    if (i >= 40 && i < 55) {
      estatus_olt = 'En Construcción';
      avance = pick(rng, avanceSteps);
    } else if (i >= 55 && i < 65) {
      estatus_olt = 'En Migración';
      avance = pick(rng, [0.45, 0.6, 0.75, 0.85]);
      // Algunos en migración también tienen proveedor/modelo destino
      if (i % 2 === 0) {
        const nextProvObj = PROVEEDORES_OLT[(i + 1) % PROVEEDORES_OLT.length];
        proveedor_actual = nextProvObj.proveedor;
        modelo_actual = pick(rng, nextProvObj.modelos);
      }
    } else if (i >= 65) {
      estatus_olt = 'Reubicado';
      avance = 1.0;
      const nextProvObj = PROVEEDORES_OLT[(i + 1) % PROVEEDORES_OLT.length];
      proveedor_actual = nextProvObj.proveedor;
      modelo_actual = pick(rng, nextProvObj.modelos);
    }

    const cantidad_olt = rng() > 0.78 ? 2 : 1;
    const tarjetas = pick(rng, [4, 6, 8, 12, 16]) * cantidad_olt;
    const puertos = tarjetas * 16;
    const tarjetas_insertadas =
      estatus_olt === 'Instalada' || estatus_olt === 'Reubicado'
        ? tarjetas
        : Math.max(1, Math.round(tarjetas * avance));

    const plan_100 = i % 3 === 0 ? 'SI' : 'NO';
    const olt_plan_100_huawei =
      plan_100 === 'SI' && (proveedor_original === 'HUAWEI' || proveedor_actual === 'HUAWEI')
        ? 'SI'
        : 'NO';

    const instYear = estatus_olt === 'Instalada' || estatus_olt === 'Reubicado' ? pick(rng, [2024, 2025, 2026]) : 2026;
    const instMonth = Math.floor(rng() * 12);
    const instDay = 1 + Math.floor(rng() * 28);
    const fechaInstalacion = buildDate(instYear, instMonth, instDay);

    let fechaAceptacion = null;
    if (estatus_olt === 'Instalada' || estatus_olt === 'Reubicado') {
      const migYear = instYear === 2024 ? pick(rng, [2024, 2025]) : instYear;
      const migMonth = (instMonth + 1) % 12;
      fechaAceptacion = buildDate(migYear, migMonth, 1 + Math.floor(rng() * 27));
    }

    rows.push({
      region: geo.region,
      estado: geo.estado,
      cc_central,
      nombre_central,
      cantidad_olt,
      proveedor_original,
      modelo_original,
      proveedor_actual,
      modelo_actual,
      modelo_contratacion,
      tarjetas,
      puertos,
      tarjetas_insertadas,
      plan_100,
      olt_plan_100_huawei,
      fecha_instalacion_real_estimada: fechaInstalacion,
      fecha_de_instalacion_real_estimada: fechaInstalacion,
      fecha_aceptacion_migracion: fechaAceptacion,
      estatus_olt,
      avance,
    });
  }
  return rows;
}

function createInitialMockState() {
  const rng = createSeededRng(20260401);
  return {
    usuarios: buildDemoUsuarios(),
    gponHistorico: buildGponHistorico(rng),
    planPoa: buildPlanPoa(rng),
    avanceOlt: buildAvanceOlt(rng),
    sharedViews: new Map(),
    lastUpload: {
      endpoint_type: 'gpon',
      file_name: 'GPON_Demo_Sintetico.xlsx',
      uploaded_by: 'Administrador Demo',
      uploaded_email: 'admin@demo.local',
      uploaded_at: '2026-06-01T14:30:00.000Z',
    },
  };
}

export const DEMO_TABLE_COLUMNS = {
  gpon: [
    'region',
    'central',
    'ano_entrega',
    'anio_entrega',
    'estado',
    'puertos_certificados',
    'odn',
    'sub_modalidad',
    'mes',
    'mes_2',
    'fecha_de_publicacion_de_ggpm_informa',
  ],
  poa: ['region', 'estado', 'municipio', 'mes', 'puertos_construir', 'puertos_a_construir'],
  olt: [
    'region',
    'estado',
    'cc_central',
    'nombre_central',
    'cantidad_olt',
    'proveedor_original',
    'modelo_original',
    'proveedor_actual',
    'modelo_actual',
    'modelo_contratacion',
    'tarjetas',
    'puertos',
    'tarjetas_insertadas',
    'plan_100',
    'olt_plan_100_huawei',
    'fecha_instalacion_real_estimada',
    'fecha_de_instalacion_real_estimada',
    'fecha_aceptacion_migracion',
    'estatus_olt',
    'avance',
  ],
};

export const mockState = createInitialMockState();

export function isDemoMode() {
  return process.env.DEMO_MODE === 'true' || !process.env.DATABASE_URL;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function demoLogin(email, password) {
  if (!email || !password) {
    return { status: 400, body: { error: 'Correo electrónico y contraseña son obligatorios' } };
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = mockState.usuarios.find(
    (u) => u.email.toLowerCase() === normalizedEmail && u.password_hash === String(password)
  );
  if (!user) {
    return { status: 401, body: { error: 'Credenciales incorrectas' } };
  }
  return {
    status: 200,
    body: {
      message: 'Inicio de sesión exitoso',
      user: {
        id: user.id,
        nombre: user.nombre,
        email: user.email,
        rol: user.rol,
      },
    },
  };
}

export function demoGetUsuarios() {
  return mockState.usuarios.map(({ password_hash: _pw, ...safeUser }) => safeUser);
}

export function demoCreateUsuario({ nombre, email, password_hash, rol }) {
  if (!nombre || !email || !password_hash || !rol) {
    return { status: 400, body: { error: 'Faltan campos obligatorios' } };
  }
  const cleanEmail = String(email).trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    return { status: 400, body: { error: 'El correo electrónico no tiene un formato válido' } };
  }
  if (mockState.usuarios.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return { status: 409, body: { error: 'El correo electrónico ya está registrado' } };
  }
  const nextId = mockState.usuarios.reduce((max, u) => Math.max(max, Number(u.id) || 0), 0) + 1;
  const newUser = {
    id: nextId,
    nombre: String(nombre).trim(),
    email: cleanEmail,
    password_hash: String(password_hash),
    rol: String(rol).trim(),
    created_at: new Date().toISOString(),
  };
  mockState.usuarios.push(newUser);
  const { password_hash: _pw, ...safeUser } = newUser;
  return { status: 201, body: safeUser };
}

export function demoUpdateUsuario(id, { nombre, email, password_hash, rol }) {
  const numId = Number(id);
  const idx = mockState.usuarios.findIndex((u) => Number(u.id) === numId);
  if (idx === -1) {
    return { status: 404, body: { error: 'Usuario no encontrado' } };
  }
  const cleanEmail = email ? String(email).trim().toLowerCase() : mockState.usuarios[idx].email;
  if (!EMAIL_REGEX.test(cleanEmail)) {
    return { status: 400, body: { error: 'El correo electrónico no tiene un formato válido' } };
  }
  if (mockState.usuarios.some((u, i) => i !== idx && u.email.toLowerCase() === cleanEmail)) {
    return { status: 409, body: { error: 'El correo electrónico ya está registrado' } };
  }
  const updated = {
    ...mockState.usuarios[idx],
    nombre: nombre ? String(nombre).trim() : mockState.usuarios[idx].nombre,
    email: cleanEmail,
    rol: rol ? String(rol).trim() : mockState.usuarios[idx].rol,
    password_hash: password_hash ? String(password_hash) : mockState.usuarios[idx].password_hash,
  };
  mockState.usuarios[idx] = updated;
  const { password_hash: _pw, ...safeUser } = updated;
  return { status: 200, body: safeUser };
}

export function demoDeleteUsuario(id) {
  const numId = Number(id);
  const idx = mockState.usuarios.findIndex((u) => Number(u.id) === numId);
  if (idx === -1) {
    return { status: 404, body: { error: 'Usuario no encontrado' } };
  }
  mockState.usuarios.splice(idx, 1);
  return { status: 200, body: { message: 'Usuario eliminado exitosamente' } };
}

export function demoCreateShare({ view_name, filters }) {
  if (!view_name) {
    return { status: 400, body: { error: 'El nombre de la vista es obligatorio' } };
  }
  const token = crypto.randomUUID();
  mockState.sharedViews.set(token, {
    view_name,
    filters: filters || {},
    created_at: new Date().toISOString(),
  });
  return { status: 201, body: { token } };
}

export function demoGetShare(token) {
  const entry = mockState.sharedViews.get(token);
  if (!entry) {
    return { status: 404, body: { error: 'Enlace no encontrado o expirado' } };
  }
  return {
    status: 200,
    body: { view_name: entry.view_name, filters: entry.filters },
  };
}

function sanitizeHeader(k) {
  return String(k)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/g, 'n')
    .replace(/Ñ/g, 'n')
    .replace(/[\s.\-/]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

export function demoUploadExcel(type, fileBuffer, originalName, uploadedBy, uploadedEmail) {
  const allowedCols = DEMO_TABLE_COLUMNS[type];
  if (!allowedCols) {
    return { status: 400, body: { error: 'Tipo de archivo no válido' } };
  }
  if (!fileBuffer) {
    return { status: 400, body: { error: 'No se subió ningún archivo' } };
  }

  const workbook = xlsx.read(fileBuffer, { type: 'buffer' });
  if (!workbook.SheetNames.length) {
    return { status: 400, body: { error: 'El archivo Excel no contiene hojas' } };
  }

  const matchesCol = (sanitizedHeader) => {
    if (allowedCols.includes(sanitizedHeader)) return true;
    if (sanitizedHeader.length >= 10) {
      return allowedCols.some((col) => col.startsWith(sanitizedHeader) || sanitizedHeader.startsWith(col));
    }
    return false;
  };

  let bestSheetName = workbook.SheetNames[0];
  let bestSheetMatchCount = 0;
  let bestSheetAllRows = null;
  let bestSheetRowCount = 0;

  for (const sName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sName];
    if (!sheet) continue;
    const rows = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: null });
    for (let i = 0; i < Math.min(rows.length, 20); i++) {
      const row = rows[i];
      if (!row || !Array.isArray(row)) continue;
      const matchCount = row.filter((cell) => cell != null && matchesCol(sanitizeHeader(cell))).length;
      if (
        matchCount > bestSheetMatchCount ||
        (matchCount === bestSheetMatchCount && matchCount > 0 && rows.length > bestSheetRowCount)
      ) {
        bestSheetMatchCount = matchCount;
        bestSheetName = sName;
        bestSheetAllRows = rows;
        bestSheetRowCount = rows.length;
      }
    }
  }

  const allRows =
    bestSheetAllRows || xlsx.utils.sheet_to_json(workbook.Sheets[bestSheetName], { header: 1, defval: null });

  let bestHeaderRow = -1;
  let bestMatchCount = 0;
  for (let i = 0; i < Math.min(allRows.length, 20); i++) {
    const row = allRows[i];
    if (!row || !Array.isArray(row)) continue;
    const matchCount = row.filter((cell) => cell != null && matchesCol(sanitizeHeader(cell))).length;
    if (matchCount > bestMatchCount) {
      bestMatchCount = matchCount;
      bestHeaderRow = i;
    }
  }

  if (bestHeaderRow === -1 || bestMatchCount < 2) {
    return {
      status: 400,
      body: {
        error: `No se encontró una fila de encabezados válida en el Excel. Columnas esperadas: ${allowedCols.slice(0, 8).join(', ')}...`,
      },
    };
  }

  const headerRow = allRows[bestHeaderRow].map((cell) => {
    if (cell == null) return null;
    const sanitized = sanitizeHeader(cell);
    if (allowedCols.includes(sanitized)) return sanitized;
    if (sanitized.length >= 10) {
      const match = allowedCols.find((col) => col.startsWith(sanitized) || sanitized.startsWith(col));
      if (match) return match;
    }
    return sanitized;
  });

  const dataRows = allRows.slice(bestHeaderRow + 1);
  const finalData = dataRows
    .filter((row) => row != null && Array.isArray(row) && row.some((cell) => cell != null && String(cell).trim() !== ''))
    .map((row) => {
      const obj = {};
      for (let i = 0; i < headerRow.length; i++) {
        const colName = headerRow[i];
        if (!colName || !allowedCols.includes(colName)) continue;
        const val = row[i];
        obj[colName] = val !== undefined && val !== null ? String(val).trim() : null;
      }
      if (type === 'gpon') {
        const rawAnio = obj.anio_entrega ?? obj.ano_entrega;
        if (rawAnio !== undefined && rawAnio !== null && /^\d+$/.test(String(rawAnio))) {
          obj.anio_entrega = parseInt(String(rawAnio), 10);
        }
        if (obj.puertos_certificados != null && !isNaN(Number(obj.puertos_certificados))) {
          obj.puertos_certificados = Number(obj.puertos_certificados);
        }
        if (!obj.mes_2 && obj.mes) obj.mes_2 = obj.mes;
      } else if (type === 'poa') {
        if (obj.puertos_construir != null && !isNaN(Number(obj.puertos_construir))) {
          obj.puertos_construir = Number(obj.puertos_construir);
        }
        if (obj.puertos_a_construir != null && !isNaN(Number(obj.puertos_a_construir))) {
          obj.puertos_a_construir = Number(obj.puertos_a_construir);
        }
      } else if (type === 'olt') {
        for (const numField of ['cantidad_olt', 'tarjetas', 'puertos', 'tarjetas_insertadas', 'avance']) {
          if (obj[numField] != null && !isNaN(Number(obj[numField]))) {
            obj[numField] = Number(obj[numField]);
          }
        }
      }
      return obj;
    })
    .filter((r) => Object.keys(r).length > 0)
    .filter((r) => {
      const region = (r.region || '').toLowerCase();
      const estado = (r.estado || '').toLowerCase();
      const ano = String(r.ano_entrega || r.anio_entrega || '').toLowerCase();
      return (
        !['total', 'total general', 'gran total'].includes(region) &&
        !['total', 'total general', 'gran total'].includes(estado) &&
        !['total', 'total general', 'gran total'].includes(ano)
      );
    });

  if (finalData.length === 0) {
    return {
      status: 400,
      body: { error: 'El archivo tiene encabezados válidos pero no contiene filas de datos.' },
    };
  }

  if (type === 'gpon') mockState.gponHistorico = finalData;
  else if (type === 'poa') mockState.planPoa = finalData;
  else if (type === 'olt') mockState.avanceOlt = finalData;

  mockState.lastUpload = {
    endpoint_type: type,
    file_name: originalName || `${type}_demo.xlsx`,
    uploaded_by: uploadedBy || 'Administrador Demo',
    uploaded_email: uploadedEmail || 'admin@demo.local',
    uploaded_at: new Date().toISOString(),
  };

  return {
    status: 200,
    body: { message: `[DEMO] Cargados ${finalData.length} registros en memoria` },
  };
}
