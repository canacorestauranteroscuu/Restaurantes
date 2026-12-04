// Shell de los mocks: barra lateral, barra superior, pestañas, hoja de cuenta y selector de rol.
// SOLO maqueta. En el PR real esto vive en app.mjs/view.mjs (ver spec.md).
const I = {
  inicio:'<path d="M3.5 10.5 12 3.5l8.5 7V19a1.5 1.5 0 0 1-1.5 1.5h-4.5v-6h-5v6H5A1.5 1.5 0 0 1 3.5 19z"/>',
  cuotas:'<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9.5h18M7 15h4"/>',
  calendario:'<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.2" fill="currentColor" stroke="none"/>',
  info:'<path d="M5 4.5h11.5a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h11.5M9 8.5h6M9 12h4"/>',
  revision:'<path d="M12 3.2 19.5 6v5.6c0 4.4-3.1 8.2-7.5 9.2-4.4-1-7.5-4.8-7.5-9.2V6z"/><path d="m8.8 12 2.3 2.3 4.3-4.6"/>',
  gear:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  pin:'<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  ext:'<path d="M14 4h6v6M20 4l-9 9M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  upload:'<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  download:'<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M4 17v1.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V17"/>',
  file:'<path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3.5V8h4.5"/>',
  mail:'<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m4 7 8 6 8-6"/>',
  phone:'<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  lock:'<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  users:'<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
  logout:'<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 16l-4-4 4-4M6 12h10"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  chevronL:'<path d="m15 6-6 6 6 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  megaphone:'<path d="M4 10v4a1 1 0 0 0 1 1h2l6 4V5L7 9H5a1 1 0 0 0-1 1zM17 9a4 4 0 0 1 0 6"/>',
  store:'<path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12v8h13v-8"/>',
  wa:'<path d="M4 20l1.2-3.6A8 8 0 1 1 8 19z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1a3.5 3.5 0 0 1-2-2l1-1-1-2z"/>',
  alert:'<circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5M12 16v.01"/>',
  info2:'<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.01"/>',
  refresh:'<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4"/>',
  inbox:'<path d="M3.5 13.5 6 5h12l2.5 8.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19z"/><path d="M3.5 13.5H8l1.5 2.5h5l1.5-2.5h4.5"/>',
  utensils:'<path d="M7 3v7a2 2 0 0 0 2 2M11 3v7a2 2 0 0 1-2 2v9M17 3c-1.7 0-3 2-3 5v5h3v8"/>',
};
const svg = (n, cls='') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n]||''}</svg>`;
window.svg = svg;

const P = new URLSearchParams(location.search);
const ROL = P.get('rol') || document.body.dataset.rol || 'socio';
document.body.dataset.rol = ROL;
if (P.has('shot')) document.body.classList.add('is-shot');

const ROLES = {
  socio:      { chip:'Socio', revision:null },
  tesorero:   { chip:'Tesorería · Socio', revision:'Tesorería' },
  presidente: { chip:'Presidencia · Socio', revision:'Presidencia' },
  consulta:   { chip:'Consulta', revision:'Consulta' },
};
const R = ROLES[ROL] || ROLES.socio;
const RESTAURANTE = ROL==='consulta' ? { nombre:'Sección Restauranteros', logo:'assets/canaco-tile.svg', slug:'' } : { nombre:'El Norteñito Chihuahua', logo:'assets/logos/el-nortenito-chihuahua.webp', slug:'el-nortenito-chihuahua' };
window.RESTAURANTE = RESTAURANTE;
const q = (extra='') => { const u = new URLSearchParams(); u.set('rol', ROL); if (P.has('shot')) u.set('shot','1'); return '?' + u.toString() + extra; };
window.q = q;

// 1) quitar lo que el rol no ve
for (const el of [...document.querySelectorAll('[data-solo]')]) {
  const ok = el.dataset.solo.split(/\s+/).includes(ROL);
  if (ok) el.removeAttribute('data-solo'); else el.remove();
}
// 2) íconos
for (const el of document.querySelectorAll('i[data-i]')) el.outerHTML = svg(el.dataset.i, el.className);

const page = document.body.dataset.page;
const NAV = [
  { id:'inicio', label:'Inicio', href:'inicio.html', icon:'inicio' },
  { id:'cuotas', label:'Cuotas', href:'cuotas.html', icon:'cuotas' },
  { id:'calendario', label:'Calendario', href:'calendario.html', icon:'calendario' },
  { id:'informacion', label:'Información', href:'informacion.html', icon:'info' },
];
if (ROL==='consulta') NAV.splice(1,1);
if (R.revision) NAV.push({ id:'revision', label:R.revision, href:'presidencia.html', icon:'revision', badge:3 });

if (document.body.classList.contains('app')) {
  const tile = (cls) => `<span class="tile ${cls}"><img src="${RESTAURANTE.logo}" alt=""></span>`;
  const side = document.createElement('aside');
  side.className = 'sidebar';
  side.setAttribute('aria-label','Menú del portal');
  side.innerHTML = `
    <div class="sb-brand"><span class="brand-mark">CANACO</span><span class="t"><strong>Portal de socios</strong>Sección Restauranteros</span></div>
    <div class="sb-ident">${tile('tile--md')}<div><div class="n">${RESTAURANTE.nombre}</div><div class="r">${R.chip}</div></div></div>
    <nav class="sb-nav">
      ${NAV.filter(n=>n.id!=='revision').map(n=>`<a class="sb-link ${n.id===page?'is-active':''}" href="${n.href}${q()}" ${n.id===page?'aria-current="page"':''}>${svg(n.icon)}${n.label}</a>`).join('')}
      ${R.revision ? `<div class="sb-label">Mesa directiva</div>` + NAV.filter(n=>n.id==='revision').map(n=>`<a class="sb-link ${n.id===page?'is-active':''}" href="${n.href}${q()}">${svg(n.icon)}${n.label}<span class="badge">${n.badge}</span></a>`).join('') : ''}
    </nav>
    <div class="sb-foot"><span class="e">socio@ejemplo.com</span><a class="icon-btn" href="${location.pathname.split('/').pop()}${q('&cuenta=1')}" aria-label="Configuración de la cuenta" data-gear>${svg('gear')}</a></div>`;
  document.body.prepend(side);

  const top = document.createElement('header');
  top.className = 'topbar' + (document.body.dataset.topbar === 'over' ? ' is-over' : '');
  const cur = NAV.find(n=>n.id===page);
  top.innerHTML = document.body.dataset.topbar === 'over'
    ? `<span class="brand-mark">CANACO</span><span class="tb-title" style="font-size:14px;font-weight:600">Portal de socios</span><a class="icon-btn" href="${location.pathname.split('/').pop()}${q('&cuenta=1')}" aria-label="Configuración de la cuenta">${svg('gear')}</a>`
    : `${tile('tile--xs')}<span class="tb-title">${RESTAURANTE.nombre}<span class="tb-sub">${R.chip}</span></span><a class="icon-btn" href="${location.pathname.split('/').pop()}${q('&cuenta=1')}" aria-label="Configuración de la cuenta">${svg('gear')}</a>`;
  document.body.prepend(top);

  const tabs = document.createElement('nav');
  tabs.className = 'tabbar';
  tabs.setAttribute('aria-label','Secciones');
  tabs.innerHTML = NAV.map(n=>`<a class="tab ${n.id===page?'is-active':''}" href="${n.href}${q()}" ${n.id===page?'aria-current="page"':''}><span class="pill">${svg(n.icon)}</span>${n.label}${n.badge?`<span class="badge">${n.badge}</span>`:''}</a>`).join('');
  document.body.append(tabs);
}

// 3) hoja de cuenta (engrane)
function cuentaSheet() {
  const dos = `
    <div class="set-row"><span class="avatar" style="background:#0B4A85">S</span><div><div class="sv">socio@ejemplo.com</div><div class="sl">Usted</div></div></div>
    <div class="set-row"><span class="avatar" style="background:#C4622D">G</span><div><div class="sv">gerencia@ejemplo.com</div><div class="sl">Segundo usuario</div></div></div>`;
  return `<div class="scrim anim"></div>
  <section class="drawer anim" role="dialog" aria-modal="true" aria-labelledby="cuenta-t">
    <div class="grabber"></div>
    <div class="drawer-head"><h2 class="dt" id="cuenta-t">Su cuenta</h2><a class="icon-btn" href="${location.pathname.split('/').pop()}${q()}" aria-label="Cerrar">${svg('close')}</a></div>
    <div class="drawer-body">
      <div class="acct-id"><span class="tile tile--md"><img src="${RESTAURANTE.logo}" alt=""></span><div><div class="n">${RESTAURANTE.nombre}</div><div class="e">${R.chip}</div></div></div>
      <p class="set-group-title">Datos de acceso</p>
      <div class="set-group">
        <div class="set-row"><span class="si">${svg('mail','ico-sm')}</span><div><div class="sl">Correo</div><div class="sv">socio@ejemplo.com</div></div><span class="act">Cambiar ${svg('chevron','ico-xs')}</span></div>
        <div class="set-row"><span class="si">${svg('phone','ico-sm')}</span><div><div class="sl">Teléfono</div><div class="sv muted" style="font-weight:500">Sin teléfono</div></div><span class="act">Agregar ${svg('chevron','ico-xs')}</span></div>
        <div class="set-row is-open"><span class="si">${svg('lock','ico-sm')}</span><div><div class="sl">Contraseña · opcional</div><div class="sv">Entra con el código del correo</div></div><span class="act">${svg('down','ico-xs')}</span>
          <div class="expand">
            <div class="field" style="margin-bottom:8px"><label for="pw">Nueva contraseña</label><input class="input" id="pw" type="password" value="••••••••••••" autocomplete="new-password"><span class="hint">Mínimo 10 caracteres, con mayúscula, minúscula, dígito y símbolo.</span></div>
            <button class="btn btn-ghost btn-block" type="button">Guardar contraseña</button>
          </div>
        </div>
      </div>
      <div class="row-split" style="margin:0 4px 8px"><p class="set-group-title" style="margin:0">Usuarios del restaurante</p><span class="chip chip-plain">2 de 2</span></div>
      <div class="set-group">${dos}</div>
      <p class="small muted" style="margin:-8px 4px 22px">Cada restaurante puede tener hasta 2 usuarios. Para cambiar uno, escriba a la Sección.</p>
      <button class="signout" type="button">${svg('logout','ico-sm')}Cerrar sesión</button>
    </div>
  </section>`;
}
if (P.has('cuenta')) document.body.insertAdjacentHTML('beforeend', cuentaSheet());

// 4) selector de rol (solo maqueta)
if (document.body.classList.contains('app')) {
  const roles = ['socio','tesorero','presidente','consulta'];
  const nm = { socio:'Socio', tesorero:'Tesorero', presidente:'Presidente', consulta:'Consulta' };
  const sw = document.createElement('div');
  sw.className = 'mock-roles';
  const extra = [...P.entries()].filter(([k])=>!['rol','shot'].includes(k)).map(([k,v])=>`&${k}=${v}`).join('');
  sw.innerHTML = `<span>Ver como</span>` + roles.map(r=>`<a class="${r===ROL?'on':''}" href="?rol=${r}${extra}">${nm[r]}</a>`).join('');
  document.body.append(sw);
}
