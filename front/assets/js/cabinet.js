// assets/js/cabinet.js

import { getSavedIds, isSaved, toggleSaved, clearSaved, onSavedChange, setSavedUser } from './saved.js';

const $ = (id) => document.getElementById(id);

/* ---- auth ---- */
async function apiMe() {
  const r = await fetch('api/auth/me.php', {
    headers: { 'Accept': 'application/json' },
    credentials: 'include'
  });
  try {
    const j = await r.json();
    return r.ok ? j.user : null;
  } catch {
    return null;
  }
}

/* ---- nav ---- */
function setActiveTab(tab) {
  document.querySelectorAll('#sideMenu .menu-item').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  $('profileView').style.display   = (tab === 'profile') ? '' : 'none';
  $('profileEdit').style.display   = 'none';
  $('myListings').style.display    = (tab === 'mylistings') ? '' : 'none';
  $('savedListings').style.display = (tab === 'saved') ? '' : 'none';

  if (tab === 'mylistings') loadMyListings(1);
  if (tab === 'saved') loadSaved();
}

/* ---- profile ---- */
function fillProfile(u) {
  $('uName').textContent = u?.name || 'користувач';
  $('uEmail').textContent = u?.email || '';
  $('vName').textContent = u?.name || '—';
  $('vEmail').textContent = u?.email || '—';
  $('vCity').textContent = u?.city || '—';
  $('vPhone').textContent = u?.phone || '—';
  $('vPref').textContent = u?.pref || '—';
  $('city').value  = u?.city || '';
  $('phone').value = u?.phone || '';
  $('pref').value  = u?.pref || '';
}

/* ---- my listings ---- */
const MY_LIMIT = 10;
let myState = { page: 1, limit: MY_LIMIT, total: 0, pages: 1 };

function cardHtml(x) {
  const img = x.image || 'https://placehold.co/520x340?text=No+photo';
  const mm  = [x.make, x.model].filter(Boolean).join(' ') || '—';
  const price = x.price_usd ? `$ ${Number(x.price_usd).toLocaleString('en-US')}` : '—';
  const mileage = x.mileage_km ? `${Number(x.mileage_km).toLocaleString('uk-UA')} км` : '—';
  const bodyFuel = [x.body, x.fuel].filter(Boolean).join(' / ') || '—';
  const driveTr  = [x.drive, x.transmission].filter(Boolean).join(' / ') || '—';

  return `
  <article class="card">
    <a class="rowh" href="listing-view.html?id=${x.id}">
      <div class="thumb-wrap">
        <img class="thumb" src="${img}" alt="" loading="lazy" width="260" height="170">
      </div>
      <div class="card-body">
        <h3>${x.title || mm}</h3>
        <div class="badges">
          <span class="badge info">${mm}</span>
          <span class="badge">${x.year || '—'}</span>
          <span class="badge">${mileage}</span>
          <span class="badge good">${price}</span>
        </div>
        <div class="muted">${x.city || '—'} · ${bodyFuel} · ${driveTr}</div>
        <div class="mt-3"></div>
      </div>
    </a>
  </article>`;
}

function renderMyPager(page, total, limit) {
  const pager = $('myPager');
  pager.innerHTML = '';
  const pages = Math.max(1, Math.ceil(total / limit));
  myState.pages = pages;

  if (pages <= 1) {
    pager.style.display = 'none';
    return;
  }

  pager.style.display = 'flex';

  const windowPages = (() => {
    const show = new Set(
      [1, pages, page - 2, page - 1, page, page + 1, page + 2]
        .filter(n => n >= 1 && n <= pages)
    );
    const arr = Array.from(show).sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      out.push(arr[i]);
      if (i < arr.length - 1 && arr[i + 1] !== arr[i] + 1) out.push('…');
    }
    return out;
  })();

  const btn = (label, target, { disabled = false, active = false } = {}) => {
    if (label === '…') {
      const span = document.createElement('span');
      span.className = 'page-ellipsis';
      span.textContent = '…';
      pager.appendChild(span);
      return;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'page-btn' + (active ? ' active' : '');
    b.textContent = label;
    if (disabled) b.disabled = true;
    b.addEventListener('click', () => {
      if (disabled || active) return;
      loadMyListings(target, { scrollTop: true });
    });
    pager.appendChild(b);
  };

  btn('⟨', Math.max(1, page - 1), { disabled: page <= 1 });
  windowPages.forEach(p => btn(String(p), p, { active: p === page }));
  btn('⟩', Math.min(pages, page + 1), { disabled: page >= pages });
}

