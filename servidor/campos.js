'use strict';
// Campos de cada tabla y validación. Los textos llevan su largo máximo.
const TEXTOS = {
  clientes: { nombre: 200, documento: 60, contacto: 200, telefono: 60, correo: 200, obs: 2000 },
  tarifas: {
    cliente: 40,
    tipo: 20,
    descripcion: 300,
    obs: 2000,
    ciudad: 200,
    origen: 200,
    destino: 200,
    lugar: 200,
  },
};
const NUMEROS = { clientes: ['creado'], tarifas: ['minimo', 'cada', 'gracia', 'cobro', 'pago', 'creado'] };
const TIPOS = ['viaje', 'hora', 'parada', 'espera', 'servicio', 'ciudad'];

class Invalido extends Error {}

function limpiar(tabla, d) {
  if (!d || typeof d !== 'object') throw new Invalido('Faltan los datos.');
  const r = {};
  for (const [k, max] of Object.entries(TEXTOS[tabla])) {
    const v = d[k] ?? '';
    if (typeof v !== 'string') throw new Invalido(`El campo ${k} no es válido.`);
    r[k] = v.trim();
    if (r[k].length > max) throw new Invalido(`El campo ${k} admite máximo ${max} caracteres.`);
  }
  for (const k of NUMEROS[tabla]) {
    const v = d[k] ?? null;
    if (
      v !== null &&
      !(typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < (k === 'creado' ? 1e15 : 1e12))
    )
      throw new Invalido(`El campo ${k} no es válido.`);
    r[k] = v;
  }
  r.creado ??= Date.now();
  if (tabla === 'clientes' && !r.nombre) throw new Invalido('Escribe el nombre del cliente.');
  if (tabla === 'tarifas') {
    if (!TIPOS.includes(r.tipo)) throw new Invalido('Elige el tipo de tarifa.');
    if (!r.descripcion) throw new Invalido('Escribe una descripción.');
    if (r.pago === null) throw new Invalido('Escribe el pago al conductor.');
  }
  return r;
}

// Los motores devuelven algunos números como texto.
function salida(tabla, f) {
  const r = {
    id: f.id,
    version: Number(f.version),
    actualizado: Number(f.actualizado),
    actualizado_por: f.actualizado_por,
  };
  for (const k of Object.keys(TEXTOS[tabla])) r[k] = f[k] ?? '';
  for (const k of NUMEROS[tabla]) r[k] = f[k] == null ? null : Number(f[k]);
  return r;
}

module.exports = { TEXTOS, limpiar, salida, Invalido };
