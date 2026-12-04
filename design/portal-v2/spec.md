# Portal de socios v2 · especificación de diseño para Ada

**Qué es:** el rediseño de `https://sercanaco.com/portal/`. Se reorganiza y se cambia lo visual; **no se quita ninguna función** de `site/assets/portal/` (revisado en `main` @ `17f3b16b`). Lo único nuevo es lo que pidió Louie: menú por secciones, engrane de cuenta, Calendario e Información (que hoy **no existen en el código**; ver §11).

**Estado:** maqueta para que Louie la apruebe. **No construir hasta su OK.**

- Maquetas HTML/CSS: `/workspace/canaco-portal-mocks/*.html` (servir la carpeta y abrir con `?rol=socio|tesorero|presidente|consulta`; hay selector «Ver como» abajo al centro).
- Capturas: `capturas/NN-nombre-390.png` (390×844 DPR 3) y `-1440.png`; hojas de contacto `resumen-390.png` y `resumen-1440.png`.
- CSS de referencia: `assets/portal-v2.css` (tokens y componentes listos para copiar a `site/assets/portal.css`).
- `assets/shell.js` es **solo de la maqueta** (inyecta el menú y el selector de rol). En el PR, el shell lo pinta `view.mjs`.
- Todos los datos son de ejemplo: correos `@ejemplo.com`, montos, fechas y eventos inventados. Los logos y nombres de restaurantes son públicos del directorio.

---

## 1. Navegación

### Decisión
- **Escritorio (≥1024 px): barra lateral fija a la izquierda** (272 px, navy `#071B33`).
  - Arriba: marca CANACO + «Portal de socios».
  - Debajo, la **identidad del socio**: el logo real de su restaurante (56 px), el nombre y el rol.
  - Luego, las secciones. «Mesa directiva» va separada, con contador.
  - Abajo: el correo y el **engrane**.
  - **Por qué lateral y no arriba:**
    - Son de 4 a 5 secciones y una depende del rol. La lateral las acomoda sin que el menú cambie de ancho.
    - Deja siempre visible el logo del restaurante, que es como los socios se reconocen.
    - Se distingue a primera vista del sitio público (que usa menú arriba), así que se siente como «entré a mi portal» y no como otra página.
    - Hay espacio para crecer (proveedores, bitácora) sin rediseñar.
- **Móvil y tableta (<1024 px):**
  - **Barra de pestañas abajo** con 4 secciones para el socio y 5 para la mesa directiva.
  - **Barra superior** con el logo del restaurante (32 px), el nombre, el rol y el **engrane** a la derecha.
  - En Inicio, la barra superior es transparente sobre la foto.
  - El engrane no ocupa una pestaña: es configuración, no un lugar al que se va seguido.
- El portal **ya no monta** `mountSiteHeader('portal')` ni `mountSiteFooter()`: tiene su propio shell. La liga a sercanaco.com queda en la hoja de cuenta y en el login. Esto lo confirma Louie (§11).

### Secciones y rutas (hash, vanilla)
| Pestaña | Ruta | Título de página | Quién la ve |
|---|---|---|---|
| Inicio | `#/inicio` (por defecto) | Nombre del restaurante en el hero | todos con sesión |
| Cuotas | `#/cuotas` | Cuotas | quien tiene ficha (`showSocio` de hoy) |
| ↳ Reportar pago (hoja) | `#/cuotas/reportar` | Reportar pago | igual que Cuotas |
| Calendario | `#/calendario` (`?ver=anteriores`) | Calendario | todos |
| Información | `#/informacion` · `#/informacion/requisitos` · `#/informacion/proveedores` | Información | todos |
| Presidencia / Tesorería / Consulta | `#/revision` | según el rol (ver §3) | `state.staff` |
| Engrane (hoja) | `#/cuenta` | Su cuenta | todos |

- **Login fuera del hash.** `state.screen` sigue igual: `loading`, `login`, `code`, `load-error` y `app`. El deep link de PR #11 (`?paso=codigo&email=…`) no cambia: muestra el código con `codePrompt:'invite'` y después `replaceState` limpia la URL.
- **Al entrar:** si el hash no existe o el rol no puede verlo, se usa `#/inicio`. Por ejemplo, un socio que abre `#/revision`.
- **Hojas (`#/cuotas/reportar`, `#/cuenta`):**
  - Se pintan **encima** de la sección anterior. Si se entra directo, van sobre Inicio o Cuotas.
  - Se cierran con la ×, Esc, un toque en el fondo o el botón Atrás.
  - Al cerrar se vuelve con `history.back()` si la hoja se abrió desde el portal, y si no con `location.hash = '#/cuotas'` (o la ruta previa).
