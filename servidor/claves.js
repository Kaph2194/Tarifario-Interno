'use strict';
const c = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(c.scrypt);
const OPC = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

async function cifrar(clave) {
  const sal = c.randomBytes(16);
  return `${sal.toString('hex')}:${(await scrypt(clave, sal, 32, OPC)).toString('hex')}`;
}
async function coincide(clave, guardada) {
  const [sal, h] = guardada.split(':').map((x) => Buffer.from(x, 'hex'));
  return c.timingSafeEqual(await scrypt(clave, sal, 32, OPC), h);
}
const huella = (token) => c.createHash('sha256').update(token).digest('hex');
module.exports = { cifrar, coincide, huella, nuevoToken: () => c.randomBytes(32).toString('hex') };
