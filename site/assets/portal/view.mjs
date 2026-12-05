import { svg } from './icons.mjs';
import {
  estadoMembresiaAnio,
  historialRenovacionMeta,
} from './membership.mjs';
import {
  showSocio,
  staffRevisionLabel,
  roleChipLabel,
  hashFor,
  parseHash,
  normalizeRoute,
  DEFAULT_ROUTE,
} from './routes.mjs';
import { formatFecha, formatFechaCorta, formatMxn, hoyChihuahua, anioSugerido, aniosPermitidos } from './money.mjs';
import { fechaCivilChihuahua } from './eventos.mjs';
import { datePickerField } from './dateInput.mjs';
import { emptyEventoFormDraft } from './eventoForm.mjs';
import { revisionQueueIntro } from './revisionCopy.mjs';
import { PASSWORD_REQUIREMENTS_HINT } from './validate.mjs';
import { safeHttpsUrl } from './validate.mjs';
import {
  saludoChihuahua,
  logoUrl,
  monogram,
  primarySocio,
  canEditEventos,
  canManageUsuarios,
  puedeCambiarRolesPortal,
  contactoEstadoLabel,
  portalRolesList,
  portalTierFromRoles,
  portalTierRoleLocked,
  directorioFichaHref,
} from './helpers.mjs';
import {
  hasStoredPhone,
  formatPhoneDisplay,
  waMeUrl,
} from './phone.mjs';

const LOAD_ERROR_FALLBACK =
  'No pudimos cargar tu información. Si ya enviaste un aviso o una decisión, no lo repitas.';

const METODO_LABEL = {
  transferencia: 'Transferencia',
  efectivo: 'Efectivo',
  otro: 'Otra',
};

const MONTH_ABBR = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const LOGIN_LOGO_SLUGS = [
  'el-nortenito-chihuahua',
  'tacotote',
  'casa-cervecera-bolivar',
  'steak-blvd',
  'mama-carola',
];

function loginLogoRail(countLabel) {
  const tiles = LOGIN_LOGO_SLUGS.map((slug, i) => {
    const hide = i === 4 ? ' hide-m' : '';
    return `<span class="tile tile--sm tile--float${hide}"><img src="${escapeHtml(logoUrl(slug))}" alt=""></span>`;
  }).join('');
  return `<div class="logo-rail" aria-label="Algunos restaurantes socios">${tiles}<span class="more">${escapeHtml(countLabel)}</span></div>`;
}

function loginArtPanel(countLabel) {
  return `<section class="login-art" aria-hidden="false">
      ${heroPicture('hero-mesa-chihuahua', '/assets/fotos/hero-mesa-chihuahua-960.webp')}
      <div class="top" style="display:flex;align-items:center;gap:10px"><span class="brand-mark">CANACO</span><span style="font-size:14px;font-weight:600">Sección Restauranteros · Chihuahua</span></div>
      <div>
        <h1 class="big">Tu portal de <em>socio</em>.</h1>
        <p class="sub">Cuotas, calendario y avisos de la Sección, en un solo lugar.</p>
        ${loginLogoRail(countLabel)}
        <p class="ia">Fotografía ilustrativa generada con IA.</p>
      </div>
    </section>`;
}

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

function alertBox(message) {
  if (!message) return '';
  return `<p class="alert" role="alert">${svg('alert', 'ico-sm')}${escapeHtml(message)}</p>`;
}

function noticeBox(message) {
  if (!message) return '';
  return `<p class="notice" role="status">${escapeHtml(message)}</p>`;
}

function heroPicture(base, mobileSrc) {
  return `<picture>
    <source media="(max-width: 767px)" srcset="${escapeHtml(mobileSrc || base)}" type="image/webp">
    <source srcset="/assets/fotos/${escapeHtml(base)}.avif" type="image/avif">
    <source srcset="/assets/fotos/${escapeHtml(base)}.webp" type="image/webp">
    <img class="bg" src="/assets/fotos/${escapeHtml(base)}.jpg" alt="">
  </picture>`;
}

function tileMarkup({ slug, nombre, size = 'tile--md', float = false, version }) {
  const cls = `tile ${size}${float ? ' tile--float' : ''}`;
  const alt = nombre ? ` alt="${escapeHtml(nombre)}"` : ' alt=""';
  if (slug) {
    return `<span class="${cls}"><img src="${escapeHtml(logoUrl(slug, version))}"${alt}></span>`;
  }
  const mono = escapeHtml(monogram(nombre || 'S'));
  return `<span class="${cls} logo-tile--mono" aria-hidden="true">${mono}</span>`;
}

function socioPrincipal(state) {
  const id = state.socioId || primarySocio(state)?.id;
  return (state.socios || []).find((s) => s.id === id) || primarySocio(state);
}

function routeOf(state) {
  if (state.route) return normalizeRoute(state.route, state);
  return null;
}

function yearsForCuotas(state) {
  const hoy = state.hoy || hoyChihuahua();
  const year = Number(hoy.slice(0, 4));
  return [year, year + 1];
}

function renovacionesOrdenadas(state) {
  return [...(state.renovaciones || [])].sort((a, b) => {
    const da = `${a.fecha || ''}-${a.id || ''}`;
    const db = `${b.fecha || ''}-${b.id || ''}`;
    return db.localeCompare(da);
  });
}

function proximoEvento(state) {
  const hoy = state.hoy || hoyChihuahua();
  return (state.eventos || [])
    .filter((e) => String(e.inicio || '').slice(0, 10) >= hoy)
    .sort((a, b) => String(a.inicio).localeCompare(String(b.inicio)))[0];
}

function eventosFuturos(state) {
  const hoy = state.hoy || hoyChihuahua();
  return (state.eventos || [])
    .filter((e) => String(e.inicio || '').slice(0, 10) >= hoy)
    .sort((a, b) => String(a.inicio).localeCompare(String(b.inicio)));
}

function eventosPasados(state) {
  const hoy = state.hoy || hoyChihuahua();
  return (state.eventos || [])
    .filter((e) => String(e.inicio || '').slice(0, 10) < hoy)
    .sort((a, b) => String(b.inicio).localeCompare(String(a.inicio)));
}

function dateParts(iso) {
  return fechaCivilChihuahua(iso);
}

function dateBlock(iso, past = false) {
  const { abbr, d } = dateParts(iso);
  return `<div class="date-block${past ? ' is-past' : ''}"><div class="m">${escapeHtml(abbr)}</div><div class="d">${d || ''}</div></div>`;
}

function metaLine(icon, text) {
  if (!text) return '';
  return `<div class="meta-line">${svg(icon, 'ico-xs')}${escapeHtml(text)}</div>`;
}

function navItems(state) {
  const roles = state.roles || [];
  const revision = staffRevisionLabel(roles);
  const items = [
    { id: 'inicio', label: 'Inicio', icon: 'inicio' },
  ];
  if (showSocio(state)) {
    items.push({ id: 'cuotas', label: 'Cuotas', icon: 'cuotas' });
  }
  items.push(
    { id: 'calendario', label: 'Calendario', icon: 'calendario' },
    { id: 'informacion', label: 'Información', icon: 'info' },
  );
  if (revision) {
    const n = (state.pendientes || []).length;
    items.push({ id: 'revision', label: revision, icon: 'revision', badge: n || null });
  }
  return items;
}

function shellSidebar(state, page) {
  const socio = socioPrincipal(state);
  const roles = state.roles || [];
  const chip = roleChipLabel(roles) || 'Usuario';
  const nombre = socio?.nombre || 'Sección Restauranteros';
  const items = navItems(state);
  const mainLinks = items.filter((n) => n.id !== 'revision');
  const revision = items.find((n) => n.id === 'revision');
  return `<aside class="sidebar" aria-label="Menú del portal">
    <div class="sb-brand"><span class="brand-mark">CANACO</span><span class="t"><strong>Portal de socios</strong>Sección Restauranteros</span></div>
    <div class="sb-ident">${tileMarkup({ slug: socio?.slug, nombre, size: 'tile--md', version: socio?.logoVersion })}
      <div><div class="n">${escapeHtml(nombre)}</div><div class="r">${escapeHtml(chip)}</div></div></div>
    <nav class="sb-nav">
      ${mainLinks.map((n) => {
    const active = n.id === page;
    return `<a class="sb-link${active ? ' is-active' : ''}" href="${hashFor({ section: n.id, sub: '', sheet: null })}"${active ? ' aria-current="page"' : ''}>${svg(n.icon)}${escapeHtml(n.label)}</a>`;
  }).join('')}
      ${revision ? `<div class="sb-label">Mesa directiva</div>
      <a class="sb-link${page === 'revision' ? ' is-active' : ''}" href="${hashFor({ section: 'revision', sub: '', sheet: null })}"${page === 'revision' ? ' aria-current="page"' : ''}>${svg('revision')}${escapeHtml(revision.label)}${revision.badge ? `<span class="badge">${revision.badge}</span>` : ''}</a>` : ''}
    </nav>
    <div class="sb-foot"><span class="e">${escapeHtml(state.userEmail || '')}</span><a class="icon-btn" href="#/cuenta" aria-label="Configuración de la cuenta">${svg('gear')}</a></div>
  </aside>`;
}