- **Implementación sugerida en `app.mjs`:**
  - `state.route = parseHash(location.hash)` y `window.addEventListener('hashchange', () => { state.route = parseHash(location.hash); paint(); })`.
  - `paint()` sigue igual: `captureDecideDrafts` y luego `renderPortal(state)`.
  - Los listeners delegados `submit`, `click` y `change` en `root` no cambian.
- **Foco al cambiar de ruta:** al `<h1>` de la página (`tabindex="-1"`). Así el lector de pantalla anuncia la sección.

---

## 2. Qué hay en cada sección y de qué módulo sale

| Sección | Contenido | Viene de (código actual) |
|---|---|---|
| **Entrar** | Correo, «Enviar código», «Ya tengo un código» | `renderLogin`, `#login-form`, `#have-code`, `api.sendCode` |
| **Código** | 6 casillas, «Entrar», «Reenviar código» con espera de 60 s, «Usar otro correo». Variante de invitación: «Ingrese su código». | `renderCode`, `#code-form`, `#resend`, `#change-email`, `startTimer`, `RESEND_SECONDS`, `api.verifyCode`, `mapAuthError` |
| **Inicio** | Hero con foto, logo, saludo, nombre y rol. Tarjetas: **Membresía del año** (Pagado / En revisión / Por pagar), el año siguiente en una línea, **Próximo evento**, **Último aviso** y **Su ficha en el directorio**. Mesa directiva: tarjeta navy **Pagos por revisar** con el número y cuántos llevan +24 h. | `membresias`, `renovaciones`, `socios`, `pendientes.length`, `horas24`. Evento y aviso: **sin fuente hoy** (§11). |
| **Cuotas** | Tarjetas por año: el año actual y el siguiente, como hoy (`years = [year, year+1]`). Nota «Socio base» si aplica. Lista **Avisos de pago** con estado, motivo de rechazo, fecha, forma y monto. Botón terracota **Reportar pago**. | `renderSocio` (fichas, `portal-years`, `portal-history`), `ESTADO`, `formatFecha`, `formatMxn`, `esSocioBase` |
| **Reportar pago** (hoja) | Restaurante (fijo si solo hay uno; `select` si hay más), fecha, año (segmentado con `aniosPermitidos`), monto con «$», forma (Transferencia / Efectivo / Otra), comprobante (JPG, PNG o PDF hasta 10 MB) y la caja navy **«Cuota que confirma el servidor»**. Botón **Enviar aviso de pago**. | `#pago-form` completo, `refreshPreview`, `syncAnioOptions`, `textoEsperado`, `api.previewMonto`, `api.reportarPago`, `validate*`. Mantener los ids `socio`, `fecha`, `anio`, `monto`, `metodo`, `comprobante` y `esperado`. |
| **Calendario** | Mes con puntos en los días con evento, lista Próximos / Anteriores, bloque de fecha, tipo (Junta mensual / Convivio), hora y lugar. En los anteriores va la liga «Minuta» (la «bitácora» que promete la página pública). | **Nuevo**, sin fuente (§11) |
| **Información** | Pestañas **Avisos** (destacado con foto y anteriores), **Requisitos** y **Proveedores**. Columna con Documentos y «¿Dudas?» por WhatsApp. | **Nuevo**, sin fuente (§11) |
| **Presidencia / Tesorería / Consulta** | 3 cifras: por revisar, +24 h y no coincide con la cuota. **Lista + detalle** en escritorio; en móvil, el detalle se abre bajo el renglón elegido. El detalle muestra Reportó contra Cuota del servidor (terracota si no coinciden), fecha, forma, tipo, **Comprobante** (descarga firmada) y **Motivo**, que aparece abierto y marcado «Obligatorio» cuando el monto no coincide. «Corregir fecha o monto» va plegado. Botones **Rechazar** y **Aprobar**. Ficha propia: candado «Usted es socio de esta ficha…». Consulta: candado «Su usuario puede consultar, no aprobar». | `renderAdmin`, `.decide-form` (`fecha`, `override`, `motivo`, `data-*`), `captureDecideDrafts`, `motivoNecesario`, `api.aprobar`, `api.rechazar`, `api.comprobanteFirmado`, `data-comprobante-path`, `esPropio`, `horas24`, `esperadoServidor`, `puedeAprobar` |
| **Su cuenta** (engrane) | Logo, nombre y rol. **Datos de acceso:** Correo (Cambiar), Teléfono (Agregar) y Contraseña opcional (se despliega; es el formulario actual). **Usuarios del restaurante «2 de 2».** **Cerrar sesión.** | `renderProfile`, `#password-form`, `api.setPassword`, `validatePassword`, `#sign-out`, `api.signOut`, `userEmail`, `roles`. Correo, teléfono y usuarios: **nuevo** (§11) |
| **Estados** | Cargando (skeleton de Inicio), error («No se pudo abrir el portal» + **Reintentar**) y vacíos (§8) | `screen:'loading'`, `'load-error'`, `#retry-home`, `LOAD_ERROR`, el texto «Su usuario todavía no tiene un rol» |

