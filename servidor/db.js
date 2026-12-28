'use strict';
const path = require('node:path');
const fs = require('node:fs');
const knex = require('knex');

const archivo = path.join(__dirname, '..', '.env');
if (fs.existsSync(archivo)) process.loadEnvFile(archivo);

const e = process.env;
const PUERTOS = { mssql: 1433, mysql: 3306, pg: 5432 };
const motor = e.DB_MOTOR;

function conectar() {
  if (!PUERTOS[motor]) throw new Error('DB_MOTOR debe ser mssql, mysql o pg. Revisa el archivo .env.');
  for (const k of ['DB_HOST', 'DB_NOMBRE', 'DB_USUARIO'])
    if (!e[k]) throw new Error(`Falta ${k} en el archivo .env.`);
  const base = { user: e.DB_USUARIO, password: e.DB_CLAVE, database: e.DB_NOMBRE };
  const port = Number(e.DB_PUERTO) || PUERTOS[motor];
  if (motor === 'mssql') {
    const options = { encrypt: true, trustServerCertificate: e.DB_CONFIAR_CERTIFICADO !== 'no' };
    if (e.DB_INSTANCIA) options.instanceName = e.DB_INSTANCIA;
    return knex({
      client: 'mssql',
      connection: { ...base, server: e.DB_HOST, ...(e.DB_INSTANCIA ? {} : { port }), options },
    });
  }
  const connection = { ...base, host: e.DB_HOST, port };
  if (motor === 'mysql') connection.charset = 'utf8mb4';
  return knex({ client: motor === 'mysql' ? 'mysql2' : 'pg', connection });
}

module.exports = { db: conectar(), motor };