function shellTopbar(state, page, overHero) {
  const socio = socioPrincipal(state);
  const roles = state.roles || [];
  const chip = roleChipLabel(roles) || '';
  if (overHero) {
    return `<header class="topbar is-over"><span class="brand-mark">CANACO</span><span class="tb-title" style="font-size:14px;font-weight:600">Portal de socios</span><a class="icon-btn" href="#/cuenta" aria-label="Configuración de la cuenta">${svg('gear')}</a></header>`;
  }
  const nombre = socio?.nombre || 'Portal de socios';
  return `<header class="topbar">${tileMarkup({ slug: socio?.slug, nombre, size: 'tile--xs', version: socio?.logoVersion })}
    <span class="tb-title">${escapeHtml(nombre)}${chip ? `<span class="tb-sub">${escapeHtml(chip)}</span>` : ''}</span>
    <a class="icon-btn" href="#/cuenta" aria-label="Configuración de la cuenta">${svg('gear')}</a></header>`;
}

function shellTabbar(state, page) {
  return `<nav class="tabbar" aria-label="Secciones">
    ${navItems(state).map((n) => {
    const active = n.id === page;
    return `<a class="tab${active ? ' is-active' : ''}" href="${hashFor({ section: n.id, sub: '', sheet: null })}"${active ? ' aria-current="page"' : ''}><span class="pill">${svg(n.icon)}</span>${escapeHtml(n.label)}${n.badge ? `<span class="badge">${n.badge}</span>` : ''}</a>`;
  }).join('')}
  </nav>`;
}

function renderLoading() {
  const skState = { screen: 'app', roles: [], socios: [], staff: false, userEmail: '', route: DEFAULT_ROUTE };
  const page = 'inicio';
  return `<body class="app is-loading" data-page="${page}">
    ${shellSidebar(skState, page)}
    ${shellTopbar(skState, page, true)}
    <main class="main" id="contenido"><div class="wrap" aria-busy="true">
      <p class="sr-only" role="status">Abriendo tu sesión…</p>
      <div class="sk" style="height:228px;border-radius:22px"></div>
      <div class="grid-home">
        <div class="card"><div class="sk" style="height:14px;width:45%"></div><div style="display:flex;gap:14px;align-items:center;margin-top:22px"><div class="sk" style="width:56px;height:56px;border-radius:50%"></div><div class="sk" style="height:30px;width:52%"></div></div><div class="sk" style="height:44px;margin-top:22px;border-radius:14px"></div></div>
        <div class="card"><div class="sk" style="height:14px;width:60%"></div><div style="display:flex;gap:14px;margin-top:22px"><div class="sk" style="width:60px;height:64px;border-radius:14px"></div><div style="flex:1"><div class="sk" style="height:16px;width:70%"></div><div class="sk" style="height:12px;width:45%;margin-top:12px"></div><div class="sk" style="height:12px;width:52%;margin-top:8px"></div></div></div></div>
      </div>
    </div></main>
    ${shellTabbar(skState, page)}
  </body>`;
}

function renderLoadError(state) {
  const msg = state.error || LOAD_ERROR_FALLBACK;
  return `<main class="main" id="contenido"><div class="wrap"><section class="card empty" style="max-width:520px;margin:10vh auto 0">
    <div class="ei" style="background:var(--danger-soft);color:var(--danger)">${svg('alert')}</div>
    <h1 class="et">No se pudo abrir el portal</h1>
    <p>${escapeHtml(msg)}</p>
    <button class="btn btn-primary btn-lg" type="button" id="retry-home" style="margin-top:20px"${state.busy ? ' disabled' : ''}>${svg('refresh', 'ico-sm')}Reintentar</button>
  </section></div></main>`;
}

function renderLogin(state) {
  const count = Number(state.restaurantCount) || 0;
  const countLabel = count > 0 ? `${count} restaurantes socios` : 'Restaurantes socios';
  return `<body class="login-page"><div class="login">
    ${loginArtPanel(countLabel)}
    <main class="login-pane">
      <div class="login-card enter">
        <p class="eyebrow">Acceso por invitación</p>
        <h2 class="title">Entra a tu portal</h2>
        <p class="lead">Escribe el correo con el que te invitó la Sección y te enviaremos un código de 6 dígitos.</p>
        <form id="login-form" class="portal-form" novalidate>
          <div class="field"><label for="email">Correo</label><input class="input" id="email" name="email" type="email" autocomplete="username" inputmode="email" required value="${escapeHtml(state.email || '')}"></div>
          ${alertBox(state.error)}
          <button class="btn btn-cta btn-lg btn-block" type="submit"${state.busy ? ' disabled' : ''}>Enviar código</button>
          <button type="button" class="btn btn-text btn-block" id="have-code" style="margin-top:6px"${state.busy ? ' disabled' : ''}>Ya tengo un código</button>
        </form>
        <p class="login-foot">¿Aún no eres socio? <a href="https://sercanaco.com/restaurantes/">Conoce la Sección</a></p>
      </div>
    </main>
  </div></body>`;
}

function renderCode(state) {
  const wait = state.secondsLeft > 0;
  const inviteOnly = state.codePrompt === 'invite';
  const count = Number(state.restaurantCount) || 0;
  const countLabel = count > 0 ? `${count} restaurantes socios` : 'Restaurantes socios';
  const title = inviteOnly ? 'Ingresa tu código' : 'Revisa tu correo';
  const intro = inviteOnly
    ? `Escribe el código de 6 dígitos del correo de invitación de la Sección para <strong>${escapeHtml(state.email)}</strong>.`
  : `Si ese correo está invitado, te enviamos un código de 6 dígitos a <strong>${escapeHtml(state.email)}</strong>. Revisa también el correo no deseado.`;
  return `<body class="login-page"><div class="login login--code">
    ${loginArtPanel(countLabel)}
    <main class="login-pane">
    <div class="login-card enter">
      <button type="button" class="btn btn-text back-link" id="change-email" style="padding:0;margin-bottom:12px">${svg('chevronL', 'ico-xs')}Usar otro correo</button>
      <p class="eyebrow">Código de acceso</p>
      <h2 class="title">${title}</h2>
      <p class="lead">${intro}</p>
      <form id="code-form" class="portal-form" novalidate>
        <label class="lbl" for="code" style="font-weight:600;font-size:14px;display:block;margin-bottom:6px">Código</label>
        <div class="code-field">
          <div class="code-cells" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></div>
          <input id="code" name="code" class="code-input" type="text" inputmode="numeric" autocomplete="one-time-code" minlength="6" pattern="[0-9]{6}" required aria-label="Código de 6 dígitos">
        </div>
        ${alertBox(state.error)}
        <button class="btn btn-cta btn-lg btn-block" type="submit" style="margin-top:16px"${state.busy ? ' disabled' : ''}>Entrar</button>
        <div class="resend"><button type="button" class="btn btn-text" id="resend" style="padding:0"${wait || state.busy ? ' disabled' : ''}>Reenviar código</button><span id="resend-left">${wait ? `Disponible en ${state.secondsLeft} s` : ''}</span></div>
      </form>
    </div>
  </main></div></body>`;
}

function statusBig(est) {
  const check = est.kind === 'paid'
    ? `<span class="ring"><svg class="ico check-draw" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>`
    : `<span class="ring">${est.kind === 'review' ? svg('clock') : ''}</span>`;
  const legacy = est.kind === 'paid' ? '<span class="sr-only">Al día</span>' : '';
  const subInStamp = est.sub ? `<div class="y">${escapeHtml(est.sub)}</div>` : '';
  return `${check}<div><div class="w">${escapeHtml(est.word)}</div>${subInStamp}</div>${legacy}`;
}

function yearCard(state, socioId, anio, index) {
  const est = estadoMembresiaAnio(state, socioId, anio);
  const paid = est.kind === 'paid' ? ' is-paid' : '';
  const chip = est.chip
    ? `<span class="chip ${est.chipClass}"><span class="dot"></span>${escapeHtml(est.chip)}</span>`
    : '';
  const note = est.kind === 'paid'
    ? '<p class="note">Gracias por ser parte de la Sección este año.</p>'
    : '';
  const cta = est.showReport
    ? `<a class="btn btn-cta btn-lg" href="#/cuotas/reportar" style="margin-top:14px">Reportar pago</a>`
    : '';
  return `<section class="card year${paid} enter" style="--i:${index}" aria-label="Membresía ${anio}">
    <div class="row-split"><h2 class="yy">${anio}</h2>${chip}</div>
    <div class="stamp${est.kind === 'review' ? ' is-review' : ''}">${statusBig(est)}</div>
    ${note}
    ${cta}
  </section>`;
}