### Estado de membresía en pantalla (solo vista, con los datos que ya se cargan)
Para cada año (`year` y `year+1`):
1. `membresias.estado === 'activa'` → **«Pagado»**, con la palomita verde y **sin fecha** (lo pidió Louie para 2026). Chip «Activa».
2. Si no, y hay una `renovaciones` de ese año con `estado:'pendiente'` → **«Aviso recibido»** con el chip «En revisión».
3. `membresias.estado === 'en_revision'` → igual que el punto 2.
4. `membresias.estado === 'vencida'` → «Vencida», con el chip terracota y el botón Reportar pago.
5. Si la última renovación del año está `rechazada` y no hay otra → «Por pagar» y la nota «Su último aviso fue rechazado: ver motivo».
6. Si no hay nada → «Por pagar» (hoy dice «Sin registro»).

El historial sigue mostrando la fecha de cada aviso, porque es el comprobante del socio. Louie decide si en 2026 tampoco se muestra (§11).

---

## 3. Matriz de visibilidad por rol

`socio`, `tesorero`, `presidente` y `admin_lectura` salen de `usuario_roles`. `staff` y `puedeAprobar` se calculan como hoy en `api.loadHome`.

| Elemento | socio | tesorero | presidente | admin_lectura («Consulta») |
|---|---|---|---|---|
| Inicio: hero con el logo del restaurante | ✓ | ✓ si tiene ficha | ✓ si tiene ficha | marca CANACO si no tiene ficha |
| Inicio: tarjeta Membresía | ✓ | ✓ si tiene ficha | ✓ si tiene ficha | — si no tiene ficha |
| Inicio: tarjeta Pagos por revisar (navy) | — | ✓ | ✓ | ✓ |
| Inicio: Próximo evento, Último aviso | ✓ | ✓ | ✓ | ✓ |
| Inicio: Su ficha en el directorio | ✓ | ✓ si tiene ficha | ✓ si tiene ficha | — |
| Pestaña Cuotas y Reportar pago | ✓ | ✓ si tiene ficha | ✓ si tiene ficha | — si no tiene ficha |
| Calendario, Información | ✓ | ✓ | ✓ | ✓ |
| Pestaña de revisión (`#/revision`) | — | ✓ «**Tesorería**» | ✓ «**Presidencia**» | ✓ «**Consulta**» |
| Descargar comprobante | — | ✓ | ✓ | ✓ |
| Aprobar / Rechazar / Corregir | — | ✓ salvo `esPropio` | ✓ salvo `esPropio` | — (candado) |
| Contador en la pestaña (`pendientes.length`) | — | ✓ | ✓ | ✓ |
| Su cuenta: correo, contraseña, cerrar sesión | ✓ | ✓ | ✓ | ✓ |
| Su cuenta: Usuarios del restaurante (máx. 2) | ✓ | ✓ si tiene ficha | ✓ si tiene ficha | — |

