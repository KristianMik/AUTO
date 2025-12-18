 

(function () {
  const THEME_KEY = 'automind-theme';
  const lightLink = document.getElementById('lightTheme');  
  const btn = document.getElementById('themeToggle');

  if (!lightLink || !btn) {
     
    return;
  }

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

  function applyTheme(theme) {
    const isLight = theme === 'light';

     
    lightLink.disabled = !isLight;

     
    document.documentElement.style.colorScheme = isLight ? 'light' : 'dark';

     
    if (isLight) {
      btn.textContent = '☀️';
      btn.title = 'Увімкнути темну тему';
    } else {
      btn.textContent = '🌙';
      btn.title = 'Увімкнути світлу тему';
    }
  }

   
  const saved = getSavedTheme();
  const initial = saved || 'dark';
  applyTheme(initial);

   
  btn.addEventListener('click', () => {
    const current = lightLink.disabled ? 'dark' : 'light';
    const next = current === 'light' ? 'dark' : 'light';
    applyTheme(next);
    saveTheme(next);
  });
})();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    highlightActiveNav();
  });
} else {
  initTheme();
  highlightActiveNav();
}
