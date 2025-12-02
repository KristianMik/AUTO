// ===== API HELPERS =================================================

async function api(path, method = 'GET', body) {
  const init = {
    method,
    headers: { 'Accept': 'application/json' },
    credentials: 'include'
  };
  if (body) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  const res = await fetch(path, init);
  let data = null;
  try { data = await res.json(); } catch {}

  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

async function getMe() {
  try {
    const r = await api('api/auth/me.php');
    return r.user;
  } catch {
    return null;
  }
}

// ===== NAV / ХЕДЕР ================================================

function renderNav(user) {
  const nav = document.querySelector('.links');
  if (!nav) return;

  // Прибираємо попередні "авторизаційні" кнопки (як із HTML, так і з JS)
  [...nav.querySelectorAll('.btn')].forEach(b => {
    const txt = (b.textContent || '').trim();
    if (
      txt.includes('Увійти') ||
      txt.includes('Реєстрація') ||
      txt.includes('Кабінет') ||
      txt.includes('Вийти')
    ) {
      b.remove();
    }
  });

  if (user) {
    // Користувач авторизований — показуємо "Кабінет" + "Вийти"
    const prof = document.createElement('a');
    prof.className = 'btn';
    prof.href = 'profile.html';
    prof.textContent = 'Кабінет';
    nav.appendChild(prof);

    const out = document.createElement('button');
    out.className = 'btn ghost';
    out.type = 'button';
    out.textContent = 'Вийти';
    out.id = 'logoutBtnHeader';

    out.addEventListener('click', async () => {
      try {
        await api('api/auth/logout.php', 'POST', {});
      } finally {
        // Після виходу повертаємо на головну
        location.href = 'index.html';
      }
    });

    nav.appendChild(out);
  } else {
    // Гість — показуємо "Увійти" + "Реєстрація"
    const login = document.createElement('a');
    login.className = 'btn';
    login.href = 'login.html';
    login.textContent = 'Увійти';
    nav.appendChild(login);

    const reg = document.createElement('a');
    reg.className = 'btn primary';
    reg.href = 'register.html';
    reg.textContent = 'Реєстрація';
    nav.appendChild(reg);
  }
}

// ===== УТИЛІТИ ====================================================

function on(p) {
  // profile.html, login.html тощо
  return location.pathname.endsWith(p);
}

function isEmail(v) {
  if (!v) return false;
  if (!v.includes('@')) return false;
  const d = v.split('@')[1] || '';
  return d.includes('.');
}

// ===== LOGIN ======================================================

function initLogin() {
  const form = document.getElementById('loginForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = form.email.value.trim().toLowerCase();
    const password = form.password.value;
    const err = document.getElementById('passwordErr');

    if (err) {
      err.textContent = '';
      err.style.display = 'none';
    }

    try {
      await api('api/auth/login.php', 'POST', { email, password });

      const url = new URL(location.href);
      const redirect = url.searchParams.get('redirect') || 'profile.html';
      location.href = redirect;
    } catch (ex) {
      if (err) {
        err.textContent = ex.message;
        err.style.display = 'block';
      }
    }
  });
}

// ===== REGISTER ===================================================

function initRegister() {
  const form = document.getElementById('registerForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = form.name.value.trim();
    const email = form.email.value.trim().toLowerCase();
    const password = form.password.value;
    const confirm = form.confirm.value;

    const show = (id, msg) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = msg || '';
      el.style.display = msg ? 'block' : 'none';
    };

    // Скидаємо попередні помилки
    show('nameErr');
    show('emailErr');
    show('passwordErr');
    show('confirmErr');

    let ok = true;
    if (name.length < 2) { show('nameErr', 'Вкажіть імʼя'); ok = false; }
    if (!isEmail(email)) { show('emailErr', 'Некоректний email'); ok = false; }
    if (password.length < 6) { show('passwordErr', 'Мінімум 6 символів'); ok = false; }
    if (password !== confirm) { show('confirmErr', 'Паролі не співпадають'); ok = false; }

    if (!ok) return;

    try {
      await api('api/auth/register.php', 'POST', { name, email, password });
      location.href = 'profile.html';
    } catch (ex) {
      const msg = (ex.message && ex.message.indexOf('існує') !== -1)
        ? 'Користувач з таким email вже існує'
        : ex.message;
      show('emailErr', msg);
    }
  });
}