- **«Tiene ficha»** usa la misma regla que hoy: `socios.length > 0 || roles.includes('socio')`. Si el rol es socio pero no hay ficha, Cuotas muestra el vacío «Su cuenta aún no tiene restaurante».
- **Sin ningún rol:** el shell queda solo con Inicio, y ahí el vacío «Su usuario todavía no tiene un rol. Pida a la Sección que lo asigne.»
- **Tesorero y presidente tienen hoy exactamente los mismos permisos** en el código y en la base. Solo cambia el nombre de la pestaña.
- **Si alguien tiene dos roles de staff:** la etiqueta sigue la prioridad presidente, luego tesorero, luego admin_lectura.

---

## 4. Tokens

### Color (los mismos del sitio público, `pase-muriel.css`)
| Token | Hex | Uso |
|---|---|---|
| `--ink` | `#071B33` | texto, barra lateral, botón primario (Aprobar, Reintentar), tarjeta staff, caja del servidor |
| `--blue` | `#0B4A85` | ligas, pestaña activa, bloque de fecha, foco, día elegido |
| `--sky` | `#1DAFE6` | **solo sobre navy**: indicador activo de la barra lateral, saludo del hero, «socio.» del login |
| `--terra` | `#C4622D` | **único acento**: Reportar pago, Enviar código, Enviar aviso, contador de pendientes, punto «Nuevo» |
| `--terra-hover` | `#A84F20` | hover del CTA |
| `--terra-text` | `#A3501F` | texto cálido sobre blanco: «+24 h», monto que no coincide |
| `--terra-soft` | `#FBEEE6` | fondo de chip cálido o de monto distinto |
| `--surface` | `#F4F7FB` | fondo de la app |
| `--surface-2` | `#E8F1FA` | pastilla de la pestaña activa, hover |
| `--border` | `#DCE3EE` | hairline de tarjetas y logos |
| `--border-strong` | `#C9D3E1` | bordes de campos y botones fantasma |
| `--muted` | `#52607A` | texto secundario (6.3:1) |
| `--ok` / `--ok-soft` | `#1F7A4A` / `#E6F4EC` | «Pagado», «Activa» |
| `--danger` / `--danger-soft` | `#9F2A2A` / `#FBECEC` | rechazado, error, cerrar sesión |

- El blanco sobre terracota se usa solo con texto de 16 px o más y peso 700 (todos los CTA lo cumplen).
- El cielo nunca va como texto sobre blanco.

### Tipografía (ya cargada en `portal/index.html`)
- **Playfair Display 700:** títulos de página (36 px en escritorio, 28 en móvil), nombre en el hero (40 / 30), la palabra de estado («Pagado» 40 / 34), cifras grandes (52 la tarjeta staff, 34 los KPI), montos de la comparación (24) y bloques de fecha (28).
- **DM Sans:** todo lo demás.
  - Cuerpo: 15 / 1.5.
  - Campos: 16, para que iOS no haga zoom.
  - Botones: 15 / 600, y los CTA 16 / 700.
  - Etiqueta de tarjeta: 13 / 600, mayúsculas, +.12em.
  - Eyebrow: 12 / 600, +.14em.
  - Meta: 13–14.
  - Pestaña: 11.5 / 600.
  - El mínimo de UI es 11.5 px, solo en la etiqueta de pestaña; todo lo demás va en 13 o más.
- Cifras con `font-variant-numeric: tabular-nums`.

### Espaciado
- Escala de 4 px: 4, 8, 12, 16, 20, 24, 32, 40, 48.
- Página en escritorio: 36 px arriba, 48 a los lados y máximo 1080 px de ancho.
- Página en móvil: 16 px a los lados; abajo, 32 px más la barra de pestañas y la zona segura.
- Separación de la rejilla: 20 px en escritorio y 14 en móvil.
- Relleno de tarjeta: 22 px en escritorio y 18 en móvil.

### Radios
| Token | Valor | Uso |
|---|---|---|
| `--r-sm` | 8 | — |
| `--r-tile` | **10** | logo (igual que el directorio) |
| `--r-ctl` | 12 | botones y campos |
| — | 14 | botón grande, segmentados, cajas internas |
| `--r-card` | 18 (16 en móvil) | tarjetas |
| hero | 22 | hero de Inicio |
| `--r-sheet` | 24 | esquinas superiores de las hojas en móvil |
| `--r-pill` | 999 | chips |

