// assets/js/app.js

const THEME_KEY = 'automind-theme';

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
    // ігноруємо, якщо localStorage недоступний
  }
}

// Застосовуємо клас до <html>: theme-dark / theme-light
function applyTheme(theme) {
  const root = document.documentElement;
  const isLight = theme === 'light';

  root.classList.toggle('theme-light', isLight);
  root.classList.toggle('theme-dark', !isLight);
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

function initTheme() {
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

// Гарантовано ініціалізуємо після завантаження DOM
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTheme);
} else {
  initTheme();
}

// Підсвічування активного пункту меню
(function(){
  const path = location.pathname.split('/').pop();
  const links = document.querySelectorAll('.links a');
  links.forEach(a=>{
    const href = a.getAttribute('href')||'';
    if(href && path && href.includes(path)) a.classList.add('active');
    if(path==='' && href.endsWith('index.html')) a.classList.add('active');
  });
})();

// Експорти для інших модулів (якщо використовуєш)
export function $(sel,root=document){return root.querySelector(sel)}
export function fmt(num){return Number(num).toLocaleString('uk-UA')}
