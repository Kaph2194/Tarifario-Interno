'use strict';
// Crea las tablas que falten. No borra ni cambia tablas existentes.
const { db } = require('./db');
const { TEXTOS } = require('./campos');

async function crear(nombre, columnas) {
  if (await db.schema.hasTable(nombre)) return console.log(`Ya existe: ${nombre}`);
  await db.schema.createTable(nombre, columnas);
  console.log(`Creada: ${nombre}`);
}
const textos = (t, tabla) => {
  for (const [k, max] of Object.entries(TEXTOS[tabla]))
    if (k !== 'cliente') t.string(k, max).notNullable().defaultTo('');
};
const control = (t) => {
  t.bigInteger('creado').notNullable();
  t.integer('version').notNullable().defaultTo(1);
  t.bigInteger('actualizado').notNullable();
  t.string('actualizado_por', 200);
};

async function instalar() {
  await crear('tarifario_usuarios', (t) => {
    t.string('correo', 200).primary();
    t.string('nombre', 200).notNullable();
    t.string('clave', 200).notNullable();
  });
  await crear('tarifario_sesiones', (t) => {
    t.string('huella', 64).primary();
    t.string('correo', 200)
      .notNullable()
      .references('correo')
      .inTable('tarifario_usuarios')
      .onDelete('CASCADE');
    t.bigInteger('vence').notNullable();
  });
  await crear('tarifario_clientes', (t) => {
    t.string('id', 40).primary();
    textos(t, 'clientes');
    control(t);
  });
  await crear('tarifario_tarifas', (t) => {
    t.string('id', 40).primary();
    t.string('cliente', 40)
      .notNullable()
      .index()
      .references('id')
      .inTable('tarifario_clientes')
      .onDelete('CASCADE');
    textos(t, 'tarifas');
    for (const k of ['minimo', 'cada', 'gracia', 'cobro']) t.decimal(k, 14, 2);
    t.decimal('pago', 14, 2).notNullable();
    control(t);
  });
}
module.exports = { instalar };
if (require.main === module)
  instalar()
    .then(() => console.log('Listo. Ahora crea a cada persona con: npm run usuario'))
    .catch((e) => {
      console.error('No se pudo instalar:', e.message);
      process.exitCode = 1;
    })
    .finally(() => db.destroy());