### Sombras
- `--sh-1` `0 1px 2px rgba(7,27,51,.05), 0 1px 1px rgba(7,27,51,.03)` más un hairline `inset 0 0 0 1px var(--border)`: tarjetas.
- `--sh-2` `0 1px 2px rgba(7,27,51,.06), 0 10px 28px rgba(7,27,51,.08)`: elemento elegido.
- `--sh-3` `0 2px 6px rgba(7,27,51,.08), 0 24px 60px rgba(7,27,51,.22)`: hojas.
- `--sh-cta` `0 6px 18px rgba(196,98,45,.32)`: CTA terracota.

---

## 5. Componentes (clases en `assets/portal-v2.css`)

- **`.tile` (logo):** fondo blanco, radio 10, relleno de 3 px, `box-shadow: inset 0 0 0 1px var(--border)`, `object-fit: contain`.
  - Tamaños: `--xs` 32 (barra superior), `--sm` 40 (renglones), `--md` 56 (barra lateral, ficha, cuenta), `--lg` 88 (hero), `--xl` 112.
  - Sobre una foto se agrega `.tile--float` (sombra).
  - Imagen: `/assets/logos/<slug>.webp?v=…`.
  - Respaldo: el monograma del directorio (`.logo-tile--mono`).
- **Shell:** `.sidebar` (`.sb-brand`, `.sb-ident`, `.sb-link` con `.is-active` y la barra cielo de 3 px, `.sb-label` «Mesa directiva», `.badge` terracota, `.sb-foot` con el engrane), `.topbar` (y `.is-over` sobre la foto) y `.tabbar` con `.tab`, `.pill` y `.badge`.
- **Botones:**
  - `.btn-cta`: terracota. Hay **un solo CTA por pantalla**: Reportar pago, Enviar código, Entrar o Enviar aviso.
  - `.btn-primary`: navy. Aprobar y Reintentar.
  - `.btn-ghost`: Rechazar, Ver mi ficha, Guardar contraseña.
  - `.btn-text`: Ya tengo un código, Reenviar.
  - `.btn-lg`: 52 px.
  - `.icon-btn`: 44×44, para el engrane, la × y las flechas del mes.
- **Chips:** `.chip-ok` (Activa, Pagado), `.chip-info` (En revisión, Pendiente), `.chip-warn` (+24 h, Nuevo, Junta mensual), `.chip-danger` (Rechazado, No coincide, Obligatorio) y `.chip-plain` (Su ficha, 2 de 2).
- **Tarjetas:**
  - `.card` con `.card-head`: a la izquierda `.card-title` con ícono, a la derecha `.card-link` con flecha.
  - Especiales: `.staff-card` (navy), `.year` (y `.is-paid` con un degradado verde muy leve) y `.feature` (aviso con foto).
- **Estado grande:** `.status-big` (aro de 56 px con palomita y la palabra en Playfair).
- **Fecha:** `.date-block` (60 px de ancho, azul; `.is-past` gris).
- **Formulario:**
  - `.field` con label 14 / 600 y `.hint` 13.
  - `.input` de 48 px de alto y radio 12. En foco: borde azul y halo `0 0 0 4px rgba(11,74,133,.14)`.
  - `.input-prefix` para «$».
  - `.seg`: segmentado con `radio` reales. Año: los valores de `aniosPermitidos(fecha)`; al cambiar la fecha se regeneran con `syncAnioOptions`. Forma de pago: `metodo`.
  - `.drop`: el `input type=file` real queda **dentro del label**, oculto con `.sr-only`. Con archivo pasa a `.has-file`, que muestra el nombre, el tamaño y «Cambiar».
  - `.server-box`: caja navy con «Cuota que confirma el servidor» y el monto en Playfair. Ahí se pinta `textoEsperado()`; mientras consulta dice «Consultando la cuota…».
- **Código de 6 dígitos (`.code-cells`):**
  - Las 6 casillas son **visuales**. Debajo queda **un solo** `<input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6">`, transparente y encima de las casillas para que el toque abra el teclado. Así sigue funcionando el autocompletado de iOS y Android y no cambia `#code-form`.
  - La casilla actual lleva un anillo azul y un cursor.
  - «Entrar» queda deshabilitado hasta que hay 6 dígitos.
