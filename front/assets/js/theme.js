// assets/js/theme.js

(function () {
  const THEME_KEY = 'automind-theme';
  const lightLink = document.getElementById('lightTheme'); // <link id="lightTheme">
  const btn = document.getElementById('themeToggle');

  if (!lightLink || !btn) {
    // Якщо раптом елементи не знайдені — нічого не робимо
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
      // ігноруємо
    }
  }

  function applyTheme(theme) {
    const isLight = theme === 'light';

    // Вмикаємо / вимикаємо додатковий CSS-файл
    lightLink.disabled = !isLight;

    // Для системних елементів (скролбар, автозаповнення)
    document.documentElement.style.colorScheme = isLight ? 'light' : 'dark';

    // Оновлюємо іконку
    if (isLight) {
      btn.textContent = '☀️';
      btn.title = 'Увімкнути темну тему';
    } else {
      btn.textContent = '🌙';
      btn.title = 'Увімкнути світлу тему';
    }
  }

  // Початкова тема
  const saved = getSavedTheme();
  const initial = saved || 'dark';
  applyTheme(initial);

  // Обробник кліку по кнопці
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
