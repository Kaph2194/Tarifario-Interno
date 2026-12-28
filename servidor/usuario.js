'use strict';
// Crea una persona o cambia su contraseña. Para quitarla: npm run usuario -- --borrar correo@empresa.com
const readline = require('node:readline');
const { Writable } = require('node:stream');
const { db } = require('./db');
const { cifrar } = require('./claves');

async function guardarUsuario(correo, nombre, clave) {
  correo = correo.trim().toLowerCase();
  nombre = nombre.trim();
  if (!/^\S+@\S+\.\S+$/.test(correo)) throw new Error('El correo no es válido.');
  if (!nombre) throw new Error('Escribe el nombre.');
  if (clave.length < 10) throw new Error('La contraseña debe tener al menos 10 caracteres.');
  const datos = { nombre, clave: await cifrar(clave) };
  await db.transaction(async (tx) => {
    const n = await tx('tarifario_usuarios').where({ correo }).update(datos);
    if (n) await tx('tarifario_sesiones').where({ correo }).del();
    else await tx('tarifario_usuarios').insert({ correo, ...datos });
  });
}

async function principal() {
  const i = process.argv.indexOf('--borrar');
  if (i > 0) {
    const n = await db('tarifario_usuarios')
      .where({ correo: String(process.argv[i + 1]).toLowerCase() })
      .del();
    return console.log(n ? 'Acceso eliminado.' : 'No existe ese correo.');
  }
  let oculto = false;
  const salida = new Writable({
    write(x, _, ok) {
      if (!oculto) process.stdout.write(x);
      ok();
    },
  });
  const rl = readline.createInterface({ input: process.stdin, output: salida, terminal: true });
  const pedir = (t, esconder) =>
    new Promise((ok) => {
      rl.question(t, (r) => {
        oculto = false;
        if (esconder) process.stdout.write('\n');
        ok(r);
      });
      oculto = !!esconder;
    });
  try {
    const correo = await pedir('Correo: ');
    const nombre = await pedir('Nombre: ');
    const clave = await pedir('Contraseña (mínimo 10 caracteres, no se ve al escribir): ', true);
    if (clave !== (await pedir('Repite la contraseña: ', true)))
      throw new Error('Las contraseñas no coinciden.');
    await guardarUsuario(correo, nombre, clave);
    console.log('Guardado.');
  } finally {
    rl.close();
  }
}
module.exports = { guardarUsuario };
if (require.main === module)
  principal()
    .catch((e) => {
      console.error('No se guardó:', e.message);
      process.exitCode = 1;
    })
    .finally(() => db.destroy());