- **Hojas (`.drawer`):**
  - Escritorio: panel derecho de 480 px.
  - Móvil: hoja desde abajo, 44 px por debajo del borde superior, con radio 24 y `.grabber`.
  - Partes: `.drawer-head` (título en Playfair 24 y ×), `.drawer-body` con scroll y `.drawer-foot` fijo con el CTA.
  - `role="dialog" aria-modal="true"`. El foco queda atrapado dentro y al cerrar vuelve al botón que la abrió.
  - `.scrim`: navy al 42 % con blur de 2 px.
- **Revisión:**
  - `.kpis`: 3 tarjetas con la cifra en Playfair y la etiqueta al lado (en móvil, debajo).
  - `.md`: lista de 380 px y detalle `position: sticky`.
  - `.q-item` (`.is-sel` con anillo azul de 2 px), `.compare` (`.is-diff` terracota), `.facts`, `.file-btn`, `.disclosure` y `.lock`.
- **Cuenta:** `.acct-id`, `.set-group` y `.set-row` (ícono en un cuadro de 36, etiqueta y valor, acción a la derecha; `.is-open` despliega `.expand`), `.avatar` (inicial del correo) y `.signout` (texto rojo, borde).
- **Usuarios «2 de 2»:**
  - Con 2: los dos correos y «Usted» en el propio.
  - Con 1: el segundo renglón es `.slot-free` punteado, con «Lugar disponible · la Sección envía la invitación».
  - Nota fija: «Cada restaurante puede tener hasta 2 usuarios. Para cambiar uno, escriba a la Sección.»
- **Íconos:** línea de 1.75, 22 px (18 y 16 en meta), `stroke="currentColor"`, inline SVG. Los trazos están en `assets/shell.js` (`I`), estilo Lucide. **Sin emojis.**

---

## 6. Copia (español, «usted», como el portal actual)
- **Se conserva todo el texto de errores y avisos** de `errors.mjs`, `validate.mjs`, `api.mjs` y `app.mjs`, palabra por palabra. Ejemplos: «Recibimos su aviso. Queda pendiente hasta que la Sección lo revise.», «El aviso quedó registrado, pero el archivo no se guardó…» y «Usted es socio de esta ficha…».
- **Textos nuevos:**
  - «Su portal de socio.» y «Cuotas, calendario y avisos de la Sección, en un solo lugar.»
  - «Acceso por invitación» y «Entre a su portal».
  - «Membresía 2026 · Pagado · Membresía activa».
  - «Gracias por ser parte de la Sección este año.»
  - «Aviso recibido» y «La Sección revisa su comprobante. La meta es resolverlo en 24 horas.»
  - «Su ficha en el directorio» y «Así lo encuentran los clientes en sercanaco.com y en la Ruleta del sabor.»
  - «Pagos por revisar», «lleva más de 24 horas» y «no coincide con la cuota».
  - «Obligatorio: el monto no coincide».
  - «Se descarga con un enlace que vence en 2 minutos» (`SIGNED_URL_SECONDS = 120`).
  - «Todo al día».
- **Saludo:** «Buenos días» (5:00–11:59), «Buenas tardes» (12:00–18:59) o «Buenas noches», con la hora de `America/Chihuahua`.
- **Regla dura:** «naturalbalance.club» se escribe como texto, en minúsculas y todo junto, **nunca como liga** (ni `<a>` ni autolink). Aplica al hero, a la barra lateral, a la barra superior, a la cola y a la cuenta: se pinta con `escapeHtml` dentro de un `<span>`.
- **Login:** la cifra «67 restaurantes socios» es la real del directorio. Mejor calcularla con `restaurants-data.js` que dejarla fija.
- **Fotos con IA:** la nota «Fotografía ilustrativa generada con IA.» va en el login (escritorio). En el aviso destacado va como etiqueta sobre la foto. Ninguna foto se presenta como de un socio.

---

## 7. Fotos y logos
- **Fotos** (ya están en `site/assets/fotos/`, con `<picture>` AVIF, WebP y JPG):
  - Login: `hero-mesa-chihuahua` (960w en móvil y 1280w en escritorio).
  - Hero de Inicio: la misma, con degradado navy a 90° en escritorio y a 180° en móvil (valores en el CSS).
  - Evento destacado: `cocina-equipo`.
  - Aviso destacado: `restaurantera-equipo`.