async function loadMyListings(page = 1, { scrollTop = false } = {}) {
  const qs = new URLSearchParams({
    mine: '1',
    with_total: '1',
    sort: 'new',
    page: String(page),
    limit: String(MY_LIMIT)
  });
  const res  = await fetch('api/listings/list.php?' + qs.toString(), { credentials: 'include' });
  const text = await res.text();

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }

  const list    = $('myList');
  const empty   = $('myEmpty');
  const pager   = $('myPager');
  const toolbar = $('myToolbar');

  if (!data || !res.ok) {
    list.innerHTML = `<div class="note danger">Помилка: ${(data && data.error) ? data.error : (text.replace(/<[^>]*>/g, ' ') || ('HTTP ' + res.status))}</div>`;
    empty.style.display = 'none';
    pager.innerHTML = '';
    pager.style.display = 'none';
    if (toolbar) toolbar.style.display = ''; // хай заголовок лишається при помилці
    return;
  }

  const items = data.items || [];
  myState.page  = Number(data.page) || page;
  myState.limit = Number(data.limit) || MY_LIMIT;
  myState.total = Number(data.total ?? 0);

  if (!items.length) {
    // ❌ Немає оголошень:
    //  - список порожній
    //  - ховаємо toolbar (нема "Мої оголошення")
    //  - показуємо тільки empty-state з текстом і кнопкою
    list.innerHTML = '';
    empty.style.display = '';
    pager.innerHTML = '';
    pager.style.display = 'none';
    if (toolbar) toolbar.style.display = 'none';
  } else {
    // ✅ Є оголошення:
    //  - показуємо toolbar з заголовком і коротким описом
    //  - ховаємо empty-state
    empty.style.display = 'none';
    if (toolbar) toolbar.style.display = '';

    const frag = document.createDocumentFragment();
    items.forEach(x => {
      const wrap = document.createElement('div');
      wrap.innerHTML = cardHtml(x);
      frag.appendChild(wrap.firstElementChild);
    });
    list.innerHTML = '';
    list.appendChild(frag);

    renderMyPager(myState.page, myState.total, myState.limit);

    if (scrollTop) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

/* ---- saved listings ---- */
function savedCardHtml(x) {
  const img = x.image || 'https://placehold.co/520x340?text=No+photo';
  const mm  = [x.make, x.model].filter(Boolean).join(' ') || '—';
  const price = x.price_usd ? `$ ${Number(x.price_usd).toLocaleString('en-US')}` : '—';
  const mileage = x.mileage_km ? `${Number(x.mileage_km).toLocaleString('uk-UA')} км` : '—';
  const bodyFuel = [x.body, x.fuel].filter(Boolean).join(' / ') || '—';
  const driveTr  = [x.drive, x.transmission].filter(Boolean).join(' / ') || '—';
  const pressed  = isSaved(x.id);

  return `
  <article class="card">
    <a class="rowh" href="listing-view.html?id=${x.id}">
      <div class="thumb-wrap">
        <button type="button" class="save-btn" data-id="${x.id}" aria-pressed="${pressed}" title="${pressed ? 'У збережених' : 'Зберегти'}">${pressed ? '★' : '☆'}</button>
        <img class="thumb" src="${img}" alt="" loading="lazy" width="260" height="170">
      </div>
      <div class="card-body">
        <h3>${x.title || mm}</h3>
        <div class="badges">
          <span class="badge info">${mm}</span>
          <span class="badge">${x.year || '—'}</span>
          <span class="badge">${mileage}</span>
          <span class="badge good">${price}</span>
        </div>
        <div class="muted">${x.city || '—'} · ${bodyFuel} · ${driveTr}</div>
      </div>
    </a>
  </article>`;
}

async function fetchListing(id) {
  const r = await fetch('api/listings/get.php?id=' + encodeURIComponent(id), { credentials: 'include' });
  const t = await r.text();
  let j;
  try {
    j = JSON.parse(t);
  } catch {
    j = null;
  }
  if (!j || !r.ok || !j.item) return null;
  return j.item;
}

async function loadSaved() {
  const ids = getSavedIds();
  const list  = $('savedList');
  const empty = $('savedEmpty');

  if (!ids.length) {
    list.innerHTML = '';
    empty.style.display = '';
    return;
  }

  empty.style.display = 'none';
  list.innerHTML = '<div class="muted">Завантаження…</div>';

  const items = [];
  for (const id of ids) {
    const it = await fetchListing(id);
    if (it) items.push(it);
  }

  if (!items.length) {
    list.innerHTML = '';
    empty.style.display = '';
    return;
  }

  const frag = document.createDocumentFragment();
  items.forEach(x => {
    const wrap = document.createElement('div');
    wrap.innerHTML = savedCardHtml(x);
    frag.appendChild(wrap.firstElementChild);
  });
  list.innerHTML = '';
  list.appendChild(frag);
}

/* взаємодія з кнопками у збережених */
document.addEventListener('click', (e) => {
  if (!$('savedListings') || $('savedListings').style.display === 'none') return;
  const btn = e.target.closest('.save-btn');
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation();
  const id = btn.dataset.id;
  const pressed = toggleSaved(id);
  btn.setAttribute('aria-pressed', String(pressed));
  btn.textContent = pressed ? '★' : '☆';
  btn.title = pressed ? 'У збережених' : 'Зберегти';
  if (!pressed) {
    btn.closest('article')?.remove();
    if (!getSavedIds().length) {
      $('savedList').innerHTML = '';
      $('savedEmpty').style.display = '';
    }
  }
});

onSavedChange(() => {
  if (!$('savedListings') || $('savedListings').style.display === 'none') return;
  loadSaved();
});

$('clearSavedBtn')?.addEventListener('click', () => {
  clearSaved();
  $('savedList').innerHTML = '';
  $('savedEmpty').style.display = '';
});

/* ---- init ---- */
document.addEventListener('DOMContentLoaded', async () => {
  const me = await apiMe();
  if (!me) {
    // якщо немає користувача – у кабінет не пускаємо
    setSavedUser(null);
    location.href = 'login.html?redirect=' + encodeURIComponent(location.pathname + location.search);
    return;
  }

  // Прив'язуємо saved до конкретного user.id
  setSavedUser(me.id);

  fillProfile(me);

  document.querySelectorAll('#sideMenu .menu-item').forEach(b => {
    b.addEventListener('click', () => setActiveTab(b.dataset.tab));
  });

  $('editBtn').addEventListener('click', () => {
    $('profileView').style.display = 'none';
    $('profileEdit').style.display = '';
  });
  $('cancelEditBtn').addEventListener('click', () => {
    $('profileEdit').style.display = 'none';
    $('profileView').style.display = '';
  });
  $('profileForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = $('savedMsg');
    msg.style.display = 'inline-block';
    setTimeout(() => msg.style.display = 'none', 1500);
  });

  const logoutBtn = $('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await fetch('api/auth/logout.php', { method: 'POST', credentials: 'include' });
      } catch {}
      location.href = 'index.html';
    });
  }

  setActiveTab('profile');
});
