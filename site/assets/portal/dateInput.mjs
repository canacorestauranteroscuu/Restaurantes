import { escapeHtml } from './helpers.mjs';
import { formatFechaCorta } from './money.mjs';

export function formatFechaPickerLabel(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'Elige una fecha';
  return formatFechaCorta(iso).replace(/\./g, '').replace(/ de /g, ' ');
}

export function datePickerField({ id, name, label, required = false, value = '' }) {
  const val = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
  const display = escapeHtml(formatFechaPickerLabel(val));
  const req = required ? ' required' : '';
  return `<div class="field date-picker-field">
  <label for="${escapeHtml(id)}">${escapeHtml(label)}</label>
  <div class="date-picker-shell">
    <span class="input date-picker-display" aria-hidden="true">${display}</span>
    <input class="date-picker-native" id="${escapeHtml(id)}" name="${escapeHtml(name)}" type="date"${req} value="${escapeHtml(val)}">
  </div>
</div>`;
}

export function bindDatePickers(root) {
  if (!root) return;
  for (const input of root.querySelectorAll('.date-picker-native')) {
    const shell = input.closest('.date-picker-shell');
    const display = shell?.querySelector('.date-picker-display');
    const refresh = () => {
      if (display) display.textContent = formatFechaPickerLabel(input.value);
    };
    input.addEventListener('change', refresh);
    input.addEventListener('input', refresh);
    input.addEventListener('click', () => {
      try {
        if (typeof input.showPicker === 'function') input.showPicker();
      } catch {
        /* iOS y algunos navegadores no soportan showPicker en type=date */
      }
    });
    refresh();
  }
}