// assets/js/app.js

const THEME_KEY = 'automind-theme';

// ---------- ЗБЕРЕЖЕННЯ ТЕМИ В localStorage ----------

function getSavedTheme() {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ігноруємо
  }
}

// ---------- ТЕМА (dark / light) ----------

// Застосовуємо клас до <html>: .theme-dark / .theme-light
export function applyTheme(theme) {
  const root = document.documentElement;
  const isLight = theme === 'light';

  root.classList.toggle('theme-light', isLight);
  root.classList.toggle('theme-dark', !isLight);

  // для системних елементів (скролбар, автозаповнення тощо)
  root.style.colorScheme = isLight ? 'light' : 'dark';
}

function updateToggleLabel(btn, isLight) {
  if (!btn) return;
  if (isLight) {
    btn.textContent = '☀️';
    btn.title = 'Увімкнути темну тему';
  } else {
    btn.textContent = '🌙';
    btn.title = 'Увімкнути світлу тему';
  }
}

export function initTheme() {
  const saved = getSavedTheme();
  let prefersLight = false;

  try {
    prefersLight = window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: light)').matches;
  } catch {
    prefersLight = false;
  }

  const initial = saved || (prefersLight ? 'light' : 'dark');
  applyTheme(initial);

  const btn = document.getElementById('themeToggle');
  if (!btn) return;

  updateToggleLabel(btn, initial === 'light');

  btn.addEventListener('click', () => {
    const isCurrentlyLight = document.documentElement.classList.contains('theme-light');
    const next = isCurrentlyLight ? 'dark' : 'light';

    applyTheme(next);
    saveTheme(next);
    updateToggleLabel(btn, next === 'light');
  });
}

// ---------- АКТИВНИЙ ПУНКТ МЕНЮ У ШАПЦІ ----------

export function highlightActiveNav() {
  const links = document.querySelectorAll('.links a[href]');
  if (!links.length) return;

  // Поточний шлях (без зайвих слешів типу /front///)
  const path = location.pathname.replace(/\/+$/, '');
  let currentFile = path.split('/').pop();

  // Для кореня типу "/" беремо index.html
  if (!currentFile) currentFile = 'index.html';

  let anyActive = false;

  links.forEach(a => {
    const rawHref = (a.getAttribute('href') || '').trim();
    if (!rawHref || rawHref.startsWith('#')) return;

    // Беремо тільки імʼя файлу без query-рядка
    const hrefFile = rawHref
      .split('?')[0]
      .split('/').pop() || 'index.html';

    const isActive = hrefFile === currentFile;
    a.classList.toggle('active', isActive);
    if (isActive) anyActive = true;
  });

  // Якщо жоден пункт не співпав (наприклад, cabinet.html немає в меню)
  // — за замовчуванням підсвічуємо "Головна"
  if (!anyActive) {
    links.forEach(a => {
      const href = (a.getAttribute('href') || '').split('?')[0];
      if (href.endsWith('index.html') || href === '/' || href === '') {
        a.classList.add('active');
      }
    });
  }
}

// ---------- ІНІЦІАЛІЗАЦІЯ ДОДАТКА ----------

function initApp() {
  initTheme();
  highlightActiveNav();
}

// Гарантовано ініціалізуємо після завантаження DOM
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

// ---------- ЕКСПОРТИ ДЛЯ ІНШИХ МОДУЛІВ ----------

export function $(sel, root = document) {
  return root.querySelector(sel);
}
export function fmt(num) {
  return Number(num).toLocaleString('uk-UA');
}
