// Conexión con el servidor: sesión, lectura y guardado.
window.datos = (() => {
  async function pedir(metodo, ruta, cuerpo) {
    let r;
    try {
      r = await fetch('api/' + ruta, {
        method: metodo,
        headers: { 'Content-Type': 'application/json', 'X-Tarifario': '1' },
        body: cuerpo && JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw { mensaje: 'No hay conexión con el servidor. Inténtalo de nuevo.' };
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw { estado: r.status, mensaje: j.error || 'No se pudo completar. Inténtalo de nuevo.' };
    return j;
  }
  return {
    entrar: (correo, clave) => pedir('POST', 'entrar', { correo, clave }),
    salir: () => pedir('POST', 'salir'),
    leer: () => pedir('GET', 'datos'),
    importar: (contenido) => pedir('POST', 'importar', contenido),
    nuevoId: () =>
      Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''),
    crear: (tabla, id, datos) => pedir('POST', `${tabla}/${id}`, { datos }),
    cambiar: (tabla, id, datos, version) => pedir('PUT', `${tabla}/${id}`, { datos, version }),
    borrar: (tabla, id) => pedir('DELETE', `${tabla}/${id}`),
  };
})();
