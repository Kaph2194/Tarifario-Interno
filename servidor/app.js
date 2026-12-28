'use strict';
const path = require('node:path');
const express = require('express');
const { db } = require('./db');
const { limpiar, salida, Invalido } = require('./campos');
const { cargar } = require('./cargar');
const { cifrar, coincide, huella, nuevoToken } = require('./claves');

const DURACION = 12 * 60 * 60 * 1000;
const COOKIE = 'tarifario';
const seguro = process.env.HTTPS === 'si';
const app = express();
app.disable('x-powered-by');
app.use((req, res, sigue) => {
  res.set({
    'Content-Security-Policy':
      "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  sigue();
});
app.use(express.static(path.join(__dirname, '..', 'publico')));

const api = express.Router();
app.use('/api', api);
api.use((req, res, sigue) => {
  res.set('Cache-Control', 'private, no-cache');
  // Otra página web no puede enviar este encabezado, así que no puede actuar en nombre de la persona.
  if (req.method !== 'GET' && req.get('X-Tarifario') !== '1')
    return res.status(403).json({ error: 'Solicitud no permitida.' });
  sigue();
});
api.use('/importar', express.json({ limit: '2mb' }));
api.use(express.json({ limit: '50kb' }));

const leerToken = (req) =>
  new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(req.get('cookie') || '')?.[1];
const opciones = { httpOnly: true, sameSite: 'strict', secure: seguro, path: '/' };

// Frena los intentos de adivinar contraseñas: 10 fallos por correo o 50 por equipo cada 15 minutos.
const fallos = new Map();
const bloqueado = (k, max) => {
  const f = fallos.get(k);
  if (f && f.hasta < Date.now()) fallos.delete(k);
  return (fallos.get(k)?.n || 0) >= max;
};
const contar = (k) => {
  if (fallos.size > 5000) for (const [x, f] of fallos) if (f.hasta < Date.now()) fallos.delete(x);
  const f = fallos.get(k) || { n: 0, hasta: Date.now() + 15 * 60 * 1000 };
  f.n++;
  fallos.set(k, f);
};
const falsa = cifrar('sin-usuario');

api.post('/entrar', async (req, res) => {
  const { correo: c, clave } = req.body || {};
  if (typeof c !== 'string' || typeof clave !== 'string' || c.length > 200 || clave.length > 200)
    return res.status(400).json({ error: 'Escribe el correo y la contraseña.' });
  const correo = c.trim().toLowerCase();
  const [kc, kip] = [`c:${correo}`, `ip:${req.ip}`];
  if (bloqueado(kc, 10) || bloqueado(kip, 50))
    return res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos.' });
  contar(kc);
  contar(kip);
  const u = await db('tarifario_usuarios').where({ correo }).first();
  const bien = await coincide(clave, u ? u.clave : await falsa);
  if (!u || !bien) return res.status(401).json({ error: 'El correo o la contraseña no coinciden.' });
  fallos.delete(kc);
  fallos.delete(kip);
  const token = nuevoToken();
  await db('tarifario_sesiones').where('vence', '<', Date.now()).del();
  await db('tarifario_sesiones').insert({
    huella: huella(token),
    correo: u.correo,
    vence: Date.now() + DURACION,
  });
  res.cookie(COOKIE, token, { ...opciones, maxAge: DURACION }).json({ nombre: u.nombre });
});

api.post('/salir', async (req, res) => {
  const token = leerToken(req);
  if (token)
    await db('tarifario_sesiones')
      .where({ huella: huella(token) })
      .del();
  res.clearCookie(COOKIE, opciones).json({});
});

api.use(async (req, res, sigue) => {
  const token = leerToken(req);
  const u =
    token &&
    (await db('tarifario_sesiones as s')
      .join('tarifario_usuarios as u', 'u.correo', 's.correo')
      .where('s.huella', huella(token))
      .where('s.vence', '>', Date.now())
      .first('u.nombre'));
  if (!u) return res.status(401).json({ error: 'Vuelve a entrar.' });
  req.nombre = u.nombre;
  sigue();
});

api.get('/datos', async (req, res) => {
  const [c, t] = await Promise.all([
    db('tarifario_clientes').orderBy('id'),
    db('tarifario_tarifas').orderBy('id'),
  ]);
  res.json({
    nombre: req.nombre,
    clientes: c.map((f) => salida('clientes', f)),
    tarifas: t.map((f) => salida('tarifas', f)),
  });
});

// Carga inicial desde un archivo. Solo con el tarifario vacío, para no mezclar datos.
api.post('/importar', async (req, res) => {
  if (await db('tarifario_clientes').first('id'))
    return res
      .status(409)
      .json({ error: 'El tarifario ya tiene datos. La carga inicial solo funciona cuando está vacío.' });
  res.status(201).json(await cargar(req.body, req.nombre));
});

api.param('tabla', (req, res, sigue, t) =>
  t === 'clientes' || t === 'tarifas' ? sigue() : res.status(404).json({ error: 'No existe.' }),
);
api.param('id', (req, res, sigue, id) =>
  /^[\w-]{1,40}$/.test(id) ? sigue() : res.status(400).json({ error: 'Identificador no válido.' }),
);

const CONFLICTO =
  'Otra persona cambió o eliminó este registro mientras lo editabas. Cierra, revisa el valor nuevo y vuelve a editar.';
async function clienteExiste(tabla, d) {
  if (tabla === 'tarifas' && !(await db('tarifario_clientes').where({ id: d.cliente }).first('id')))
    throw new Invalido('Ese cliente ya no existe.');
}

api.post('/:tabla/:id', async (req, res) => {
  const { tabla, id } = req.params;
  const d = limpiar(tabla, req.body?.datos);
  await clienteExiste(tabla, d);
  if (await db(`tarifario_${tabla}`).where({ id }).first('id'))
    return res.status(409).json({ error: 'Ese registro ya existe.' });
  await db(`tarifario_${tabla}`).insert({
    id,
    ...d,
    version: 1,
    actualizado: Date.now(),
    actualizado_por: req.nombre,
  });
  res.status(201).json({});
});

// Solo guarda si nadie cambió el registro desde que se abrió.
api.put('/:tabla/:id', async (req, res) => {
  const { tabla, id } = req.params;
  const { datos, version } = req.body || {};
  if (!Number.isInteger(version)) throw new Invalido('Falta la versión.');
  const d = limpiar(tabla, datos);
  await clienteExiste(tabla, d);
  const n = await db(`tarifario_${tabla}`)
    .where({ id, version })
    .update({ ...d, version: version + 1, actualizado: Date.now(), actualizado_por: req.nombre });
  if (!n) return res.status(409).json({ error: CONFLICTO });
  res.json({});
});

api.delete('/:tabla/:id', async (req, res) => {
  await db(`tarifario_${req.params.tabla}`).where({ id: req.params.id }).del();
  res.json({});
});

api.use((req, res) => res.status(404).json({ error: 'No existe.' }));
app.use((err, req, res, _sigue) => {
  if (err instanceof Invalido) return res.status(400).json({ error: err.message });
  if (err.status >= 400 && err.status < 500)
    return res.status(err.status).json({ error: 'Solicitud no válida.' });
  console.error(new Date().toISOString(), req.method, req.path, err.message);
  res.status(500).json({ error: 'El servidor no pudo completar la acción. Inténtalo de nuevo.' });
});

module.exports = app;
