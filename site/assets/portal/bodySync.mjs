/**
 * Sync attributes from renderPortal's <body …> open tag onto document.body.
 */
export function parsePortalBodyOpenTag(attrString) {
  const classMatch = attrString.match(/class="([^"]*)"/);
  const sheetMatch = attrString.match(/data-sheet="([^"]*)"/);
  const pageMatch = attrString.match(/data-page="([^"]*)"/);
  const topbarMatch = attrString.match(/data-topbar="([^"]*)"/);
  return {
    className: classMatch ? classMatch[1] : 'portal-body',
    dataSheet: sheetMatch ? sheetMatch[1] : null,
    dataPage: pageMatch ? pageMatch[1] : null,
    dataTopbar: topbarMatch ? topbarMatch[1] : null,
  };
}

export function applyPortalBodyAttrs(body, attrs) {
  body.className = attrs.className;
  if (attrs.dataSheet) body.setAttribute('data-sheet', attrs.dataSheet);
  else body.removeAttribute('data-sheet');
  if (attrs.dataPage) body.setAttribute('data-page', attrs.dataPage);
  else body.removeAttribute('data-page');
  if (attrs.dataTopbar) body.setAttribute('data-topbar', attrs.dataTopbar);
  else body.removeAttribute('data-topbar');
}

export function syncPortalBodyFromOpenTag(body, attrString) {
  applyPortalBodyAttrs(body, parsePortalBodyOpenTag(attrString));
}