- **Logo del socio:** `/assets/logos/<slug>.webp?v=<hash>`, con el mismo patrón de caché que PR #9. Falta un `slug` para la ficha (§11). Respaldo: el monograma.
- **Login:** fila de 5 logos reales (4 en móvil) y «67 restaurantes socios». Conviene que roten entre los 67 con una semilla por día.

---

## 8. Estados
| Dónde | Cargando | Vacío | Error |
|---|---|---|---|
| App completa | skeleton de Inicio: hero y 3 tarjetas con brillo, `aria-busy`, y un `role=status` oculto «Abriendo su sesión…» | — | tarjeta centrada con ícono rojo, «No se pudo abrir el portal», `LOAD_ERROR` y **Reintentar** (`#retry-home`) |
| Inicio, Membresía | skeleton del aro y la palabra | «Por pagar» y el botón Reportar pago | — |
| Cuotas, historial | — | «Sin avisos de pago · Todavía no hay pagos reportados.» | `pagoError` en `.alert`, arriba del CTA de la hoja |
| Reportar pago | botón deshabilitado («Enviando…»), caja del servidor «Consultando la cuota…» | — | `.alert` con el mensaje de `validate` o de `api`. El éxito cierra la hoja y deja un `.notice` verde arriba de Cuotas («Recibimos su aviso…»). |
| Calendario | 3 renglones skeleton | «Sin eventos próximos · La fecha de la junta mensual se anuncia aquí.» | «No pudimos cargar el calendario.» y Reintentar |
| Información | skeleton del destacado | «Sin avisos nuevos · Cuando la Sección publique uno, aparece aquí.» | igual que Calendario |
| Revisión | skeleton de la lista | «**Todo al día** · No hay pagos por revisar…» (palomita) | `adminError` en `.alert` dentro del detalle. `adminNote` en `.notice` arriba de la lista: «El pago quedó aprobado.» |
| Sin ficha | — | «Su cuenta aún no tiene restaurante · La Sección hace ese vínculo al invitarlo…» | — |
| Sin rol | — | «Su usuario todavía no tiene un rol. Pida a la Sección que lo asigne.» | — |
| Código | botón «Entrar» deshabilitado mientras `busy` | — | `.alert` arriba de Entrar: código vencido, no coincide o demasiados intentos (`mapAuthError`) |

**Borradores en la cola:** `captureDecideDrafts` sigue funcionando porque cada detalle es un `form.decide-form[data-id]`. En escritorio solo se pinta el detalle elegido, así que hay que guardar `state.selId` y conservar el borrador al cambiar de renglón: se captura antes de `paint()`, como hoy.

---

## 9. Motion
| Qué | Cómo |
|---|---|
| Entrar a una sección | las tarjetas suben 10 px con fade, `.42s cubic-bezier(.16,1,.3,1)`, escalonadas 60 ms (`--i`) |
| Palomita de «Pagado» | el trazo se dibuja con `stroke-dashoffset` en `.6s`, con 200 ms de retraso, la primera vez por sesión |
| Pestaña activa | la pastilla cambia de fondo en `.2s` |
| Hojas | escritorio: `translateX(100%)` → 0; móvil: `translateY(100%)` → 0. `.34s cubic-bezier(.32,.72,0,1)`. Fondo con fade de `.25s`. |
| Botones | `scale(.97)` al presionar, `.12s` |
| Skeleton | brillo lineal de `1.4s` |
| Contador de pendientes | sin animación (no distraer) |

**Reduced motion** (`prefers-reduced-motion: reduce`): sin entradas, sin dibujo, sin deslizamiento de hojas (aparecen al instante), sin brillo y sin escala. Todo queda visible desde el primer cuadro. Ya está en el CSS.

---

## 10. Accesibilidad
- Barra lateral `<aside aria-label="Menú del portal">` con `<nav>`, y pestañas `<nav aria-label="Secciones">`. Lo activo lleva `aria-current="page"`.
- El engrane es `<button aria-label="Configuración de la cuenta">`.
- Áreas táctiles de 44 px o más. Las pestañas miden 64 px de alto.
- Foco visible: 3 px azul. Sobre navy es cielo.
- Contraste: todo el texto de UI cumple AA (la tabla de §4 viene del pase anterior).
- Hojas como diálogo con foco atrapado, que se cierran con Esc.
- Los segmentados son `radiogroup` con `radio` reales.
- El campo de archivo es un `input type=file` real.
- El estado no depende solo del color: chip con texto, ícono y la palabra.

