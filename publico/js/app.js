{
  const $ = (i) => document.getElementById(i),
    esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const TIPOS = {
    viaje: [
      'Origen y destino',
      '<circle cx="5" cy="18" r="3"/><path d="M8 18h8a4 4 0 0 0 0-8H8a3 3 0 0 1 0-6h7M13 1l3 3-3 3"/>',
    ],
    hora: ['Por hora', '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/>'],
    parada: [
      'Parada',
      '<path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="10" r="2"/>',
    ],
    espera: ['Tiempo de espera', '<path d="M6 2h12M6 22h12M7 2c0 6 10 8 10 20M17 2c0 6-10 8-10 20"/>'],
    servicio: [
      'Zona o servicio',
      '<path d="M12 3v18M12 5h7l2 2.500-2 2.500h-7M12 11H5l-2 2.500L5 16h7M8 21h8"/>',
    ],
    ciudad: ['Ciudad', '<path d="M3 21h18M5 21V9h6v12M11 21V3h8v18M14 7h2M14 11h2M14 15h2"/>'],
  };
  const svg = (t) => `<svg viewBox="0 0 24 24" aria-hidden="true">${TIPOS[t][1]}</svg>`;
  const nf = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }),
    money = (n) => (n == null ? 'Pendiente' : (n < 0 ? '-' : '') + '$ ' + nf.format(Math.abs(n)));
  // "120.000", "120000", "1.250,50" y "12.5" son válidos; lo ambiguo o inválido da NaN
  const num = (s) => {
    s = String(s).replace(/[$\s]/g, '');
    if (!s) return NaN;
    if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return +s.replace(/[.,]/g, '');
    if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) return +s.replace(/\./g, '').replace(',', '.');
    if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(s)) return +s.replace(/,/g, '');
    return /^\d+([.,]\d{1,2})?$/.test(s) ? +s.replace(',', '.') : NaN;
  };
  const norm = (s) =>
    String(s ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const datos = window.datos;
  let abierta = false,
    turno = 0,
    ultimo = '',
    version = null,
    C = [],
    T = [],
    gotC = false,
    gotT = false,
    cur = '',
    tipo = '',
    editing = null,
    busy = false,
    dead = false;

  $('opts').innerHTML = Object.keys(TIPOS)
    .map(
      (k) =>
        `<label class="opt"><input type="radio" name="tipo" id="tipo-${k}" value="${k}">${svg(k)}${TIPOS[k][0]}</label>`,
    )
    .join('');
  const det = (t) =>
    t.tipo === 'viaje'
      ? `${t.origen} → ${t.destino}`
      : t.tipo === 'parada'
        ? t.lugar || ''
        : t.tipo === 'hora'
          ? t.minimo
            ? `Valor por hora, mínimo ${nf.format(t.minimo)} h`
            : 'Valor por hora'
          : t.tipo === 'espera'
            ? `Valor por cada ${nf.format(t.cada || 60)} min` +
              (t.gracia ? `, ${nf.format(t.gracia)} min de gracia` : '')
            : '';
  const cli = (id) => C.find((c) => c.id === id);
  const shown = () => {
    const q = norm($('q').value).trim();
    return T.filter(
      (t) =>
        (!cur || t.cliente === cur) &&
        (!tipo || (tipo === 'pend' ? t.cobro == null : t.tipo === tipo)) &&
        (!q ||
          norm(
            [t.descripcion, det(t), t.ciudad, t.obs, TIPOS[t.tipo][0], cli(t.cliente)?.nombre].join(' '),
          ).includes(q)),
    );
  };

  function draw() {
    if (!gotC || !gotT) return;
    if (cur && !cli(cur)) cur = '';
    const f = document.activeElement?.dataset?.k;
    $('app').hidden = false;
    $('newT').disabled = !C.length || dead;
    $('newC').disabled = dead;
    const cnt = (id) => T.filter((t) => !id || t.cliente === id).length;
    const all = [{ id: '', nombre: 'Todos los clientes' }, ...C];
    $('cl').innerHTML = all
      .map(
        (c) =>
          `<li><button data-cli="${esc(c.id)}" data-k="c${esc(c.id)}" aria-current="${c.id === cur}"><span>${esc(c.nombre)}</span><span>${cnt(c.id)}</span></button></li>`,
      )
      .join('');
    $('pick').innerHTML = all
      .map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)} (${cnt(c.id)})</option>`)
      .join('');
    $('pick').value = cur;
    const c = cli(cur),
      mine = T.filter((t) => !cur || t.cliente === cur);
    $('head').innerHTML = c
      ? `<div class="row sp"><div style="flex:1 1 260px"><h2>${esc(c.nombre)}</h2><p class="meta">${[c.documento, c.contacto, c.telefono, c.correo].filter(Boolean).map(esc).join(' · ')}</p>${c.obs ? `<p class="meta">${esc(c.obs).replace(/https:\/\/[^\s&<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">abrir enlace</a>`)}</p>` : ''}</div><div class="row"><button data-k="ec" data-a="editC">Editar cliente</button><button data-k="xc" data-a="delC">Eliminar</button></div></div>`
      : C.length
        ? '<h2>Todos los clientes</h2>'
        : '';
    const none = !mine.length,
      P = mine.filter((t) => t.cobro == null).length;
    $('empty').hidden = !none;
    $('list').hidden = none;
    if (none) {
      const n = !C.length;
      $('eh').textContent = n ? 'Crea tu primer cliente' : 'Aún no hay tarifas aquí';
      $('ep').textContent = n
        ? 'Después podrás agregarle tarifas con lo que cobras al cliente y lo que pagas al conductor.'
        : 'Agrega una por origen y destino, hora, parada, tiempo de espera, ciudad, zona o servicio.';
      $('eb').textContent = n ? 'Nuevo cliente' : 'Nueva tarifa';
      $('eb').disabled = dead;
      $('imp').hidden = !n;
    }
    $('chips').innerHTML = [
      ['', 'Todas'],
      ...Object.entries(TIPOS).map(([k, v]) => [k, v[0]]),
      ...(P || tipo === 'pend' ? [['pend', `Sin cobro (${P})`]] : []),
    ]
      .map(([k, v]) => `<button data-tipo="${k}" data-k="t${k}" aria-pressed="${k === tipo}">${v}</button>`)
      .join('');
    const L = shown();
    $('none').hidden = !!L.length;
    $('tb').innerHTML = L.map((t) => {
      const pe = t.cobro == null,
        g = pe ? null : t.cobro - t.pago,
        o = cli(t.cliente),
        d = [det(t), t.ciudad].filter(Boolean).join(' · '),
        b = (a, x) =>
          `<button data-a="${a}" data-id="${esc(t.id)}" data-k="${a}${esc(t.id)}" aria-label="${x}: ${esc(t.descripcion)}">${x}</button>`;
      return `<tr><td class="d"><div class="t"><div class="sig" title="${TIPOS[t.tipo][0]}">${svg(t.tipo)}</div><div><b>${esc(t.descripcion)}</b>${cur ? '' : `<span class="cl">${esc(o ? o.nombre : 'Cliente eliminado')}</span>`}<span>${TIPOS[t.tipo][0]}${d ? ': ' + esc(d) : ''}</span>${t.obs ? `<span>${esc(t.obs)}</span>` : ''}${t.por ? `<span class="por">Actualizó ${esc(t.por)}, ${new Date(t.actualizado).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })}</span>` : ''}</div></div></td><td class="n" data-l="Cobro">${pe ? `<button class="add" data-a="cobro" data-id="${esc(t.id)}" data-k="cobro${esc(t.id)}" aria-label="Agregar cobro: ${esc(t.descripcion)}">Agregar</button>` : money(t.cobro)}</td><td class="n" data-l="Pago">${money(t.pago)}</td><td class="n g${pe ? ' pe' : g < 0 ? ' neg' : ''}" data-l="Ganancia">${money(g)}${t.cobro ? `<small>${nf.format(Math.round((g / t.cobro) * 100))} %</small>` : ''}</td><td class="acts">${b('edit', 'Editar')}${b('dup', 'Duplicar')}${b('del', 'Eliminar')}</td></tr>`;
    }).join('');
    $('csvC').hidden = !cur;
    if (f && !document.activeElement?.dataset?.k)
      [...document.querySelectorAll('[data-k]')].find((e) => e.dataset.k === f)?.focus();
  }

  const say = (m, undo) => {
    const t = $('toast');
    clearTimeout(say.t);
    t.firstChild.textContent = m;
    t.lastChild.hidden = !undo;
    say.u = undo;
    t.hidden = false;
    say.t = setTimeout(() => (t.hidden = true), undo ? 9000 : 4000);
  };
  $('toast').lastChild.onclick = () => {
    $('toast').hidden = true;
    say.u?.();
  };
  const why = (e) => e?.mensaje || 'No se pudo guardar. Inténtalo de nuevo.';
  const err = (i, m) => {
    $(i).textContent = m || '';
    $(i).hidden = !m;
  };

  function tipoUI() {
    const k = $('fT').elements.tipo.value;
    document.querySelectorAll('[data-for]').forEach((e) => (e.hidden = e.dataset.for !== k));
    $('copt').hidden = k === 'ciudad';
  }
  function sumUI() {
    const a = num($('t-cobro').value),
      b = num($('t-pago').value),
      g = a - b,
      s = $('sum');
    s.className = 'w sum' + (g < 0 ? ' neg' : '');
    s.textContent = isNaN(g)
      ? 'La ganancia aparece al escribir los dos valores.'
      : g < 0
        ? `Pérdida de ${money(-g)}: pagas más de lo que cobras.`
        : `Ganancia: ${money(g)}`;
  }
  const vals = (f) => Object.fromEntries(new FormData(f));
  function openT(id, v) {
    editing = id;
    version = id ? v.version : null;
    const F = $('fT');
    F.reset();
    err('eT');
    $('hT').textContent = id ? 'Editar tarifa' : 'Nueva tarifa';
    $('t-cliente').innerHTML =
      '<option value="">Elige un cliente</option>' +
      C.map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('');
    $('ciudades').innerHTML = [...new Set(T.map((t) => t.ciudad).filter(Boolean))]
      .map((x) => `<option value="${esc(x)}">`)
      .join('');
    v = { tipo: 'viaje', cliente: cur || (C.length === 1 ? C[0].id : ''), ...v };
    for (const k in v)
      if (F.elements[k]) F.elements[k].value = typeof v[k] === 'number' ? nf.format(v[k]) : v[k];
    tipoUI();
    sumUI();
    $('dT').showModal();
  }
  function openC(id, v) {
    editing = id;
    version = id ? v.version : null;
    const F = $('fC');
    F.reset();
    err('eC');
    $('hC').textContent = id ? 'Editar cliente' : 'Nuevo cliente';
    for (const k in v || {}) if (F.elements[k]) F.elements[k].value = v[k];
    $('dC').showModal();
  }

  $('fT').addEventListener('input', () => {
    tipoUI();
    sumUI();
  });
  for (const i of ['t-cobro', 't-pago'])
    $(i).addEventListener('blur', (e) => {
      const n = num(e.target.value);
      if (!isNaN(n)) e.target.value = nf.format(n);
    });
  async function save(f, dlg, e, build) {
    if (busy) return;
    const r = build();
    if (r.bad) {
      err(e, r.bad[1]);
      $(r.bad[0]).focus();
      return;
    }
    busy = true;
    err(e);
    const b = f.querySelector('.main');
    b.disabled = true;
    try {
      await (editing ? datos.cambiar(r.col, r.id, r.data, version) : datos.crear(r.col, r.id, r.data));
      await recargar();
      dlg.close();
      r.done();
    } catch (x) {
      err(e, why(x));
    } finally {
      busy = false;
      b.disabled = false;
    }
  }
  $('fT').onsubmit = (ev) => {
    ev.preventDefault();
    save($('fT'), $('dT'), 'eT', () => {
      const v = vals($('fT'));
      for (const k in v) v[k] = v[k].trim();
      const k = v.tipo;
      if (!cli(v.cliente)) return { bad: ['t-cliente', 'Elige el cliente.'] };
      if (k === 'viaje' && !v.origen) return { bad: ['t-origen', 'Escribe el origen.'] };
      if (k === 'viaje' && !v.destino) return { bad: ['t-destino', 'Escribe el destino.'] };
      const d = { cliente: v.cliente, tipo: k, descripcion: v.descripcion, obs: v.obs, ciudad: v.ciudad };
      if (k === 'viaje') {
        d.origen = v.origen;
        d.destino = v.destino;
      }
      if (k === 'parada') d.lugar = v.lugar;
      for (const [q, x, m] of [
        ['hora', 'minimo', 'El mínimo de horas'],
        ['espera', 'cada', 'Cada cuántos minutos se cobra'],
        ['espera', 'gracia', 'Los minutos de gracia'],
      ])
        if (k === q) {
          if (!v[x] && x !== 'cada') continue;
          const n = num(v[x]);
          if (isNaN(n) || (x === 'cada' && !n))
            return { bad: ['t-' + x, m + ' debe ser un número' + (x === 'cada' ? ' mayor que cero.' : '.')] };
          d[x] = n;
        }
      if (k === 'ciudad' && !v.ciudad) return { bad: ['t-ciudad', 'Escribe la ciudad.'] };
      if (!v.descripcion) return { bad: ['t-descripcion', 'Escribe una descripción.'] };
      d.cobro = v.cobro ? num(v.cobro) : null;
      d.pago = num(v.pago);
      if (d.cobro !== null && isNaN(d.cobro))
        return { bad: ['t-cobro', 'Escribe el cobro al cliente, por ejemplo 120.000.'] };
      if (isNaN(d.pago)) return { bad: ['t-pago', 'Escribe el pago al conductor, por ejemplo 80.000.'] };
      d.creado = T.find((t) => t.id === editing)?.creado || Date.now();
      const was = editing;
      return {
        col: 'tarifas',
        id: editing || datos.nuevoId(),
        data: d,
        done() {
          if (cur && cur !== d.cliente) cur = d.cliente;
          if (tipo && tipo !== 'pend' && tipo !== k) tipo = '';
          if (!was) $('q').value = '';
          draw();
          say('Tarifa guardada');
        },
      };
    });
  };
  $('fC').onsubmit = (ev) => {
    ev.preventDefault();
    save($('fC'), $('dC'), 'eC', () => {
      const v = vals($('fC'));
      for (const k in v) v[k] = v[k].trim();
      if (!v.nombre) return { bad: ['c-nombre', 'Escribe el nombre del cliente.'] };
      if (C.some((c) => c.id !== editing && norm(c.nombre) === norm(v.nombre)))
        return { bad: ['c-nombre', 'Ya existe un cliente con ese nombre.'] };
      v.creado = cli(editing)?.creado || Date.now();
      const id = editing || datos.nuevoId();
      return {
        col: 'clientes',
        id,
        data: v,
        done() {
          cur = id;
          draw();
          say('Cliente guardado');
        },
      };
    });
  };

  async function delT(id) {
    const t = T.find((x) => x.id === id);
    if (!t || busy) return;
    try {
      await datos.borrar('tarifas', id);
      await recargar();
      say('Tarifa eliminada', () =>
        datos
          .crear('tarifas', id, t)
          .then(() => recargar())
          .catch((e) => say(why(e))),
      );
    } catch (e) {
      say(why(e));
    }
  }
  function askC() {
    const c = cli(cur);
    if (!c) return;
    const n = T.filter((t) => t.cliente === cur).length;
    editing = cur;
    err('eX');
    $('hX').textContent = '¿Eliminar a ' + c.nombre + '?';
    $('pX').textContent = n
      ? `También se eliminará${n > 1 ? 'n sus ' + n + ' tarifas' : ' su tarifa'}. No se puede deshacer.`
      : 'No se puede deshacer.';
    $('dX').showModal();
  }
  $('okX').onclick = async () => {
    if (busy) return;
    busy = true;
    $('okX').disabled = true;
    const id = editing;
    try {
      await datos.borrar('clientes', id);
      await recargar();
      $('dX').close();
      cur = '';
      draw();
      say('Cliente eliminado');
    } catch (e) {
      err('eX', 'No se pudo eliminar. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      busy = false;
      $('okX').disabled = false;
    }
  };

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const s = b.dataset,
      t = T.find((x) => x.id === s.id);
    if ('close' in s) b.closest('dialog').close();
    else if ('cli' in s) {
      cur = s.cli;
      draw();
    } else if ('tipo' in s) {
      tipo = s.tipo;
      draw();
    } else if (dead) return;
    else if (s.a === 'editC') openC(cur, cli(cur));
    else if (s.a === 'delC') askC();
    else if (s.a === 'edit' && t) openT(t.id, t);
    else if (s.a === 'cobro' && t) {
      openT(t.id, t);
      $('t-cobro').focus();
    } else if (s.a === 'dup' && t) openT(null, t);
    else if (s.a === 'del') delT(s.id);
  });
  $('pick').onchange = (e) => {
    cur = e.target.value;
    draw();
  };
  $('q').oninput = draw;
  $('newT').onclick = () => openT(null);
  $('newC').onclick = () => openC(null);
  $('imp').onclick = () => $('arch').click();
  $('arch').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f || busy) return;
    busy = true;
    $('imp').disabled = true;
    try {
      let contenido;
      try {
        contenido = JSON.parse(await f.text());
      } catch {
        throw { mensaje: 'Ese archivo no es válido. Elige datos.json.' };
      }
      const r = await datos.importar(contenido);
      await recargar();
      say(`Cargados ${r.clientes} clientes y ${r.tarifas} tarifas`);
    } catch (x) {
      say(why(x));
    } finally {
      busy = false;
      $('imp').disabled = false;
    }
  };
  $('eb').onclick = () => (C.length ? openT(null) : openC(null));

  function csv(full) {
    const cell = (x) => {
      x = typeof x === 'number' ? String(x).replace('.', ',') : String(x ?? '');
      if (/^[=+\-@\t\r]/.test(x) && !/^-?\d+(,\d+)?$/.test(x)) x = "'" + x;
      return '"' + x.replace(/"/g, '""') + '"';
    };
    const rows = [
      [
        'Cliente',
        'Tipo',
        'Descripción',
        'Detalle',
        'Ciudad',
        'Observaciones',
        full ? 'Cobro al cliente' : 'Valor',
        ...(full ? ['Pago al conductor', 'Ganancia'] : []),
      ],
      ...shown().map((t) => [
        cli(t.cliente)?.nombre,
        TIPOS[t.tipo][0],
        t.descripcion,
        det(t),
        t.ciudad,
        t.obs,
        t.cobro,
        ...(full ? [t.pago, t.cobro == null ? '' : t.cobro - t.pago] : []),
      ]),
    ];
    const u = URL.createObjectURL(
        new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n')], {
          type: 'text/csv;charset=utf-8',
        }),
      ),
      a = document.createElement('a');
    a.href = u;
    a.download = `tarifas-${norm(cli(cur)?.nombre || 'todos').replace(/[^a-z0-9]+/g, '-')}${full ? '-completo' : ''}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  }
  $('csvC').onclick = () => csv(false);
  $('csvI').onclick = () => csv(true);

  const note = (m) => {
    $('note').textContent = m || '';
    $('note').hidden = !m;
  };
  const S = (v) => (typeof v === 'string' ? v : ''),
    N = (v) => (Number.isFinite(v) ? v : 0);
  const leerC = (v) => {
    const o = {
      id: v.id,
      creado: N(+v.creado),
      version: v.version,
      actualizado: v.actualizado,
      por: S(v.actualizado_por),
    };
    for (const k of ['nombre', 'documento', 'contacto', 'telefono', 'correo', 'obs']) o[k] = S(v[k]);
    return o;
  };
  const leerT = (v) => {
    const o = {
      id: v.id,
      tipo: v.tipo,
      creado: N(+v.creado),
      version: v.version,
      actualizado: v.actualizado,
      por: S(v.actualizado_por),
      pago: N(+v.pago),
      cobro: v.cobro == null ? null : N(+v.cobro),
    };
    for (const k of ['cliente', 'descripcion', 'obs', 'ciudad', 'origen', 'destino', 'lugar']) o[k] = S(v[k]);
    for (const k of ['minimo', 'cada', 'gracia']) if (+v[k]) o[k] = +v[k];
    return o;
  };

  function cerrar(m) {
    abierta = false;
    turno++;
    ultimo = '';
    C = [];
    T = [];
    gotC = gotT = false;
    cur = tipo = '';
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    $('app').hidden = $('newT').hidden = $('salir').hidden = $('toast').hidden = true;
    $('quien').textContent = '';
    $('login').hidden = false;
    note(m || '');
  }
  async function recargar() {
    const mio = ++turno;
    let d;
    try {
      d = await datos.leer();
    } catch (e) {
      if (mio !== turno) return;
      if (e.estado === 401) return cerrar(abierta ? 'Tu sesión terminó. Vuelve a entrar.' : '');
      return note(
        abierta ? 'Sin conexión con el servidor: lo que ves puede estar desactualizado.' : e.mensaje,
      );
    }
    if (mio !== turno) return;
    abierta = true;
    note('');
    $('login').hidden = true;
    $('quien').textContent = d.nombre;
    $('newT').hidden = $('salir').hidden = false;
    const firma = JSON.stringify([d.clientes, d.tarifas]);
    if (firma === ultimo) return;
    ultimo = firma;
    C = d.clientes.map(leerC).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    T = d.tarifas
      .filter((t) => TIPOS[t.tipo])
      .map(leerT)
      .sort((a, b) => b.creado - a.creado);
    gotC = gotT = true;
    draw();
  }
  $('fL').onsubmit = async (ev) => {
    ev.preventDefault();
    const b = $('fL').querySelector('button');
    err('eL');
    b.disabled = true;
    try {
      await datos.entrar($('l-correo').value, $('l-clave').value);
      $('fL').reset();
      await recargar();
    } catch (e) {
      err('eL', e.mensaje);
    } finally {
      b.disabled = false;
    }
  };
  $('salir').onclick = async () => {
    try {
      await datos.salir();
      cerrar();
    } catch (e) {
      say(e.mensaje);
    }
  };
  // Trae los cambios de las otras personas cada 15 segundos y al volver a la ventana.
  setInterval(() => {
    if (abierta && !document.hidden && !busy) recargar();
  }, 15000);
  document.addEventListener('visibilitychange', () => {
    if (abierta && !document.hidden && !busy) recargar();
  });
  recargar();
}
