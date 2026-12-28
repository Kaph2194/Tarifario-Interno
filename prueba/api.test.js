'use strict';
// Usa la base indicada en DB_NOMBRE, que debe ser de pruebas: borra las tablas del tarifario al empezar.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
if (!/prueba/.test(process.env.DB_NOMBRE || '')) throw new Error('Define DB_NOMBRE con una base cuyo nombre contenga "prueba".');

const { db } = require('../servidor/db');
const { instalar } = require('../servidor/instalar');
const { guardarUsuario } = require('../servidor/usuario');
const { cargar } = require('../servidor/cargar');
const app = require('../servidor/app');
let servidor, url;

before(async () => {
  for (const t of ['tarifas', 'clientes', 'sesiones', 'usuarios']) await db.schema.dropTableIfExists('tarifario_' + t);
  await instalar();
  await instalar();
  await guardarUsuario('ana@prueba.com', 'Ana', 'clave-de-ana-1');
  await guardarUsuario('Beto@prueba.com', 'Beto', 'clave-de-beto-1');
  servidor = app.listen(0);
  url = `http://127.0.0.1:${servidor.address().port}/`;
});
after(async () => { servidor.close(); servidor.closeAllConnections(); await db.destroy(); });

const cliente = () => {
  let cookie = '';
  return async (metodo, ruta, cuerpo, extra = { 'X-Tarifario': '1' }) => {
    const r = await fetch(url + 'api/' + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', cookie, ...extra }, body: cuerpo && JSON.stringify(cuerpo) });
    const c = r.headers.get('set-cookie');
    if (c) cookie = c.split(';')[0];
    return { estado: r.status, ...(await r.json()) };
  };
};
const tarifa = { cliente: 'c1', tipo: 'viaje', descripcion: 'Traslado ñandú', origen: 'Bogotá', destino: 'Chía', cobro: null, pago: 80000.5, creado: 1798483606329 };

test('sin sesión no se ve ni se cambia nada', async () => {
  const x = cliente();
  assert.equal((await x('GET', 'datos')).estado, 401);
  assert.equal((await x('POST', 'clientes/c9', { datos: { nombre: 'X' } })).estado, 401);
  assert.equal((await x('POST', 'entrar', { correo: 'ana@prueba.com', clave: 'mala' })).estado, 401);
  assert.equal((await x('POST', 'entrar', {}, {})).estado, 403);
  assert.equal((await fetch(url + '.env')).status, 404);
});

test('dos personas editan a la vez', async () => {
  const [ana, beto] = [cliente(), cliente()];
  assert.equal((await ana('POST', 'entrar', { correo: 'ANA@prueba.com', clave: 'clave-de-ana-1' })).nombre, 'Ana');
  assert.equal((await beto('POST', 'entrar', { correo: 'beto@prueba.com', clave: 'clave-de-beto-1' })).estado, 200);
  assert.equal((await ana('POST', 'clientes/c1', { datos: { nombre: 'Colombo Española' } })).estado, 201);
  assert.equal((await ana('POST', 'tarifas/t1', { datos: tarifa })).estado, 201);
  assert.equal((await ana('POST', 'tarifas/t2', { datos: { ...tarifa, cliente: 'nadie' } })).estado, 400);
  assert.equal((await ana('POST', 'tarifas/t2', { datos: { ...tarifa, pago: -1 } })).estado, 400);
  let t = (await beto('GET', 'datos')).tarifas[0];
  assert.deepEqual([t.descripcion, t.cobro, t.pago, t.creado, t.version, t.actualizado_por], ['Traslado ñandú', null, 80000.5, 1798483606329, 1, 'Ana']);
  assert.equal((await beto('PUT', 'tarifas/t1', { datos: { ...tarifa, cobro: 120000 }, version: 1 })).estado, 200);
  assert.equal((await ana('PUT', 'tarifas/t1', { datos: { ...tarifa, cobro: 1 }, version: 1 })).estado, 409);
  t = (await ana('GET', 'datos')).tarifas[0];
  assert.deepEqual([t.cobro, t.version, t.actualizado_por], [120000, 2, 'Beto']);
  assert.equal((await ana('DELETE', 'clientes/c1')).estado, 200);
  assert.equal((await ana('GET', 'datos')).tarifas.length, 0);
  await ana('POST', 'salir');
  assert.equal((await ana('GET', 'datos')).estado, 401);
  await guardarUsuario('beto@prueba.com', 'Beto', 'otra-clave-nueva');
  assert.equal((await beto('GET', 'datos')).estado, 401);
});

test('la carga se puede repetir y no deja datos a medias', async () => {
  const datos = { clientes: [{ id: 'g1', nombre: 'WIN' }], tarifas: [{ ...tarifa, id: 'g2', cliente: 'g1' }] };
  assert.deepEqual(await cargar(datos), { clientes: 1, tarifas: 1 });
  assert.deepEqual(await cargar(datos), { clientes: 0, tarifas: 0 });
  await assert.rejects(cargar({ clientes: [{ id: 'g5', nombre: 'Y' }], tarifas: [{ id: 'g6', cliente: 'g5' }] }));
  assert.equal((await db('tarifario_clientes').where({ id: 'g5' })).length, 0);
  const x = cliente();
  assert.equal((await x('POST', 'importar', datos)).estado, 401);
  await x('POST', 'entrar', { correo: 'ana@prueba.com', clave: 'clave-de-ana-1' });
  assert.equal((await x('POST', 'importar', datos)).estado, 409);
  await db('tarifario_clientes').del();
  assert.equal((await x('POST', 'importar', [])).estado, 400);
  assert.equal((await x('POST', 'importar', { clientes: [], tarifas: datos.tarifas })).estado, 400);
  assert.deepEqual(await x('POST', 'importar', datos), { estado: 201, clientes: 1, tarifas: 1 });
});

test('bloquea después de 10 intentos fallidos', async () => {
  const x = cliente();
  for (let i = 0; i < 10; i++) await x('POST', 'entrar', { correo: 'nadie@prueba.com', clave: 'x' });
  assert.equal((await x('POST', 'entrar', { correo: 'nadie@prueba.com', clave: 'x' })).estado, 429);
});
