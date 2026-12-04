import { formatFecha, formatMxn, hoyChihuahua, anioSugerido, aniosPermitidos } from './money.mjs';
import { navRoutes, ROUTE_CUENTA } from './router.mjs';
import { renderLogoMark, renderRestauranteNombre } from './logos.mjs';

export function captureDecideDrafts(root, previous = {}) {
  const next = { ...previous };
  if (!root || typeof root.querySelectorAll !== 'function') return next;
  for (const form of root.querySelectorAll('form.decide-form')) {
    const id = form.dataset?.id;
    if (!id) continue;
    const fields = form.elements || {};
    next[id] = {
      fecha: fields.fecha?.value ?? '',
      override: fields.override?.value ?? '',
      motivo: fields.motivo?.value ?? '',
    };
  }
  return next;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function alert(message) {
  if (!message) return '';
  return `<p class="portal-alert" role="alert">${escapeHtml(message)}</p>`;
}

function note(message) {
  if (!message) return '';
  return `<p class="portal-note" role="status">${escapeHtml(message)}</p>`;
}

const ESTADO = {
  pendiente: 'Pendiente',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
  activa: 'Al día',
  vencida: 'Vencida',
  en_revision: 'En revisión',
};

const NAV_ICON = {
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" fill="currentColor"/></svg>',
  store: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16v2l-1 10H5L4 10V8Zm2-4h12l1 4H5l1-4Z" fill="currentColor"/></svg>',
  payments: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Zm0 4v2h16v-2H4Zm4 6h8v2H8v-2Z" fill="currentColor"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2v2H5a2 2 0 0 0-2 2v1h18V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7Zm16 7H3v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9Z" fill="currentColor"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM11 11h2v8h-2v-8Z" fill="currentColor"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v7c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V5l-8-3Zm0 3.2 6 2.25V12c0 3.7-2.5 6.4-6 7.8-3.5-1.4-6-4.1-6-7.8V7.45l6-2.25Z" fill="currentColor"/></svg>',
};

function roleLabels(roles) {
  return (roles || []).map((r) => ({
    socio: 'Socio',
    tesorero: 'Tesorero',
    presidente: 'Presidencia',
    admin_lectura: 'Consulta',
  }[r] || r)).join(' · ');
}

function membresiaDe(state, socioId, anio) {
  return (state.membresias || []).find((m) => m.socioId === socioId && m.anio === anio);
}

function membresiaYears(state, socioId) {
  const hoy = state.hoy || hoyChihuahua();
  const year = Number(hoy.slice(0, 4));
  const years = [year, year + 1];
  return years.map((anio) => {
    const row = membresiaDe(state, socioId, anio);
    const label = row ? ESTADO[row.estado] || row.estado : 'Sin registro';
    const tone = row?.estado === 'activa' ? 'ok' : row?.estado === 'vencida' ? 'late' : row?.estado === 'en_revision' || row?.estado === 'pendiente' ? 'pending' : '';
    return { anio, label, tone, raw: row?.estado };
  });
}

function primarySocio(state) {
  const list = state.socios || [];
  if (!list.length) return null;
  const id = state.socioId || list[0].id;
  return list.find((s) => s.id === id) || list[0];
}

function renderYearsList(years) {
  return `<ul class="portal-years">${years.map((y) => `<li class="portal-year portal-year--${escapeHtml(y.tone || 'neutral')}"><span>${y.anio}</span> <strong>${escapeHtml(y.label)}</strong></li>`).join('')}</ul>`;
}

function renderHistorial(state) {
  return (state.renovaciones || []).length
    ? `<ul class="portal-history">${state.renovaciones.map((r) => `<li>
        <strong>${escapeHtml(ESTADO[r.estado] || r.estado)}</strong>
        · ${escapeHtml(formatFecha(r.fecha))} · membresía ${r.anio}
        · reportó ${escapeHtml(formatMxn(r.reportado))}
        ${r.esperado != null ? `· cuota ${escapeHtml(formatMxn(r.esperado))}` : ''}
        ${r.motivoRechazo ? `<span class="portal-why">Motivo: ${escapeHtml(r.motivoRechazo)}</span>` : ''}
      </li>`).join('')}</ul>`
    : '<p class="portal-muted">Todavía no hay pagos reportados.</p>';
}

export function renderLogin(state) {
  return `<section class="portal-card portal-auth">
    <p class="eyebrow">Sección Restauranteros</p>
    <h1>Portal de socios</h1>
    <p>El acceso es por invitación. Escriba el correo con el que lo invitó la Sección y le enviaremos un código de 6 dígitos.</p>
    <form id="login-form" class="portal-form" novalidate>
      <label for="email">Correo</label>
      <input id="email" name="email" type="email" autocomplete="username" inputmode="email" required value="${escapeHtml(state.email || '')}">
      ${alert(state.error)}
      <div class="portal-actions">
        <button class="btn btn-primary" type="submit" ${state.busy ? 'disabled' : ''}>Enviar código</button>
        <button type="button" class="btn btn-ghost" id="have-code" ${state.busy ? 'disabled' : ''}>Ya tengo un código</button>
      </div>
    </form>
  </section>`;
}

export function renderCode(state) {
  const wait = state.secondsLeft > 0;
  const inviteOnly = state.codePrompt === 'invite';
  const title = inviteOnly ? 'Ingrese su código' : 'Revise su correo';
  const intro = inviteOnly
    ? `Escriba el código de 6 dígitos del correo de invitación de la Sección para <strong>${escapeHtml(state.email)}</strong>.`
    : `Si ese correo está invitado, le enviamos un código de 6 dígitos a <strong>${escapeHtml(state.email)}</strong>. Revise también el correo no deseado.`;
  return `<section class="portal-card portal-auth">
    <p class="eyebrow">Código de acceso</p>
    <h1>${title}</h1>
    <p>${intro}</p>
    <form id="code-form" class="portal-form" novalidate>
      <label for="code">Código</label>
      <input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" minlength="6" maxlength="6" pattern="[0-9]{6}" required>
      ${alert(state.error)}
      <button class="btn btn-primary" type="submit" ${state.busy ? 'disabled' : ''}>Entrar</button>
    </form>
    <p class="portal-resend">
      <button type="button" class="btn btn-ghost" id="resend" ${wait || state.busy ? 'disabled' : ''}>Reenviar código</button>
      <span id="resend-left">${wait ? `Disponible en ${state.secondsLeft} s` : ''}</span>
    </p>
    <button type="button" class="portal-textbtn" id="change-email">Usar otro correo</button>
  </section>`;
}

export function renderInicio(state) {
  const socio = primarySocio(state);
  const rolesText = roleLabels(state.roles);
  if (!socio) {
    return `<section class="portal-panel">
      <header class="portal-panel-head"><h1>Bienvenido</h1></header>
      <p>Su cuenta todavía no está ligada a un restaurante. La Sección hace ese vínculo al invitarlo.</p>
      ${state.staff ? `<p><a class="btn btn-primary" href="#staff">Ir a Presidencia/Tesorería</a></p>` : ''}
    </section>`;
  }
  const years = membresiaYears(state, socio.id);
  const current = years[0];
  const summary = current.raw === 'activa'
    ? `Su membresía ${current.anio} está al día.`
    : current.raw
      ? `Membresía ${current.anio}: ${current.label}.`
      : `Aún no hay registro de membresía para ${current.anio}.`;
  return `<section class="portal-panel portal-home">
    <header class="portal-hero">
      <div class="portal-hero-brand">
        ${renderLogoMark(socio.nombre, 'hero')}
        <div>
          <p class="eyebrow">Su restaurante</p>
          <h1>${renderRestauranteNombre(socio.nombre, escapeHtml)}</h1>
          ${socio.esSocioBase ? '<p class="portal-chip">Socio base</p>' : ''}
        </div>
      </div>
      <p class="portal-greeting">Hola${rolesText ? ` · ${escapeHtml(rolesText)}` : ''}</p>
    </header>
    <div class="portal-summary-card">
      <h2>Resumen de cuotas</h2>
      <p class="portal-summary-lead">${escapeHtml(summary)}</p>
      ${renderYearsList(years)}
      <p class="portal-muted">Para reportar un pago o ver el detalle, abra <a class="portal-inline-link" href="#cuotas">Cuotas y pagos</a>.</p>
    </div>
  </section>`;
}

export function renderFicha(state) {
  if (!state.socios?.length) {
    return `<section class="portal-panel">
      <header class="portal-panel-head"><h1>Mi restaurante</h1></header>
      <p>Su cuenta todavía no está ligada a un restaurante. La Sección hace ese vínculo al invitarlo. Si ya debería verlo, escríbanos.</p>
    </section>`;
  }
  const fichas = state.socios.map((socio) => {
    const years = membresiaYears(state, socio.id);
    const base = socio.esSocioBase ? '<p class="portal-chip">Socio base: la cuota del año es completa.</p>' : '';
    return `<article class="portal-ficha portal-ficha-card">
      <div class="portal-ficha-head">
        ${renderLogoMark(socio.nombre, 'lg')}
        <div>
          <h2>${renderRestauranteNombre(socio.nombre, escapeHtml)}</h2>
          ${base}
        </div>
      </div>
      <h3 class="portal-sub">Estado por año</h3>
      ${renderYearsList(years)}
    </article>`;
  }).join('');
  return `<section class="portal-panel">
    <header class="portal-panel-head"><h1>Mi restaurante</h1><p class="portal-muted">Ficha de socio en la Sección Restauranteros.</p></header>
    ${fichas}
  </section>`;
}

export function renderCuotas(state) {
  const hoy = state.hoy || hoyChihuahua();
  if (!state.socios?.length) {
    return `<section class="portal-panel">
      <header class="portal-panel-head"><h1>Cuotas y pagos</h1></header>
      <p>Cuando la Sección vincule su cuenta a un restaurante, podrá consultar cuotas y subir comprobantes aquí.</p>
    </section>`;
  }
  const selectedSocio = state.socioId || state.socios[0]?.id;
  const socioOptions = state.socios.map((s) => `<option value="${escapeHtml(s.id)}" ${s.id === selectedSocio ? 'selected' : ''}>${escapeHtml(s.nombre)}</option>`).join('');
  const fecha = state.fecha || hoy;
  const anio = state.anio || anioSugerido(fecha);
  const anioOptions = aniosPermitidos(fecha).map((n) => `<option value="${n}" ${Number(anio) === n ? 'selected' : ''}>${n}</option>`).join('');
  const metodo = state.metodo || 'transferencia';
  const statusBlocks = state.socios.map((socio) => {
    const years = membresiaYears(state, socio.id);
    return `<article class="portal-mini-card">
      <h3>${renderRestauranteNombre(socio.nombre, escapeHtml)}</h3>
      ${renderYearsList(years)}
    </article>`;
  }).join('');

  return `<section class="portal-panel">
    <header class="portal-panel-head"><h1>Cuotas y pagos</h1><p class="portal-muted">Estado por año y aviso de pagos con comprobante.</p></header>
    <div class="portal-stack">
      <h2 class="portal-sub">Su membresía</h2>
      ${statusBlocks}
    </div>
    <section class="portal-card portal-card--inset">
      <h2>Reportar pago</h2>
      <p>Indique la fecha real del pago y el monto de su comprobante. La cuota la confirma el servidor; si no coincide, la Sección anota el motivo al aprobar.</p>
      <form id="pago-form" class="portal-form" novalidate>
        <label for="socio">Restaurante</label>
        <select id="socio" name="socio">${socioOptions}</select>
        <label for="fecha">Fecha del pago</label>
        <input id="fecha" name="fecha" type="date" required min="2026-01-01" max="${escapeHtml(hoy)}" value="${escapeHtml(fecha)}">
        <label for="anio">Año de la membresía</label>
        <select id="anio" name="anio">${anioOptions}</select>
        <label for="monto">Monto que aparece en su comprobante</label>
        <input id="monto" name="monto" inputmode="decimal" autocomplete="off" required placeholder="1200.00" value="${escapeHtml(state.monto || '')}">
        <label for="metodo">Forma de pago</label>
        <select id="metodo" name="metodo">
          <option value="transferencia" ${metodo === 'transferencia' ? 'selected' : ''}>Transferencia</option>
          <option value="efectivo" ${metodo === 'efectivo' ? 'selected' : ''}>Efectivo</option>
          <option value="otro" ${metodo === 'otro' ? 'selected' : ''}>Otra</option>
        </select>
        <label for="comprobante">Comprobante (JPG, PNG o PDF, hasta 10 MB)</label>
        <input id="comprobante" name="comprobante" type="file" accept="image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf" required>
        <p id="esperado" class="portal-esperado">${escapeHtml(state.esperadoTexto || 'Elija la fecha para consultar la cuota.')}</p>
        ${alert(state.pagoError)}
        ${note(state.pagoNote)}
        <button class="btn btn-primary" type="submit" ${state.busy ? 'disabled' : ''}>Enviar aviso de pago</button>
      </form>
    </section>
    <section class="portal-card portal-card--inset">
      <h2>Historial</h2>
      ${renderHistorial(state)}
    </section>
  </section>`;
}

/** @deprecated sections split; kept for tests that import renderSocio */
export function renderSocio(state) {
  return `${renderFicha(state)}${renderCuotas(state)}`;
}

export function renderCalendario() {
  return `<section class="portal-panel">
    <header class="portal-panel-head"><h1>Calendario</h1></header>
    <p class="portal-muted">La Sección organiza una <strong>junta mensual</strong> con temas del sector, invitados y novedades para su negocio (vea <a class="portal-inline-link" href="/restauranteros/">La Sección Restauranteros</a>).</p>
    <div class="portal-placeholder">
      <p class="portal-placeholder-title">Calendario de eventos</p>
      <p class="portal-muted">Pendiente: fechas y detalle de juntas, capacitaciones y eventos CANACO en un solo lugar.</p>
    </div>
  </section>`;
}

export function renderInfoMiembros() {
  const link = (href, title, desc, external = false) => `<a class="portal-resource" href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener"' : ''}>
      <span class="portal-resource-title">${escapeHtml(title)}${external ? ' ↗' : ''}</span>
      <span class="portal-resource-desc">${escapeHtml(desc)}</span>
    </a>`;
  return `<section class="portal-panel">
    <header class="portal-panel-head"><h1>Información para miembros</h1><p class="portal-muted">Beneficios, trámites y recursos de la Sección.</p></header>
    <div class="portal-resource-grid">
        ${link('/restauranteros/', 'La Sección Restauranteros', 'Junta mensual, red de contactos y Ruleta del sabor.')}
        ${link('/restauranteros/renovar/', 'Renovar membresía', 'Pasos y enlace para socios que renuevan cada año.')}
        ${link('/restauranteros/unete/', 'Unirse a la Sección', 'Registro para nuevos socios restauranteros.')}
        ${link('/', 'Ruleta del sabor', 'Directorio y ruleta en sercanaco.com.')}
        ${link('/aviso-de-privacidad/', 'Aviso de privacidad', 'Borrador publicado en el sitio.')}
        ${link('https://canacochihuahua.com/', 'CANACO Chihuahua', 'Membresía empresarial CANACO.', true)}
    </div>
    <h2 class="portal-sub">Próximamente en el portal</h2>
    <ul class="portal-pending-list">
      <li><span>Documentos de la Sección</span><em>Pendiente</em></li>
      <li><span>Convenios con proveedores</span><em>Pendiente</em></li>
      <li><span>Bitácora de socios</span><em>Pendiente</em></li>
    </ul>
  </section>`;
}

export function renderCuenta(state) {
  return `<section class="portal-panel">
    <header class="portal-panel-head">
      <h1>Mi cuenta</h1>
      <p class="portal-muted">Correo, teléfono y acceso.</p>
    </header>
    <div class="portal-card portal-card--inset">
      <h2>Datos de acceso</h2>
      <p><span class="portal-label">Correo</span><br><strong id="cuenta-email">${escapeHtml(state.userEmail)}</strong></p>
      <form id="phone-form" class="portal-form" novalidate>
        <label for="telefono">Teléfono (opcional)</label>
        <input id="telefono" name="telefono" type="tel" autocomplete="tel" inputmode="tel" placeholder="614 000 0000" value="${escapeHtml(state.telefono || '')}">
        <p id="phone-msg" class="portal-note" role="status">${escapeHtml(state.phoneMsg || '')}</p>
        <button class="btn btn-ghost" type="submit">Guardar teléfono</button>
      </form>
    </div>
  </section>
  <section class="portal-panel">
    <div class="portal-card portal-card--inset">
      <h2>Contraseña, si la desea</h2>
      <p>El código de correo sigue siendo la entrada. Si quiere, puede agregar una contraseña: mínimo 10 caracteres, con mayúscula, minúscula, dígito y símbolo.</p>
      <form id="password-form" class="portal-form" novalidate>
        <label for="password">Nueva contraseña</label>
        <input id="password" name="password" type="password" autocomplete="new-password" minlength="10" required>
        <p id="password-msg" class="portal-note" role="status"></p>
        <button class="btn btn-ghost" type="submit">Guardar contraseña</button>
      </form>
    </div>
    <p class="portal-signout-wrap">
      <button type="button" class="btn btn-ghost portal-signout" id="sign-out">Cerrar sesión</button>
    </p>
  </section>`;
}

export function renderAdmin(state) {
  const lectura = !state.puedeAprobar;
  const intro = lectura
    ? 'Puede consultar la cola. Aprobar y rechazar corresponde al tesorero o a la presidencia.'
    : 'La meta es resolver cada pago en 24 horas. Usted o la presidencia pueden decidirlo, cualquiera de los dos.';
  const cards = (state.pendientes || []).length
    ? state.pendientes.map((p) => {
      const propio = p.esPropio
        ? '<p class="portal-alert">Usted es socio de esta ficha. No puede aprobar ni rechazar este pago; corresponde al otro firmante.</p>'
        : '';
      const tarde = p.horas24 ? '<p class="portal-chip portal-chip-late">Lleva más de 24 horas</p>' : '';
      const link = p.path
        ? `<p><button type="button" class="portal-textbtn" data-comprobante-path="${escapeHtml(p.path)}">Descargar comprobante</button></p>`
        : '<p>Sin archivo de comprobante.</p>';
      const esperado = p.esperadoServidor == null ? 'El servidor no dio una cuota.' : formatMxn(p.esperadoServidor);
      const draft = (state.drafts || {})[p.id];
      const fechaValor = draft ? draft.fecha : p.fecha;
      const overrideValor = draft ? draft.override : '';
      const motivoValor = draft ? draft.motivo : '';
      const acciones = lectura || p.esPropio ? '' : `<form class="portal-form decide-form" data-id="${escapeHtml(p.id)}" data-fecha="${escapeHtml(p.fecha)}" data-reportado="${escapeHtml(p.reportado)}" data-esperado="${escapeHtml(p.esperadoServidor ?? '')}">
          <label>Corregir fecha <input type="date" name="fecha" min="2026-01-01" max="${escapeHtml(state.hoy)}" value="${escapeHtml(fechaValor)}"></label>
          <label>Monto distinto, si hace falta <input name="override" inputmode="decimal" placeholder="dejar la cuota del servidor" value="${escapeHtml(overrideValor)}"></label>
          <label>Motivo <textarea name="motivo" rows="2" placeholder="Hace falta si el monto o la fecha cambian la cuota, y siempre para rechazar.">${escapeHtml(motivoValor)}</textarea></label>
          <div class="portal-actions">
            <button class="btn btn-primary" type="submit" name="decision" value="aprobar">Aprobar</button>
            <button class="btn btn-ghost" type="submit" name="decision" value="rechazar">Rechazar</button>
          </div>
        </form>`;
      return `<article class="portal-ficha">
        <h3>${escapeHtml(p.socioNombre)}</h3>
        ${tarde}
        <p>${escapeHtml(formatFecha(p.fecha))} · membresía ${p.anio}${p.esSocioBase ? ' · socio base' : ''}</p>
        <p>Reportó ${escapeHtml(formatMxn(p.reportado))} · cuota del servidor ${escapeHtml(esperado)}</p>
        ${link}
        ${propio}
        ${acciones}
      </article>`;
    }).join('')
    : '<p>No hay pagos pendientes.</p>';
  return `<section class="portal-panel">
    <header class="portal-panel-head"><h1>Pagos por revisar</h1><p>${intro}</p></header>
    ${alert(state.adminError)}
    ${note(state.adminNote)}
    ${cards}
  </section>`;
}

function navLink(route, active) {
  const icon = NAV_ICON[route.icon] || '';
  return `<a class="portal-nav-link${active ? ' is-active' : ''}" href="#${escapeHtml(route.id)}" data-portal-route="${escapeHtml(route.id)}">
    <span class="portal-nav-icon">${icon}</span>
    <span class="portal-nav-label">${escapeHtml(route.label)}</span>
  </a>`;
}

function renderShell(state, sectionHtml) {
  const route = state.route || 'inicio';
  const side = navRoutes({ staff: state.staff }).map((r) => navLink(r, r.id === route)).join('');
  const tabs = navRoutes({ staff: state.staff }).map((r) => navLink(r, r.id === route)).join('');
  const cuentaActive = route === ROUTE_CUENTA.id;
  return `<div class="portal-app" data-portal-route="${escapeHtml(route)}">
    <header class="portal-top">
      <div class="portal-top-brand">
        <p class="eyebrow">Portal de socios</p>
        <p class="portal-top-email">${escapeHtml(state.userEmail)}</p>
      </div>
      <a class="portal-gear${cuentaActive ? ' is-active' : ''}" href="#cuenta" id="portal-settings" aria-label="Mi cuenta" title="Mi cuenta">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m19.4 13.1-.9-.3a7.97 7.97 0 0 0 0-1.6l.9-.3.9-2.1-1.6-1.6-2.1.9-.3-.9a7.97 7.97 0 0 0-1.6 0l-.3.9-2.1-.9-1.6 1.6.9 2.1-.9.3a7.97 7.97 0 0 0 0 1.6l.9.3-.9 2.1 1.6 1.6 2.1-.9.3.9a7.97 7.97 0 0 0 1.6 0l.3-.9 2.1.9 1.6-1.6-.9-2.1ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z" fill="currentColor"/></svg>
      </a>
    </header>
    <div class="portal-body">
      <nav class="portal-side" aria-label="Secciones del portal">${side}</nav>
      <main class="portal-main" id="portal-section" tabindex="-1">${sectionHtml}</main>
    </div>
    <nav class="portal-tabs" aria-label="Secciones del portal">${tabs}</nav>
  </div>`;
}

function renderSection(state) {
  const route = state.route || 'inicio';
  switch (route) {
    case 'ficha': return renderFicha(state);
    case 'cuotas': return renderCuotas(state);
    case 'calendario': return renderCalendario();
    case 'info': return renderInfoMiembros();
    case 'staff': return state.staff ? renderAdmin(state) : renderInicio(state);
    case 'cuenta': return renderCuenta(state);
    default: return renderInicio(state);
  }
}

export function renderPortal(state) {
  if (state.screen === 'loading') {
    return '<section class="portal-card"><p role="status">Abriendo su sesión…</p></section>';
  }
  if (state.screen === 'load-error') {
    return `<section class="portal-card">
      <h1>No se pudo abrir el portal</h1>
      ${alert(state.error || 'No pudimos cargar su información. Si ya envió un aviso o una decisión, no lo repita.')}
      <button type="button" class="btn btn-primary" id="retry-home" ${state.busy ? 'disabled' : ''}>Reintentar</button>
    </section>`;
  }
  if (state.screen === 'code') return renderCode(state);
  if (state.screen !== 'app') return renderLogin(state);

  const hasSocio = (state.socios || []).length > 0;
  const section = renderSection(state);
  if (!hasSocio && !state.staff && state.route === 'inicio') {
    return renderShell(state, `<section class="portal-panel"><p>Su usuario todavía no tiene un rol. Pida a la Sección que lo asigne.</p></section>`);
  }
  return renderShell(state, section);
}

export function textoEsperado(preview) {
  if (!preview) return 'Elija la fecha para consultar la cuota.';
  if (preview.error) return preview.error;
  if (preview.monto == null) return 'Consultando la cuota…';
  let text = `Cuota que confirma el servidor: ${formatMxn(preview.monto)}.`;
  if (preview.local != null && Number(preview.local) !== Number(preview.monto)) {
    text += ' Usamos la cifra del servidor.';
  }
  return text;
}