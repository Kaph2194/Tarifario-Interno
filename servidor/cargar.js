'use strict';
// Carga clientes y tarifas desde un JSON: npm run cargar -- datos/datos.json
// Se puede repetir: lo que ya existe no se cambia. Si algo falla, no se carga nada.
const fs = require('node:fs');
const { db } = require('./db');
const { limpiar } = require('./campos');

async function cargar(datos) {
  const total = {};
  await db.transaction(async (tx) => {
    for (const tabla of ['clientes', 'tarifas']) {
      const t = `tarifario_${tabla}`;
      const hay = new Set((await tx(t).select('id')).map((x) => x.id));
      total[tabla] = 0;
      for (const d of datos[tabla]) {
        if (hay.has(d.id)) continue;
        await tx(t).insert({
          id: d.id,
          ...limpiar(tabla, d),
          version: 1,
          actualizado: Date.now(),
          actualizado_por: null,
        });
        total[tabla]++;
      }
    }
  });
  return total;
}
module.exports = { cargar };
if (require.main === module)
  (async () => {
    if (!process.argv[2]) throw new Error('Indica el archivo: npm run cargar -- datos/datos.json');
    const n = await cargar(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
    console.log(`Cargados: ${n.clientes} clientes y ${n.tarifas} tarifas.`);
  })()
    .catch((e) => {
      console.error('No se cargó nada:', e.message);
      process.exitCode = 1;
    })
    .finally(() => db.destroy());
