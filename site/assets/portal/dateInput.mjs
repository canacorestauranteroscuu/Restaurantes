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
  <button type="button" class="input date-picker-btn" data-date-trigger="${escapeHtml(id)}" aria-haspopup="dialog"${req ? ' aria-required="true"' : ''}>${display}</button>
  <input class="date-picker-native" id="${escapeHtml(id)}" name="${escapeHtml(name)}" type="date"${req} value="${escapeHtml(val)}" tabindex="-1" aria-hidden="true">
</div>`;
}

export function bindDatePickers(root) {
  if (!root) return;
  for (const input of root.querySelectorAll('.date-picker-native')) {
    const btn = root.querySelector(`[data-date-trigger="${input.id}"]`);
    if (!btn) continue;
    const refresh = () => {
      btn.textContent = formatFechaPickerLabel(input.value);
    };
    btn.addEventListener('click', () => {
      if (typeof input.showPicker === 'function') {
        input.showPicker();
      } else {
        input.click();
      }
    });
    input.addEventListener('change', refresh);
    input.addEventListener('input', refresh);
    refresh();
  }
}