function historialCuotas(state) {
  const rows = renovacionesOrdenadas(state).filter((r) => {
    const socio = (state.socios || []).some((s) => s.id === r.socioId);
    return socio;
  });
  if (!rows.length) {
    return `<section class="card empty" style="padding:28px 20px"><div class="ei">${svg('inbox')}</div><h2 class="et" style="font-size:19px">Sin avisos de pago</h2><p class="small">Todavía no hay pagos reportados.</p></section>`;
  }
  const lis = rows.map((r) => {
    const meta = historialRenovacionMeta(r, state);
    const metodo = METODO_LABEL[r.metodo] || r.metodo || '';
    const fechaLine = meta.showFecha && r.fecha
      ? `Pagó el ${escapeHtml(formatFecha(r.fecha))}${metodo ? ` · ${escapeHtml(metodo)}` : ''}`
      : (metodo ? escapeHtml(metodo) : '');
    const motivo = r.motivoRechazo
      ? `<div class="why"><strong>Motivo:</strong> ${escapeHtml(r.motivoRechazo)}</div>`
      : '';
    const esperado = r.esperado != null ? ` · cuota ${escapeHtml(formatMxn(r.esperado))}` : '';
    return `<li>
      <span class="hi-ico">${svg('file', 'ico-sm')}</span>
      <div><div class="h1">Membresía ${r.anio} <span class="chip ${meta.chip.chipClass}" style="margin-left:6px">${escapeHtml(meta.chip.label)}</span></div>
      <div class="h2">${fechaLine}${esperado}</div>${motivo}</div>
      <span class="amount">${escapeHtml(formatMxn(r.reportado))}</span>
    </li>`;
  }).join('');
  return `<section class="card enter" aria-labelledby="h-hist"><div class="card-head"><h2 class="card-title" id="h-hist">Avisos de pago</h2></div><ul class="history">${lis}</ul></section>`;
}

function segAnio(fecha, anioSel) {
  return aniosPermitidos(fecha).map((n) => {
    const on = Number(anioSel) === n;
    return `<label><input type="radio" name="anio" value="${n}"${on ? ' checked' : ''}><span>${n}</span></label>`;
  }).join('');
}

function segMetodo(metodo) {
  const m = metodo || 'transferencia';
  const opts = [
    ['transferencia', 'Transferencia'],
    ['efectivo', 'Efectivo'],
    ['otro', 'Otra'],
  ];
  return opts.map(([val, label]) => `<label><input type="radio" name="metodo" value="${val}"${m === val ? ' checked' : ''}><span>${label}</span></label>`).join('');
}

function selectAnio(fecha, anioSel) {
  return aniosPermitidos(fecha).map((n) => `<option value="${n}"${Number(anioSel) === n ? ' selected' : ''}>${n}</option>`).join('');
}

function activeNavSection(state, route) {
  if (route.sheet === 'cuenta' && state.routeBeforeSheet) {
    return parseHash(state.routeBeforeSheet).section || 'inicio';
  }
  return route.section || 'inicio';
}

function esperadoMontoLabel(state) {
  if (state.esperadoMonto != null && state.esperadoMonto !== '') {
    return formatMxn(state.esperadoMonto);
  }
  const hint = state.esperadoTexto;
  if (hint) return hint;
  return textoEsperado(null);
}

function portalChrome(state) {
  let html = '';
  if (state.toastMessage) {
    html += `<div class="portal-toast" role="status" aria-live="polite">${escapeHtml(state.toastMessage)}</div>`;
  }
  if (state.confirm) {
    const c = state.confirm;
    html += `<div class="portal-confirm-scrim" data-confirm-cancel role="presentation"></div>
    <section class="portal-confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-t">
      <h2 id="confirm-t" class="dt">${escapeHtml(c.title || '¿Confirmas?')}</h2>
      <p>${escapeHtml(c.message || '')}</p>
      <div class="portal-confirm-actions">
        <button type="button" class="btn btn-ghost" data-confirm-cancel>Cancelar</button>
        <button type="button" class="btn btn-primary" data-confirm-ok>Confirmar</button>
      </div>
    </section>`;
  }
  return html;
}

function selectMetodo(metodo) {
  const m = metodo || 'transferencia';
  return `<option value="transferencia"${m === 'transferencia' ? ' selected' : ''}>Transferencia</option>
    <option value="efectivo"${m === 'efectivo' ? ' selected' : ''}>Efectivo</option>
    <option value="otro"${m === 'otro' ? ' selected' : ''}>Otra</option>`;
}

function renderPagoForm(state, { inline = false } = {}) {
  const hoy = state.hoy || hoyChihuahua();
  if (!showSocio(state) || !(state.socios || []).length) return '';
  const selectedSocio = state.socioId || state.socios[0]?.id;
  const fecha = state.fecha || hoy;
  const anio = state.anio || anioSugerido(fecha);
  const metodo = state.metodo || 'transferencia';
  const socioOptions = state.socios.length > 1
    ? `<div class="field"><label for="socio">Restaurante</label><select class="input" id="socio" name="socio">${state.socios.map((s) => `<option value="${escapeHtml(s.id)}"${s.id === selectedSocio ? ' selected' : ''}>${escapeHtml(s.nombre)}</option>`).join('')}</select></div>`
    : `<input type="hidden" id="socio" name="socio" value="${escapeHtml(selectedSocio)}">`;
  const socio = state.socios.find((s) => s.id === selectedSocio);
  const socioHead = inline ? '' : (socio ? `<div class="rep-id">${tileMarkup({ slug: socio.slug, nombre: socio.nombre, size: 'tile--sm', version: socio.logoVersion })}<div><p class="ri-n">${escapeHtml(socio.nombre)}</p><p class="ri-s">Indica la fecha real del pago y el monto de tu comprobante.</p></div></div>` : '');
  const anioField = inline
    ? `<div class="field"><label for="anio">Año de la membresía</label><select class="input" id="anio" name="anio">${selectAnio(fecha, anio)}</select></div>`
    : `<div class="field"><span class="lbl" id="anio-l">Año de la membresía</span><div class="seg" role="radiogroup" aria-labelledby="anio-l">${segAnio(fecha, anio)}</div></div>`;
  const metodoField = inline
    ? `<div class="field"><label for="metodo">Forma de pago</label><select class="input" id="metodo" name="metodo">${selectMetodo(metodo)}</select></div>`
    : `<div class="field"><span class="lbl" id="met-l">Forma de pago</span><div class="seg" role="radiogroup" aria-labelledby="met-l">${segMetodo(metodo)}</div></div>`;
  const esperadoInner = escapeHtml(esperadoMontoLabel(state));
  const busyLabel = state.busy ? 'Enviando…' : 'Enviar aviso de pago';
  return `<form id="pago-form" class="${inline ? 'portal-form' : 'drawer-body'}" novalidate>
    ${socioHead}
    ${socioOptions}
    ${socio?.esSocioBase ? '<p class="notice">Socio base: la cuota del año es completa.</p>' : ''}
    <div class="field"><label for="fecha">Fecha del pago</label><input class="input" id="fecha" name="fecha" type="date" required min="2026-01-01" max="${escapeHtml(hoy)}" value="${escapeHtml(fecha)}"></div>
    ${anioField}
    <div class="field"><label for="monto">Monto que aparece en tu comprobante</label><div class="input-prefix"><span>$</span><input class="input" id="monto" name="monto" inputmode="decimal" autocomplete="off" required placeholder="1200.00" value="${escapeHtml(state.monto || '')}"></div></div>
    ${metodoField}
    <div class="field"><span class="lbl">Comprobante</span>
      <label class="drop"><span class="di">${svg('upload', 'ico-sm')}</span><span style="flex:1"><strong class="comprobante-filename" style="display:block">Elige un archivo</strong><span class="small muted">JPG, PNG o PDF, hasta 10 MB</span></span>
      <input id="comprobante" name="comprobante" type="file" class="sr-only" accept="image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf" required></label></div>
    <div class="server-box" role="status">${svg('check', 'ico-sm')}<span class="k">Cuota que confirma el servidor</span><p id="esperado" class="v">${esperadoInner}</p></div>
    ${alertBox(state.pagoError)}
    ${inline ? noticeBox(state.pagoNote) : ''}
    ${inline ? `<button class="btn btn-primary" type="submit"${state.busy ? ' disabled' : ''}>${busyLabel}</button>` : ''}
  </form>`;
}

function renderReportarSheet(state) {
  const form = renderPagoForm(state, { inline: false });
  const busy = state.busy ? ' disabled' : '';
  return `<div class="scrim anim" data-sheet-close></div>
  <section class="drawer anim" role="dialog" aria-modal="true" aria-labelledby="rep-t">
    <div class="grabber"></div>
    <div class="drawer-head"><h2 class="dt" id="rep-t">Reportar pago</h2><button type="button" class="icon-btn" data-sheet-close aria-label="Cerrar">${svg('close')}</button></div>
    ${form}
    <div class="drawer-foot"><button class="btn btn-cta btn-lg btn-block" type="submit" form="pago-form"${busy}>${state.busy ? 'Enviando…' : 'Enviar aviso de pago'}</button></div>
  </section>`;
}