---

## 11. Lo que no mapea limpio y necesita decisión de Louie
1. **Calendario: no hay datos.** No existe tabla, endpoint ni archivo de eventos en el repo. Opciones:
   - **(a)** un JSON estático en el repo (`site/assets/portal/eventos.json`) que edita Ada cuando se lo pidan; es lo más rápido;
   - **(b)** una tabla `eventos` en Supabase (título, inicio, lugar, tipo, liga de minuta), lectura para usuarios autenticados y escritura para presidente, con un editor en Presidencia. Es una función nueva más grande.

   Sin datos, la sección sale con el estado vacío.
2. **Información (avisos, requisitos, proveedores, documentos): no hay datos ni textos.** Mismas opciones que el punto 1. La página pública ya promete «Calendario, bitácora, proveedores y requisitos (fase 2)». Hace falta que Louie mande el contenido: requisitos, proveedores, documentos y el número de WhatsApp de la Sección para «¿Dudas?».
3. **Cambiar correo:** no existe hoy. Se podría hacer con `auth.updateUser({ email })`, que manda confirmación, pero cambia la identidad de acceso de una cuenta por invitación. Recomiendo que por ahora se vea solo de lectura, con «Para cambiarlo, escriba a la Sección», salvo que Louie quiera el cambio en autoservicio.
4. **Teléfono:** no hay campo en ningún lado (`auth.phone` necesita un proveedor de SMS). Hay que decidir dónde se guarda (una tabla `perfiles` o `user_metadata`) y para qué se usa. Sin decisión, la fila no aparece.
5. **Usuarios del restaurante (máx. 2):**
   - El límite existe en la base (`enforce_max_two_cuentas`), pero **no hay UI ni API**. El socio no puede leer el correo del otro usuario con el RLS actual, e invitar o quitar requiere el rol de servicio.
   - **Propuesta mínima:** mostrar «1 de 2» o «2 de 2», el correo propio y un renglón «Otro usuario» sin correo, o un RPC de lectura nuevo. Para cambiar un usuario, se escribe a la Sección.
   - **¿Quiere Louie que Presidencia invite o quite usuarios desde el portal?** Sería una función nueva con Edge Function.
6. **Presidencia contra Tesorería:** en el código hacen **exactamente lo mismo** (aprobar, rechazar y descargar). Hay un cuarto rol, `admin_lectura`, que propongo mostrar como «Consulta». Hay que confirmar que Presidencia no necesita nada extra (por ejemplo, un resumen de socios al día o la gestión de usuarios del punto 5).
7. **Liga a la ficha del directorio y logo del socio:** la tabla `socios` **no tiene `slug`**. Hace falta una columna `slug` (migración, recomendado) o sacarla con `slugify(nombre)` contra `restaurants-data.js`, que se rompe si el nombre difiere. Liga: `/restaurantes/#r-<slug>`. Logo: `/assets/logos/<slug>.webp`.
8. **«2026 Pagado sin fecha»:** se cumple en la tarjeta del año. Pero si el pago de 2026 se reportó por el portal, el historial muestra «Pagó el …». ¿También ahí se oculta la fecha para 2026?
9. **Shell propio:** el portal deja de usar el encabezado y el pie del sitio público. Hay que confirmarlo.
10. **Voz:** el portal habla de «usted» y el sitio público de «tú». Mantuve «usted», como el portal actual. Hay que confirmarlo.
11. **Varias fichas por usuario:** `cuentas_socio.user_id` es `UNIQUE`, así que en la práctica hay una ficha por usuario. El diseño asume una; si llegan más, Cuotas muestra un selector de restaurante arriba.

## 12. Fuera de alcance de este PR
- Notificaciones push o por correo de pagos nuevos.
- Editor de eventos y avisos (depende de los puntos 1 y 2).
- Invitar o quitar usuarios (punto 5).
- Cualquier cambio a RPC, RLS o migraciones (salvo `slug`, si Louie lo aprueba).
