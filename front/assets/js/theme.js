function initTheme() {
  const key = 'automind-theme';
  const lightLink = document.getElementById('lightTheme');
  const btn = document.getElementById('themeToggle');

  if (!lightLink || !btn) return;

  function getTheme() {
    try {
      return localStorage.getItem(key) || 'dark';
    } catch {
      return 'dark';
    }
  }

  function setTheme(theme) {
    try {
      localStorage.setItem(key, theme);
    } catch {
    }
  }

  function apply(theme) {
    const isLight = theme === 'light';

    document.documentElement.setAttribute('data-theme', isLight ? 'light' : 'dark');
    document.documentElement.style.colorScheme = isLight ? 'light' : 'dark';
    lightLink.disabled = !isLight;

    btn.title = isLight ? 'Увімкнути темну тему' : 'Увімкнути світлу тему';
    btn.setAttribute(
      'aria-label',
      isLight ? 'Увімкнути темну тему' : 'Увімкнути світлу тему'
    );
  }

  apply(getTheme());

  btn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'light'
      ? 'light'
      : 'dark';

    const next = current === 'light' ? 'dark' : 'light';
    apply(next);
    setTheme(next);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTheme);
} else {
  initTheme();
}