function renderInicioExtrasLoading(state) {
  const socio = socioPrincipal(state);
  const { saludo } = saludoChihuahua();
  const nombre = socio?.nombre || 'Sección Restauranteros';
  return `<div class="wrap" aria-busy="true">
    <p class="sr-only" role="status">Cargando tu inicio…</p>
    <section class="hero enter" aria-label="Bienvenida">${heroPicture('hero-mesa-chihuahua', '/assets/fotos/hero-tacos-movil.webp')}
      <div class="hero-row">
        ${tileMarkup({ slug: socio?.slug, nombre, size: 'tile--lg', float: true, version: socio?.logoVersion })}
        <div><p class="hi">${escapeHtml(saludo)}</p><h1 class="hn" tabindex="-1">${escapeHtml(nombre)}</h1></div>
      </div>
    </section>
    <div class="grid-home">
      <div class="card"><div class="sk" style="height:14px;width:45%"></div><div class="sk" style="height:40px;width:60%;margin-top:18px"></div></div>
      <div class="card"><div class="sk" style="height:14px;width:55%"></div><div class="sk" style="height:72px;margin-top:18px"></div></div>
      <div class="card"><div class="sk" style="height:14px;width:50%"></div><div class="sk" style="height:56px;margin-top:18px"></div></div>
    </div>
  </div>`;
}

function renderInicio(state) {
  if (state.inicioExtrasReady === false) return renderInicioExtrasLoading(state);
  const socio = socioPrincipal(state);
  const { saludo } = saludoChihuahua();
  const hoy = state.hoy || hoyChihuahua();
  const year = Number(hoy.slice(0, 4));
  const roles = state.roles || [];
  const chip = roleChipLabel(roles);
  const nombre = socio?.nombre || 'Sección Restauranteros';
  const showMembresia = showSocio(state) && socio;
  const estYear = showMembresia ? estadoMembresiaAnio(state, socio.id, year) : null;
  const estNext = showMembresia ? estadoMembresiaAnio(state, socio.id, year + 1) : null;
  const ev = proximoEvento(state);
  const info = state.informacion || {};
  const aviso = info.avisos?.destacado || info.avisos?.anteriores?.[0];
  const pendientes = state.pendientes || [];
  const late = pendientes.filter((p) => p.horas24).length;
  const staffCard = state.staff
    ? `<a class="card staff-card enter" style="--i:0" href="#/revision">
      <div class="card-head"><h2 class="card-title">${svg('revision', 'ico-sm')}Pagos por revisar</h2></div>
      <div class="big">${pendientes.length}</div>
      <p class="sub">avisos de pago esperan decisión</p>
      ${late ? `<span class="late">${svg('clock', 'ico-sm')}${late} lleva más de 24 horas</span>` : ''}
    </a>`
    : '';
  const membresiaCard = showMembresia && estYear
    ? `<section class="card enter" style="--i:1" aria-labelledby="h-cuota">
      <div class="card-head"><h2 class="card-title" id="h-cuota">${svg('cuotas', 'ico-sm')}Membresía ${year}</h2><a class="card-link" href="#/cuotas">Cuotas ${svg('arrow', 'ico-xs')}</a></div>
      <div class="status-big">${statusBig(estYear)}</div>
      ${estNext ? `<div class="next-year"><span><strong>${year + 1}</strong></span>${estNext.chip ? `<span class="chip ${estNext.chipClass}"><span class="dot"></span>${escapeHtml(estNext.chip)}</span>` : `<span class="muted small">${escapeHtml(estNext.word)}</span>`}</div>` : ''}
    </section>`
    : '';
  const eventoCard = `<section class="card enter" style="--i:2" aria-labelledby="h-ev">
    <div class="card-head"><h2 class="card-title" id="h-ev">${svg('calendario', 'ico-sm')}Próximo evento</h2><a class="card-link" href="#/calendario">Calendario ${svg('arrow', 'ico-xs')}</a></div>
    ${ev
    ? `<div class="event-mini">${dateBlock(ev.inicio)}<div><p class="et">${escapeHtml(ev.titulo || 'Evento')}</p>${metaLine('clock', ev.hora || '')}${metaLine('pin', ev.lugar || '')}</div></div>`
    : `<p class="small muted">Sin eventos próximos · La fecha de la junta mensual se anuncia aquí.</p>`}
  </section>`;
  const avisoCard = `<section class="card enter aviso-mini" style="--i:3" aria-labelledby="h-av">
    <div class="card-head"><h2 class="card-title" id="h-av">${svg('megaphone', 'ico-sm')}Último aviso</h2><a class="card-link" href="#/informacion">Avisos ${svg('arrow', 'ico-xs')}</a></div>
    ${aviso
    ? `<p class="at">${aviso.nuevo ? '<span class="new-dot" aria-label="Nuevo"></span>' : ''}${escapeHtml(aviso.titulo || aviso.headline || '')}</p><p>${escapeHtml(aviso.cuerpo || aviso.body || '')}</p>`
    : `<p class="small muted">Sin avisos nuevos · Cuando la Sección publique uno, aparece aquí.</p>`}
  </section>`;
  const fichaHref = directorioFichaHref(socio);
  const fichaCard = showMembresia && socio
    ? `<section class="card enter ficha-card" style="--i:4" aria-labelledby="h-fi"><div class="ficha-row">
      ${tileMarkup({ slug: socio.slug, nombre: socio.nombre, size: 'tile--md', version: socio.logoVersion })}
      <div><h2 class="ft" id="h-fi">Tu ficha en el directorio</h2><p class="fs">Así te encuentran los clientes en sercanaco.com y en la Ruleta del sabor.</p></div>
      ${fichaHref ? `<a class="btn btn-ghost" href="${escapeHtml(fichaHref)}">Ver mi ficha ${svg('ext', 'ico-sm')}</a>` : ''}
    </div></section>`
    : '';
  const noRole = !showSocio(state) && !state.staff
    ? `<section class="card empty enter"><p>Tu usuario todavía no tiene un rol. Pide a la Sección que te lo asigne.</p></section>`
    : '';
  const noRest = showSocio(state) && !(state.socios || []).length
    ? `<section class="card empty enter"><div class="ei">${svg('store')}</div><h2 class="et">Tu cuenta aún no tiene restaurante</h2><p>La Sección hace ese vínculo al invitarte. Si ya deberías verlo, escríbenos.</p></section>`
    : '';
  return `<div class="wrap">
    <section class="hero enter" aria-label="Bienvenida">${heroPicture('hero-mesa-chihuahua', '/assets/fotos/hero-tacos-movil.webp')}
      <div class="hero-row">
        ${tileMarkup({ slug: socio?.slug, nombre, size: 'tile--lg', float: true, version: socio?.logoVersion })}
        <div><p class="hi">${escapeHtml(saludo)}</p><h1 class="hn" tabindex="-1">${escapeHtml(nombre)}</h1>
        <p class="hm">${chip ? `<span class="chip chip-on-dark">${escapeHtml(chip)}</span>` : ''}<span>Sección Restauranteros · CANACO Chihuahua</span></p></div>
      </div>
    </section>
    <div class="grid-home">${staffCard}${membresiaCard}${eventoCard}${avisoCard}${fichaCard}${noRole}${noRest}</div>
  </div>`;
}

function renderCuotasPage(state, { inlineForm = false } = {}) {
  const socio = socioPrincipal(state);
  if (!showSocio(state)) {
    return `<div class="wrap"><section class="card empty"><p>Tu cuenta aún no tiene restaurante · La Sección hace ese vínculo al invitarte…</p></section></div>`;
  }
  if (!(state.socios || []).length) {
    return `<div class="wrap"><section class="card empty"><div class="ei">${svg('store')}</div><h2 class="et">Tu cuenta aún no tiene restaurante</h2><p>La Sección hace ese vínculo al invitarte. Si ya deberías verlo, escríbenos.</p></section></div>`;
  }
  const years = yearsForCuotas(state);
  const yearCards = years.map((y, i) => yearCard(state, socio.id, y, i + 1)).join('');
  return `<div class="wrap">
    <header class="page-head enter"><div><p class="eyebrow">Membresía de la Sección</p><h1 class="title" tabindex="-1">Cuotas</h1><p class="lead">El estado de tu membresía y los avisos de pago que has enviado.</p></div>
      ${inlineForm ? '' : `<a class="btn btn-cta btn-lg" href="#/cuotas/reportar">${svg('upload', 'ico-sm')}Reportar pago</a>`}
    </header>
    ${noticeBox(state.pagoNote)}
    ${alertBox(inlineForm ? '' : state.pagoError)}
    <div class="years">${yearCards}</div>
    ${historialCuotas(state)}
    ${inlineForm ? `<section class="card enter" style="margin-top:20px"><h2 class="card-title">Reportar pago</h2><p>Indica la fecha real del pago y el monto de tu comprobante. La cuota la confirma el servidor; si no coincide, la Sección anota el motivo al aprobar.</p>${renderPagoForm(state, { inline: true })}</section>` : ''}
  </div>`;
}