// ===== PROFILE ====================================================

async function initProfile(meFromNav) {
  if (!on('profile.html')) return;

  let me = meFromNav || null;

  // Якщо з хедера ще не приходив user – запитуємо тут
  if (!me) {
    try { me = await getMe(); } catch { me = null; }
  }

  if (!me) {
    // Не авторизований – перекидаємо на login з redirect назад в профіль
    location.href = 'login.html?redirect=' + encodeURIComponent(location.pathname + location.search);
    return;
  }

  // Шапка профілю
  const uName = document.getElementById('uName');
  const uEmailHead = document.getElementById('uEmail');
  if (uName) uName.textContent = me.name || 'користувач';
  if (uEmailHead) uEmailHead.textContent = me.email || '';

  // VIEW
  const vName  = document.getElementById('vName');
  const vEmail = document.getElementById('vEmail');
  const vCity  = document.getElementById('vCity');
  const vPhone = document.getElementById('vPhone');
  const vPref  = document.getElementById('vPref');

  const fillView = (u) => {
    if (vName)  vName.textContent  = u.name || '—';
    if (vEmail) vEmail.textContent = u.email || '—';
    if (vCity)  vCity.textContent  = u.profile?.city  || '—';
    if (vPhone) vPhone.textContent = u.profile?.phone || '—';
    if (vPref)  vPref.textContent  = u.profile?.pref  || '—';
  };
  fillView(me);

  // EDIT
  const viewSection = document.getElementById('viewSection');
  const editSection = document.getElementById('editSection');
  const editBtn     = document.getElementById('editBtn');
  const cancelBtn   = document.getElementById('cancelEditBtn');
  const form        = document.getElementById('profileForm');

  const fillForm = (u) => {
    if (!form) return;
    form.city.value  = u.profile?.city  || '';
    form.phone.value = u.profile?.phone || '';
    form.pref.value  = u.profile?.pref  || '';
  };
  fillForm(me);

  const showEdit = () => {
    if (viewSection) viewSection.style.display = 'none';
    if (editSection) editSection.style.display = 'block';
  };
  const showView = () => {
    if (editSection) editSection.style.display = 'none';
    if (viewSection) viewSection.style.display = 'block';
  };

  if (editBtn)   editBtn.addEventListener('click', showEdit);
  if (cancelBtn) cancelBtn.addEventListener('click', () => { fillForm(me); showView(); });

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        city:  form.city.value.trim(),
        phone: form.phone.value.trim(),
        pref:  form.pref.value.trim()
      };
      try {
        const r = await api('api/profile/update.php', 'POST', payload); // {profile:{...}} або {user:{...}}
        if (r.user) {
          me = r.user;
        } else if (r.profile) {
          me.profile = r.profile;
        } else {
          me.profile = payload;
        }

        fillForm(me);
        fillView(me);
        showView();

        const msg = document.getElementById('savedMsg');
        if (msg) {
          msg.style.display = 'block';
          setTimeout(() => msg.style.display = 'none', 1800);
        }
      } catch (ex) {
        alert(ex.message);
      }
    });
  }

  // Logout кнопка всередині сторінки профілю (якщо є)
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await api('api/auth/logout.php', 'POST', {});
      } finally {
        location.href = 'index.html';
      }
    });
  }
}

// ===== STARTUP ====================================================

// одразу ховаємо авторизаційні кнопки (CSS по класу .auth-pending)
if (document.body) {
  document.body.classList.add('auth-pending');
}

window.addEventListener('DOMContentLoaded', async () => {
  let me = null;
  try { me = await getMe(); } catch { me = null; }

  renderNav(me);
  initLogin();
  initRegister();
  await initProfile(me);

  // показуємо кнопки, коли все вже у правильному стані
  document.body.classList.remove('auth-pending');
  document.body.classList.add('auth-ready');
});
