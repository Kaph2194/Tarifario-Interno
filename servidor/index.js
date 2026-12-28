'use strict';
const { db } = require('./db');
const app = require('./app');
const puerto = Number(process.env.PUERTO) || 3000;

db('tarifario_usuarios')
  .count({ n: '*' })
  .then(([{ n }]) => {
    if (!Number(n)) console.warn('Aún no hay personas con acceso. Créalas con: npm run usuario');
    app.listen(puerto, (e) => {
      if (e) {
        console.error('No se pudo abrir el puerto:', e.message);
        process.exit(1);
      }
      console.log(`Tarifario abierto en http://localhost:${puerto}`);
    });
  })
  .catch((e) => {
    console.error('No se pudo leer la base. Revisa .env y ejecuta "npm run instalar".', e.message);
    process.exit(1);
  });