function calMonthGrid(year, month, eventos, hoyIso) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const startPad = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const evDays = new Set((eventos || []).filter((e) => {
    const p = dateParts(e.inicio);
    return p.y === year && p.m === month;
  }).map((e) => dateParts(e.inicio).d));
  const cells = [];
  const prevMonthDays = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();
  for (let i = 0; i < startPad; i += 1) {
    const d = prevMonthDays - startPad + i + 1;
    cells.push(`<td class="o"><span>${d}</span></td>`);
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const cls = [
      evDays.has(d) ? 'ev' : '',
      iso === hoyIso ? 'today' : '',
    ].filter(Boolean).join(' ');
    cells.push(`<td class="${cls}"><span>${d}</span></td>`);
  }
  while (cells.length % 7 !== 0) {
    const d = cells.length - startPad - daysInMonth + 1;
    cells.push(`<td class="o"><span>${d}</span></td>`);
  }
  const rows = [];
  for (let i = 0; i < cells.length; i += 7) {
    rows.push(`<tr>${cells.slice(i, i + 7).join('')}</tr>`);
  }
  const monthName = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 1)));
  return { monthName, rows: rows.join('') };
}

function renderEventoItem(ev, index, past = false) {
  const tipo = ev.tipo || 'Evento';
  const chipClass = tipo.toLowerCase().includes('convivio') ? 'chip-info' : 'chip-warn';
  const minutaHref = safeHttpsUrl(ev.minutaUrl);
  const minuta = past && minutaHref
    ? `<a class="card-link" href="${escapeHtml(minutaHref)}" rel="noopener noreferrer">Minuta ${svg('arrow', 'ico-xs')}</a>`
    : '';
  return `<article class="card enter" style="--i:${index}">
    ${ev.foto ? `<div class="ev-photo"><img src="${escapeHtml(ev.foto)}" alt=""></div>` : ''}
    <div class="ev">${dateBlock(ev.inicio, past)}<div class="eb">
      <div class="tags"><span class="chip ${chipClass}">${escapeHtml(tipo)}</span>${minuta}</div>
      <h2 class="et">${escapeHtml(ev.titulo || 'Evento')}</h2>
      ${metaLine('clock', ev.hora || '')}${metaLine('pin', ev.lugar || '')}
    </div></div>
  </article>`;
}

function renderCalendario(state) {
  const hoy = state.hoy || hoyChihuahua();
  const route = routeOf(state) || DEFAULT_ROUTE;
  const verAnteriores = route.query?.get('ver') === 'anteriores';
  const cal = state.calMonth || state.calendario || {};
  const y = Number(cal.year) || Number(hoy.slice(0, 4));
  const m = Number(cal.month) || Number(hoy.slice(5, 7));
  const { monthName, rows } = calMonthGrid(y, m, state.eventos, hoy);
  const list = verAnteriores ? eventosPasados(state) : eventosFuturos(state);
  const emptyCopy = verAnteriores
    ? 'No hay eventos anteriores registrados.'
    : 'Sin eventos próximos · La fecha de la junta mensual se anuncia aquí.';
  const loadFailed = Boolean(state.eventosLoadError);
  const listHtml = loadFailed
    ? ''
    : list.length
      ? list.map((ev, i) => renderEventoItem(ev, i + 2, verAnteriores)).join('')
      : `<section class="card empty" style="padding:28px 20px"><div class="ei">${svg('calendario')}</div><h2 class="et" style="font-size:19px">${escapeHtml(emptyCopy)}</h2></section>`;
  const evDraft = state.eventoFormDraft || emptyEventoFormDraft();
  const editingEvento = Boolean(evDraft.id);
  const editor = canEditEventos(state.roles || [])
    ? `<section class="card enter" style="margin-top:20px"><p class="eyebrow">Mesa directiva</p><h2 class="card-title">${editingEvento ? 'Editar evento' : 'Agregar evento'}</h2>
      <form id="evento-form" class="portal-form" novalidate data-id="${escapeHtml(evDraft.id || '')}">
        <div class="field"><label for="evt-titulo">Título</label><input class="input" id="evt-titulo" name="titulo" required value="${escapeHtml(evDraft.titulo || '')}"></div>
        <div class="field-row">
          ${datePickerField({ id: 'evt-fecha', name: 'fecha', label: 'Fecha', required: true, value: evDraft.fecha || '' })}
          <div class="field"><label for="evt-hora">Hora de inicio</label><input class="input" id="evt-hora" name="hora" type="time" required value="${escapeHtml(evDraft.hora || '')}"></div>
        </div>
        <div class="field-row">
          ${datePickerField({ id: 'evt-fin-fecha', name: 'fin_fecha', label: 'Fin (opcional)', value: evDraft.fin_fecha || '' })}
          <div class="field"><label for="evt-fin-hora">Hora de fin</label><input class="input" id="evt-fin-hora" name="fin_hora" type="time" value="${escapeHtml(evDraft.fin_hora || '')}"></div>
        </div>
        <div class="field"><label for="evt-lugar">Lugar</label><input class="input" id="evt-lugar" name="lugar" value="${escapeHtml(evDraft.lugar || '')}"></div>
        <div class="field"><label for="evt-desc">Descripción</label><textarea class="input" id="evt-desc" name="descripcion" rows="2">${escapeHtml(evDraft.descripcion || '')}</textarea></div>
        <div class="field"><label for="evt-minuta">Minuta (URL, eventos anteriores)</label><input class="input" id="evt-minuta" name="minuta_url" type="url" inputmode="url" value="${escapeHtml(evDraft.minuta_url || '')}"></div>
        ${state.eventoFormError ? `<p class="alert evento-form-error" role="alert">${svg('alert', 'ico-sm')}${escapeHtml(state.eventoFormError)}</p>` : ''}
        <div class="btn-row" style="display:flex;flex-wrap:wrap;gap:10px;margin-top:4px">
          <button class="btn btn-primary" type="submit"${state.busy ? ' disabled' : ''}>Guardar evento</button>
          ${editingEvento ? '<button type="button" class="btn btn-ghost" data-cancel-evento-edit>Cancelar edición</button>' : ''}
          <button type="button" class="btn btn-text" data-new-evento>Nuevo evento</button>
        </div>
      </form>
      ${(state.eventos || []).map((ev) => `<div class="set-row" style="margin-top:10px"><div><strong>${escapeHtml(ev.titulo)}</strong></div>
        <button type="button" class="btn btn-text" data-edit-evento="${escapeHtml(ev.id)}">Editar</button>
        <button type="button" class="btn btn-text" data-delete-evento="${escapeHtml(ev.id)}">Eliminar</button></div>`).join('')}
      </section>`
    : '';
  const err = loadFailed
    ? `<section class="cal-load-alert enter" role="alert">
    <h2 class="cal-load-alert-title">No se pudo cargar el calendario</h2>
    <p class="cal-load-alert-body">Revisa tu conexión e inténtalo de nuevo.</p>
    <button type="button" class="btn btn-ghost" id="retry-eventos-load"${state.eventosRetrying ? ' disabled' : ''}>Reintentar</button>
  </section>`
    : '';
  return `<div class="wrap">
    <header class="page-head enter"><div><p class="eyebrow">Juntas y eventos de la Sección</p><h1 class="title" tabindex="-1">Calendario</h1></div>
      <nav class="tabs-seg" aria-label="Filtro"><a class="${verAnteriores ? '' : 'is-on'}" href="#/calendario"${verAnteriores ? '' : ' aria-current="true"'}>Próximos</a><a class="${verAnteriores ? 'is-on' : ''}" href="#/calendario?ver=anteriores"${verAnteriores ? ' aria-current="true"' : ''}>Anteriores</a></nav>
    </header>
    ${err}
    <div class="cal-layout">
      <section class="card month enter" style="--i:1" aria-label="${escapeHtml(monthName)}">
        <div class="mh"><button type="button" class="icon-btn" data-cal-prev aria-label="Mes anterior">${svg('chevronL', 'ico-sm')}</button><span class="mt">${escapeHtml(monthName)}</span><button type="button" class="icon-btn" data-cal-next aria-label="Mes siguiente">${svg('chevron', 'ico-sm')}</button></div>
        <table><thead><tr><th>L</th><th>M</th><th>M</th><th>J</th><th>V</th><th>S</th><th>D</th></tr></thead><tbody>${rows}</tbody></table>
      </section>
      <div class="ev-list">${listHtml}</div>
    </div>
    ${editor}
  </div>`;
}

