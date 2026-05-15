 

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
     
  }
}

 

 
/*export function applyTheme(theme) {
  const root = document.documentElement;
  const isLight = theme === 'light';

  root.classList.toggle('theme-light', isLight);
  root.classList.toggle('theme-dark', !isLight);

   
  root.style.colorScheme = isLight ? 'light' : 'dark';
}*/

/*function updateToggleLabel(btn, isLight) {
  if (!btn) return;
  if (isLight) {
    btn.textContent = '☀️';
    btn.title = 'Увімкнути темну тему';
  } else {
    btn.textContent = '🌙';
    btn.title = 'Увімкнути світлу тему';
  }
}*/

export function initTheme() {
  const saved = getSavedTheme();
  let prefersLight = false;

  try {
    prefersLight =
      window.matchMedia &&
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

 

export function highlightActiveNav() {
  const links = document.querySelectorAll('.links a[href]');
  if (!links.length) return;

   
  const path = location.pathname.replace(/\/+$/, '');
  let currentFile = path.split('/').pop();

   
  if (!currentFile) currentFile = 'index.html';

  links.forEach(a => {
    const rawHref = (a.getAttribute('href') || '').trim();
    if (!rawHref || rawHref.startsWith('#')) return;

     
    const hrefFile =
      rawHref.split('?')[0].split('/').pop() || 'index.html';

    const isActive = hrefFile === currentFile;
    a.classList.toggle('active', isActive);
  });

   
}

 

function initApp() {
  initTheme();
  highlightActiveNav();
}

 
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

 

export function $(sel, root = document) {
  return root.querySelector(sel);
}

export function fmt(num) {
  return Number(num).toLocaleString('uk-UA');
}
