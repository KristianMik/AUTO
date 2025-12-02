// assets/js/saved.js

// Базовий ключ (глобальний / гість)
let KEY = 'saved:listings';

/**
 * Прив’язуємо ключ localStorage до конкретного користувача.
 * Викликаємо ПІСЛЯ того, як знаємо userId (наприклад, me.id).
 *
 * Для користувача з id = 5 ключ буде:
 *   saved:listings:u5
 * Якщо userId немає (гість) — повертаємось до 'saved:listings'.
 */
export function setSavedUser(userId) {
  if (userId === undefined || userId === null || String(userId).trim() === '') {
    KEY = 'saved:listings';
    return;
  }

  const idNum = Number(userId);
  const suffix = Number.isFinite(idNum) && idNum > 0
    ? `u${idNum}`
    : String(userId).trim();

  KEY = `saved:listings:${suffix}`;
}

// внутрішнє читання
function _read() {
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(
      arr
        .filter(x => Number.isInteger(+x))
        .map(x => +x)
    );
  } catch {
    return new Set();
  }
}

// внутрішній запис
function _write(set) {
  const arr = Array.from(set);
  localStorage.setItem(KEY, JSON.stringify(arr));
  window.dispatchEvent(
    new CustomEvent('saved:change', { detail: arr })
  );
}

// публічні функції
export function getSavedIds() {
  return Array.from(_read());
}

export function isSaved(id) {
  return _read().has(+id);
}

export function toggleSaved(id) {
  const set = _read();
  const n = +id;
  if (set.has(n)) set.delete(n);
  else set.add(n);
  _write(set);
  return set.has(n);
}

export function clearSaved() {
  _write(new Set());
}

export function onSavedChange(fn) {
  window.addEventListener('saved:change', e => fn(e.detail));
}