function renderInformacion(state) {
  const route = routeOf(state) || DEFAULT_ROUTE;
  const sub = route.sub || 'avisos';
  const info = state.informacion || {};
  const tabs = [
    { id: 'avisos', label: 'Avisos' },
    { id: 'requisitos', label: 'Requisitos' },
    { id: 'proveedores', label: 'Proveedores' },
  ];
  const tabNav = `<nav class="tabs-seg" aria-label="Secciones de información">${tabs.map((t) => {
    const on = sub === t.id || (!route.sub && t.id === 'avisos');
    const href = t.id === 'avisos' ? '#/informacion' : `#/informacion/${t.id}`;
    return `<a class="${on ? 'is-on' : ''}" href="${href}"${on ? ' aria-current="true"' : ''}>${t.label}</a>`;
  }).join('')}</nav>`;
  let main = '';
  if (sub === 'requisitos') {
    const items = info.requisitos || [];
    main = items.length
      ? `<ul class="doc-list">${items.map((it) => `<li><strong>${escapeHtml(it.titulo || it.title || '')}</strong><p>${escapeHtml(it.cuerpo || it.body || '')}</p></li>`).join('')}</ul>`
      : `<section class="card empty"><p class="small muted">Contenido por publicar.</p></section>`;
  } else if (sub === 'proveedores') {
    const items = info.proveedores || [];
    main = items.length
      ? `<ul class="doc-list">${items.map((it) => `<li><strong>${escapeHtml(it.nombre || it.name || '')}</strong><p>${escapeHtml(it.nota || it.note || '')}</p></li>`).join('')}</ul>`
      : `<section class="card empty"><p class="small muted">Proveedores por publicar.</p></section>`;
  } else {
    const dest = info.avisos?.destacado;
    const ant = info.avisos?.anteriores || [];
    if (!dest && !ant.length) {
      main = `<section class="card empty" style="padding:28px 20px"><div class="ei">${svg('megaphone')}</div><h2 class="et" style="font-size:19px">Sin avisos nuevos</h2><p class="small">Cuando la Sección publique uno, aparece aquí.</p></section>`;
    } else {
      const featImg = dest?.imagen || '/assets/fotos/restaurantera-equipo.webp';
      const feat = dest
        ? `<article class="card feature enter"><div class="fp"><img src="${escapeHtml(featImg)}" alt=""><span class="ai">Foto ilustrativa con IA</span></div><div class="fb">
          ${dest.nuevo ? `<div class="row-split"><span class="chip chip-warn"><span class="dot"></span>Nuevo</span>${dest.fecha ? `<span class="small muted">${escapeHtml(dest.fecha)}</span>` : ''}</div>` : ''}
          <h2 class="ft">${escapeHtml(dest.titulo || '')}</h2><p>${escapeHtml(dest.cuerpo || '')}</p></div></article>`
        : '';
      const older = ant.map((a) => `<li><strong>${escapeHtml(a.titulo || '')}</strong><span class="muted small">${escapeHtml(a.fecha || '')}</span><p>${escapeHtml(a.cuerpo || '')}</p></li>`).join('');
      main = `${feat}${older ? `<ul class="notice-list">${older}</ul>` : ''}`;
    }
  }
  const docs = (info.documentos || []).map((d) => `<li><a href="${escapeHtml(d.url || '#')}">${escapeHtml(d.titulo || d.title || 'Documento')}</a></li>`).join('');
  const waBlock = info.whatsapp
    ? `<section class="card wa-card enter" aria-labelledby="h-wa"><h2 class="card-title" id="h-wa" style="color:rgba(255,255,255,.72)">¿Dudas?</h2>
        <p>Escribe a la Sección por WhatsApp. Te respondemos en horario de oficina.</p>
        <a class="btn btn-block" style="background:#fff;color:var(--ink)" href="https://wa.me/${escapeHtml(String(info.whatsapp).replace(/\D/g, ''))}">${svg('wa', 'ico-sm')}Escribir por WhatsApp</a></section>`
    : '<section class="card enter"><p class="small muted">WhatsApp de la Sección por confirmar.</p></section>';
  return `<div class="wrap">
    <header class="page-head enter"><div><p class="eyebrow">Recursos de la Sección</p><h1 class="title" tabindex="-1">Información</h1></div>${tabNav}</header>
    <div class="info-layout">
      <div class="info-main">${main}</div>
      <aside class="info-side">
        <section class="card enter"><h2 class="card-title">${svg('file', 'ico-sm')}Documentos</h2>
        ${docs ? `<ul class="doc-list">${docs}</ul>` : '<p class="small muted">Sin documentos publicados.</p>'}</section>
        ${waBlock}
      </aside>
    </div>
  </div>`;
}

function montoDiff(p) {
  return p.esperadoServidor != null && Number(p.reportado) !== Number(p.esperadoServidor);
}

function renderRevisionDetail(p, state, lectura) {
  const esperado = p.esperadoServidor == null ? 'El servidor no dio una cuota.' : formatMxn(p.esperadoServidor);
  const diff = montoDiff(p);
  const draft = (state.drafts || {})[p.id] || {};
  const fechaValor = draft.fecha ?? p.fecha;
  const overrideValor = draft.override ?? '';
  const motivoValor = draft.motivo ?? '';
  const link = p.path
    ? `<button type="button" class="file-btn" data-comprobante-path="${escapeHtml(p.path)}"><span class="fi">${svg('file', 'ico-sm')}</span><span style="flex:1"><strong style="display:block">Comprobante</strong><span class="small muted">Descargar comprobante · enlace que vence en 2 minutos</span></span>${svg('download', 'ico-sm')}</button>`
    : '<p class="small muted">Sin archivo de comprobante.</p>';
  const propio = p.esPropio
    ? `<div class="lock">${svg('lock', 'ico-sm')}Eres socio de esta ficha. No puedes aprobar ni rechazar este pago; corresponde al otro firmante.</div>`
    : '';
  const consultaLock = lectura && !p.esPropio
    ? `<div class="lock">${svg('lock', 'ico-sm')}Tu cuenta solo puede consultar, no aprobar.</div>`
    : '';
  const detailError = (state.adminError && state.selId === p.id) ? `<p class="alert decide-inline-error" role="alert">${svg('alert', 'ico-sm')}${escapeHtml(state.adminError)}</p>` : '';
  const motivoObl = diff ? `<span class="chip chip-danger" style="height:22px;margin-left:6px">Obligatorio: el monto no coincide</span>` : '';
  const acciones = (!lectura && !p.esPropio)
    ? `<form class="portal-form decide-form" data-id="${escapeHtml(p.id)}" data-fecha="${escapeHtml(p.fecha)}" data-reportado="${escapeHtml(p.reportado)}" data-esperado="${escapeHtml(p.esperadoServidor ?? '')}">
        <div class="field" style="margin:16px 0 0"><label>Motivo ${motivoObl}</label><textarea class="input" name="motivo" rows="2" placeholder="Hace falta si el monto o la fecha cambian la cuota, y siempre para rechazar." style="padding:12px 14px;min-height:72px">${escapeHtml(motivoValor)}</textarea></div>
        <details class="disclosure"><summary class="dh">Corregir fecha o monto ${svg('down', 'ico-sm')}</summary>
          <label>Corregir fecha <input class="input" type="date" name="fecha" min="2026-01-01" max="${escapeHtml(state.hoy)}" value="${escapeHtml(fechaValor)}"></label>
          <label>Monto distinto, si hace falta <input class="input" name="override" inputmode="decimal" placeholder="dejar la cuota del servidor" value="${escapeHtml(overrideValor)}"></label>
        </details>
        ${detailError}
        <div class="decide">
          <button class="btn btn-ghost btn-lg" type="submit" name="decision" value="rechazar">Rechazar</button>
          <button class="btn btn-primary btn-lg" type="submit" name="decision" value="aprobar">${svg('check', 'ico-sm')}Aprobar</button>
        </div>
      </form>`
    : '';
  return `<section class="card detail enter" aria-labelledby="det-${escapeHtml(p.id)}">
    <div class="detail-head">${tileMarkup({ slug: p.slug, nombre: p.socioNombre, size: 'tile--md' })}
      <div><p class="eyebrow" style="margin-bottom:4px">Aviso de pago · membresía ${p.anio}</p><h2 class="dn" id="det-${escapeHtml(p.id)}">${escapeHtml(p.socioNombre)}</h2></div></div>
    ${p.horas24 ? `<p class="chip chip-warn">${svg('clock', 'ico-xs')}Lleva más de 24 horas</p>` : ''}
    <div class="compare">
      <div class="cb${diff ? ' is-diff' : ''}"><div class="ck">Reportó</div><div class="cv">${escapeHtml(formatMxn(p.reportado))}</div></div>
      <div class="cb"><div class="ck">Cuota del servidor</div><div class="cv">${escapeHtml(esperado)}</div></div>
    </div>
    <div class="facts">
      <div><div class="fk">Fecha del pago</div>
        <div class="fv fv-fecha-long">${escapeHtml(formatFecha(p.fecha))}</div>
        <div class="fv fv-fecha-short">${escapeHtml(formatFechaCorta(p.fecha))}</div></div>
      <div><div class="fk">Forma</div><div class="fv">${escapeHtml(METODO_LABEL[p.metodo] || p.metodo || '')}</div></div>
      <div><div class="fk">Tipo</div><div class="fv">${p.esSocioBase ? 'Renovación' : 'Membresía'}</div></div>
    </div>
    ${link}
    ${propio}
    ${acciones}
    ${consultaLock}
  </section>`;
}

function renderRevision(state) {
  const lectura = !state.puedeAprobar;
  const roles = state.roles || [];
  const title = staffRevisionLabel(roles) || 'Revisión';
  const intro = revisionQueueIntro(roles, lectura);
  const pendientes = state.pendientes || [];
  const selId = state.selId || pendientes[0]?.id;
  const late = pendientes.filter((p) => p.horas24).length;
  const diffN = pendientes.filter((p) => montoDiff(p)).length;
  if (!pendientes.length) {
    return `<div class="wrap">
      <header class="page-head enter"><div><p class="eyebrow">Pagos por revisar</p><h1 class="title" tabindex="-1">${escapeHtml(title)}</h1><p class="lead">${intro}</p></div></header>
      ${noticeBox(state.adminNote)}
      <section class="card empty enter"><div class="ei">${svg('check')}</div><h2 class="et">Todo al día</h2><p>No hay pagos por revisar. Te avisaremos aquí cuando llegue uno nuevo.</p></section>
    </div>`;
  }
  const list = pendientes.map((p, i) => {
    const sel = p.id === selId;
    const diff = montoDiff(p);
    return `<button type="button" class="q-item${sel ? ' is-sel' : ''}" role="listitem" data-queue-id="${escapeHtml(p.id)}" style="--o:${i + 1}"${sel ? ' aria-current="true"' : ''}>
      ${tileMarkup({ slug: p.slug, nombre: p.socioNombre, size: 'tile--sm' })}
      <div><div class="qn">${escapeHtml(p.socioNombre)}</div><div class="qm text-nowrap">Membresía ${p.anio} · ${escapeHtml(formatFechaCorta(p.fecha))}</div></div>
      <div class="qa">
        ${diff ? '<span class="chip chip-danger">No coincide</span>' : ''}
        ${p.horas24 ? `<span class="chip chip-warn">${svg('clock', 'ico-xs')}+24 h</span>` : ''}
        ${p.esPropio ? '<span class="chip chip-plain">Tu ficha</span>' : ''}
      </div>
    </button>`;
  }).join('');
  const detail = pendientes.find((p) => p.id === selId);
  const detailHtml = detail ? renderRevisionDetail(detail, state, lectura) : '';
  return `<div class="wrap">
    <header class="page-head enter"><div><p class="eyebrow">Pagos por revisar</p><h1 class="title" tabindex="-1">${escapeHtml(title)}</h1><p class="lead">${intro}</p></div></header>
    ${noticeBox(state.adminNote)}
    <div class="kpis enter" style="--i:1">
      <div class="card kpi"><div class="kv">${pendientes.length}</div><div class="kl">por revisar</div></div>
      <div class="card kpi${late ? ' is-late' : ''}"><div class="kv">${late}</div><div class="kl">lleva más de 24 horas</div></div>
      <div class="card kpi"><div class="kv">${diffN}</div><div class="kl">no coincide con la cuota</div></div>
    </div>
    <div class="md">
      <div class="q-list enter" style="--i:2" role="list">${list}</div>
      ${detailHtml}
    </div>
  </div>`;
}

function renderPortalRoleSelect(contact, state) {
  const uid = contact.auth_user_id;
  if (!uid) return '';
  const roles = portalRolesList(contact);
  if (portalTierRoleLocked(roles)) {
    const label = roles.includes('presidente') ? 'Presidencia' : 'Tesorería';
    return `<span class="chip chip-plain" title="Este rol se asigna por administración">${escapeHtml(label)}</span>`;
  }
  const tier = portalTierFromRoles(roles);
  if (!puedeCambiarRolesPortal(state.roles || [])) {
    const label = tier === 'mesa_directiva' ? 'Mesa directiva' : 'Socio';
    return `<span class="chip chip-plain" title="Solo la presidencia cambia los roles del portal.">${escapeHtml(label)}</span>`;
  }
  const disabled = uid === state.userId || state.busy;
  return `<label class="portal-role-field">
    <span class="sl">Rol en el portal</span>
    <select class="input portal-role-select" data-change-portal-role="${escapeHtml(uid)}" data-tier-current="${escapeHtml(tier)}"${disabled ? ' disabled' : ''} aria-label="Rol en el portal">
      <option value="socio"${tier === 'socio' ? ' selected' : ''}>Socio</option>
      <option value="mesa_directiva"${tier === 'mesa_directiva' ? ' selected' : ''}>Mesa directiva</option>
    </select>
  </label>`;
}

function renderAdminContactoRow(c, sid, state) {
  const estado = contactoEstadoLabel(c.estado);
  const chipClass = c.estado === 'activo' ? 'chip-ok' : c.estado === 'invitado' ? 'chip-warn' : 'chip-plain';
  const faltaTel = !c.telefono ? `<span class="muted small warn-text">Falta teléfono</span>` : '';
  const canInvite = c.estado === 'sin_invitar' && c.telefono && c.email;
  const inviteBtn = canInvite
    ? `<button type="button" class="btn btn-ghost" data-invite-contacto="${escapeHtml(c.contacto_id)}">Invitar</button>`
    : '';
  const removeBtn = c.auth_user_id
    ? `<button type="button" class="btn btn-text" data-remove-usuario="${escapeHtml(sid)}|${escapeHtml(c.auth_user_id)}">Quitar</button>`
    : '';
  const phoneRow = c.telefono ? renderPhoneRowAdmin({ telefono: c.telefono }) : '';
  const roleUi = c.auth_user_id ? renderPortalRoleSelect(c, state) : '';
  return `<div class="contacto-admin-block">
    <div class="set-row" style="flex-wrap:wrap;gap:8px;align-items:flex-start">
    <div style="flex:1;min-width:200px">
      <div class="sv">Miembro #${escapeHtml(String(c.posicion || ''))} · ${escapeHtml(c.nombre || c.email || '')}</div>
      <div class="muted small">${escapeHtml(c.email || '')}</div>
      <div class="chip-row" style="margin-top:6px;flex-wrap:wrap;gap:6px">
        <span class="chip ${chipClass}">${escapeHtml(estado)}</span>
        ${faltaTel}
      </div>
    </div>
    ${roleUi}
    <div class="btn-row" style="display:flex;flex-wrap:wrap;gap:8px">${inviteBtn}${removeBtn}</div>
    </div>
    ${phoneRow}
  </div>`;
}

function renderPhoneRowAdmin(u) {
  const e164 = u.telefono || '';
  const wa = waMeUrl(e164);
  const display = e164 ? formatPhoneDisplay(e164) : '';
  if (!e164) return '';
  return `<div class="set-row phone-admin-row">
    <span class="si">${svg('phone', 'ico-sm')}</span>
    <div><div class="sl">Teléfono (WhatsApp)</div><div class="sv">${escapeHtml(display)}</div></div>
    <div class="phone-admin-actions">
      <button type="button" class="btn btn-text" data-copy-phone="${escapeHtml(e164)}">Copiar</button>
      ${wa ? `<a class="btn btn-text" href="${escapeHtml(wa)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>` : ''}
    </div>
  </div>`;
}

function renderPhoneGate(state) {
  if (!state.phoneGate || hasStoredPhone(state.perfil)) return '';
  return `<div class="scrim phone-gate-scrim" role="presentation"></div>
  <section class="drawer phone-gate anim" role="dialog" aria-modal="true" aria-labelledby="phone-gate-t">
    <div class="drawer-head"><h2 class="dt" id="phone-gate-t">Agrega tu WhatsApp</h2></div>
    <div class="drawer-body">
      <p>Antes de continuar, indícanos el celular con el que usas WhatsApp. La Sección lo usa para agregarte al grupo de socios.</p>
      ${alertBox(state.phoneGateError)}
      <form id="phone-required-form" class="portal-form" novalidate>
        <div class="field">
          <label for="phone-gate-input">Teléfono (WhatsApp)</label>
          <input class="input" id="phone-gate-input" name="telefono" type="tel" inputmode="numeric" autocomplete="tel" required placeholder="10 dígitos" maxlength="20">
          <span class="hint">Lo usamos para agregarte al grupo de WhatsApp de la Sección.</span>
        </div>
        <button class="btn btn-cta btn-lg btn-block" type="submit"${state.busy ? ' disabled' : ''}>Guardar y continuar</button>
      </form>
    </div>
  </section>`;
}

function phoneFieldMarkup({ telefono, inputId = 'telefono', formId = 'phone-form', open = false }) {
  const display = telefono ? formatPhoneDisplay(telefono) : '';
  const national = String(telefono || '').match(/^\+52(\d{10})$/)?.[1] || '';
  return `<div class="set-row${open ? ' is-open' : ''}"><span class="si">${svg('phone', 'ico-sm')}</span><div>
      <div class="sl">Teléfono (WhatsApp)</div>
      <div class="sv${telefono ? '' : ' muted'}" style="font-weight:500">${escapeHtml(display || 'Sin teléfono')}</div>
      <p class="hint">Lo usamos para agregarte al grupo de WhatsApp de la Sección.</p>
    </div><button type="button" class="act btn-text" data-toggle-phone>${telefono ? 'Editar' : 'Agregar'} ${svg('chevron', 'ico-xs')}</button>
    <div class="expand"><form id="${formId}" class="portal-form" novalidate>
      <label for="${inputId}">Teléfono (WhatsApp)</label>
      <input class="input" id="${inputId}" name="telefono" type="tel" inputmode="numeric" autocomplete="tel" required value="${escapeHtml(national)}" placeholder="10 dígitos">
      <span class="hint">Lo usamos para agregarte al grupo de WhatsApp de la Sección.</span>
      <button class="btn btn-ghost" type="submit">Guardar teléfono</button>
    </form></div></div>`;
}

function renderCuentaSheet(state) {
  const socio = socioPrincipal(state);
  const roles = state.roles || [];
  const chip = roleChipLabel(roles) || '';
  const perfiles = state.perfil || state.perfiles || {};
  const telefono = perfiles.telefono || perfiles.phone || '';
  const usuarios = state.usuariosRestaurante || [];
  const count = usuarios.length;
  const userRows = usuarios.map((u) => {
    const esUsted = u.email === state.userEmail;
    return `<div class="set-row"><span class="avatar" style="background:#0B4A85">${escapeHtml((u.email || 'U').slice(0, 1).toUpperCase())}</span><div><div class="sv">${escapeHtml(u.email || '')}</div><div class="sl">${esUsted ? 'Tú' : 'Usuario'}</div></div></div>`;
  }).join('');
  const slotFree = count < 2
    ? `<div class="set-row slot-free"><span class="avatar muted">+</span><div><div class="sv">Lugar disponible</div><div class="sl">La Sección envía la invitación</div></div></div>`
    : '';
  const usersBlock = showSocio(state) && socio
    ? `<p class="set-group-title">Usuarios del restaurante <span class="chip chip-plain">${count} de 2</span></p>
      <div class="set-group">${userRows}${slotFree}<p class="small muted">Cada restaurante puede tener hasta 2 usuarios. Para cambiar uno, escribe a la Sección.</p></div>`
    : '';
  const adminRosterHint = roles.includes('presidente')
    ? 'Hasta 2 usuarios por ficha. Invita desde el roster; cambia el rol del portal con confirmación.'
    : 'Hasta 2 usuarios por ficha. Invita desde el roster. Solo la presidencia cambia los roles del portal.';
  const adminList = canManageUsuarios(roles)
    ? `<p class="set-group-title">Usuarios por restaurante (mesa directiva)</p>
      <p class="hint">${adminRosterHint}</p>
      ${(state.restaurantesUsuarios || []).map((r) => {
    const sid = r.socio_id || r.id;
    const contactos = Array.isArray(r.contactos) ? r.contactos : [];
    const linked = contactos.filter((c) => c.auth_user_id).length;
    const rows = contactos.length
      ? contactos.map((c) => renderAdminContactoRow(c, sid, state)).join('')
      : `<p class="small muted">Sin contactos en el roster. Usa el script de importación.</p>`;
    return `<div class="set-group" style="margin-bottom:12px"><p class="small"><strong>${escapeHtml(r.nombre || '')}</strong> · ${linked} de 2 usuarios vinculados</p>${rows}</div>`;
  }).join('')}${alertBox(state.cuentaError)}${noticeBox(state.cuentaNote)}`
    : `${alertBox(state.cuentaError)}${noticeBox(state.cuentaNote)}`;
  return `<div class="scrim anim" data-sheet-close></div>
  <section class="drawer anim" role="dialog" aria-modal="true" aria-labelledby="cuenta-t">
    <div class="grabber"></div>
    <div class="drawer-head"><h2 class="dt" id="cuenta-t">Tu cuenta</h2><button type="button" class="icon-btn" data-sheet-close aria-label="Cerrar">${svg('close')}</button></div>
    <div class="drawer-body">
      <div class="acct-id">${tileMarkup({ slug: socio?.slug, nombre: socio?.nombre, size: 'tile--md', version: socio?.logoVersion })}
        <div><div class="n">${escapeHtml(socio?.nombre || state.userEmail || '')}</div><div class="e">${escapeHtml(chip)}</div></div></div>
      <p class="set-group-title">Datos de acceso</p>
      <div class="set-group">
        <div class="set-row"><span class="si">${svg('mail', 'ico-sm')}</span><div><div class="sl">Correo</div><div class="sv">${escapeHtml(state.userEmail || '')}</div><p class="hint">Para cambiarlo, escribe a la Sección.</p></div></div>
        ${phoneFieldMarkup({ telefono, open: state.phoneOpen })}
        <div class="set-row${state.passwordOpen ? ' is-open' : ''}">
          <span class="si">${svg('lock', 'ico-sm')}</span>
          <div><div class="sl">Contraseña · opcional</div><div class="sv">Entra con el código del correo</div></div>
          <button type="button" class="act btn-text" data-toggle-password aria-expanded="${state.passwordOpen ? 'true' : 'false'}">${state.passwordOpen ? 'Cerrar' : 'Cambiar'} ${svg('chevron', 'ico-xs')}</button>
          <div class="expand">
            <p class="small">${escapeHtml(PASSWORD_REQUIREMENTS_HINT)}</p>
            <form id="password-form" class="portal-form" novalidate>
              <label for="password">Nueva contraseña</label>
              <input class="input" id="password" name="password" type="password" autocomplete="new-password" minlength="10" required>
              <p id="password-msg" class="small muted" role="status"></p>
              <button class="btn btn-ghost" type="submit">Guardar contraseña</button>
            </form>
          </div>
        </div>
      </div>
      ${usersBlock}
      ${adminList}
      <button type="button" class="btn btn-ghost signout" id="sign-out">${svg('logout', 'ico-sm')}Cerrar sesión</button>
    </div>
  </section>`;
}

function renderMainSection(state, route) {
  const section = route.section || 'inicio';
  if (section === 'cuotas') return renderCuotasPage(state, { inlineForm: false });
  if (section === 'calendario') return renderCalendario(state);
  if (section === 'informacion') return renderInformacion(state);
  if (section === 'revision') return renderRevision(state);
  if (section === 'inicio') return renderInicio(state);
  return renderInicio(state);
}

function renderLegacyApp(state) {
  const roles = (state.roles || []).map((r) => ({
    socio: 'Socio',
    tesorero: 'Tesorero',
    presidente: 'Presidencia',
    admin_lectura: 'Consulta',
  }[r] || r)).join(' · ');
  const socioBlock = showSocio(state) ? renderCuotasPage(state, { inlineForm: true }) : '';
  const adminBlock = state.staff ? renderRevision(state) : '';
  const empty = !socioBlock && !adminBlock
    ? `<section class="card empty"><p>Tu usuario todavía no tiene un rol. Pide a la Sección que te lo asigne.</p></section>`
    : '';
  const password = `<section class="card enter"><h2 class="card-title">Contraseña, si quieres</h2>
    <p>El código de correo sigue siendo la entrada. Si quieres, puedes agregar una contraseña: ${escapeHtml(PASSWORD_REQUIREMENTS_HINT.toLowerCase())}</p>
    <form id="password-form" class="portal-form" novalidate>
      <label for="password">Nueva contraseña</label>
      <input class="input" id="password" name="password" type="password" autocomplete="new-password" minlength="10" required>
      <p id="password-msg" class="notice" role="status"></p>
      <button class="btn btn-ghost" type="submit">Guardar contraseña</button>
    </form></section>`;
  return `<body class="app" data-page="legacy">
    <div class="portal-bar" style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:var(--surface-2)">
      <p>Sesión de <strong>${escapeHtml(state.userEmail || '')}</strong>${roles ? ` · ${escapeHtml(roles)}` : ''}</p>
      <button type="button" class="btn btn-ghost" id="sign-out">Cerrar sesión</button>
    </div>
    <main class="main" id="contenido">${socioBlock}${adminBlock}${password}${empty}</main>
  </body>`;
}

function renderApp(state) {
  const route = routeOf(state) || DEFAULT_ROUTE;
  const page = route.section || 'inicio';
  const navPage = activeNavSection(state, route);
  const overHero = page === 'inicio' && !route.sheet;
  const sheets = [];
  if (route.sheet === 'reportar' && showSocio(state)) sheets.push(renderReportarSheet(state));
  if (route.sheet === 'cuenta') sheets.push(renderCuentaSheet(state));
  const sheetAttr = route.sheet ? ` data-sheet="${escapeHtml(route.sheet)}"` : '';
  return `<body class="app" data-page="${escapeHtml(page)}"${sheetAttr}${overHero ? ' data-topbar="over"' : ''}>
    ${shellSidebar(state, navPage)}
    ${shellTopbar(state, navPage, overHero)}
    <main class="main" id="contenido">${renderMainSection(state, route)}</main>
    ${shellTabbar(state, navPage)}
    ${sheets.join('')}
    ${renderPhoneGate(state)}
    ${portalChrome(state)}
  </body>`;
}

export function renderPortal(state) {
  if (state.screen === 'loading') return renderLoading();
  if (state.screen === 'load-error') return renderLoadError(state);
  if (state.screen === 'code') return renderCode(state);
  if (state.screen !== 'app') return renderLogin(state);
  if (!state.route) return renderLegacyApp(state);
  return renderApp(state);
}

export function textoEsperado(preview) {
  if (!preview) return 'Elige la fecha';
  if (preview.error) return preview.error;
  if (preview.monto == null) return 'Consultando la cuota…';
  return formatMxn(preview.monto);
}