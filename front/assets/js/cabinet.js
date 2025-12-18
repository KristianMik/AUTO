 
import {
  getSavedIds,
  isSaved,
  toggleSaved,
  clearSaved,
  onSavedChange,
  setSavedUser
} from './saved.js';

const $ = (id) => document.getElementById(id);

let currentUser = null;

 
async function apiMe() {
  const r = await fetch('api/auth/me.php', {
    headers: { 'Accept': 'application/json' },
    credentials: 'include'
  });

  const text = await r.text();
  let j;
  try { j = JSON.parse(text); } catch { return null; }

  if (!r.ok) return null;

  if (j.user) return j.user;
  if (j.ok && j.data && j.data.user) return j.data.user;
  if (j.ok && j.user) return j.user;
  return null;
}

 
function fmtUah(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0.00';
  return n.toFixed(2);
}

function fmtPriceUSD(v){
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? ('$ ' + n.toLocaleString('en-US')) : '—';
}

 
function setActiveTab(tab) {
  document.querySelectorAll('#sideMenu .menu-item').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });

  if ($('profileView'))   $('profileView').style.display   = (tab === 'profile')    ? '' : 'none';
  if ($('profileEdit'))   $('profileEdit').style.display   = 'none';
  if ($('myListings'))    $('myListings').style.display    = (tab === 'mylistings') ? '' : 'none';
  if ($('savedListings')) $('savedListings').style.display = (tab === 'saved')      ? '' : 'none';

  if (tab === 'mylistings') loadMyListings(1);
  if (tab === 'saved')      loadSaved();
}

 
function fillProfile(u) {
  if (!u) return;

  const profile = u.profile || {};
  const city  = profile.city  ?? u.city  ?? '';
  const phone = profile.phone ?? u.phone ?? '';
  const pref  = profile.pref  ?? u.pref  ?? '';

   
  const bal = u.balance_uah ?? u.balance ?? 0;

   
  if ($('uName'))    $('uName').textContent  = u.name  || 'користувач';
  if ($('uEmail'))   $('uEmail').textContent = u.email || '';
  if ($('uBalance')) $('uBalance').textContent = fmtUah(bal);

   
  if ($('vName'))    $('vName').textContent  = u.name  || '—';
  if ($('vEmail'))   $('vEmail').textContent = u.email || '—';
  if ($('vCity'))    $('vCity').textContent  = city    || '—';
  if ($('vPhone'))   $('vPhone').textContent = phone   || '—';
  if ($('vPref'))    $('vPref').textContent  = pref    || '—';
  if ($('vBalance')) $('vBalance').textContent = fmtUah(bal) + ' грн';

   
  if ($('name'))  $('name').value  = u.name  || '';
  if ($('city'))  $('city').value  = city    || '';
  if ($('phone')) $('phone').value = phone   || '';
  if ($('pref'))  $('pref').value  = pref    || '';
}

function setBalanceUI(newBal){
  if (!currentUser) currentUser = {};
  currentUser.balance_uah = newBal;
  if ($('uBalance')) $('uBalance').textContent = fmtUah(newBal);
  if ($('vBalance')) $('vBalance').textContent = fmtUah(newBal) + ' грн';
}

 
const MY_LIMIT = 10;
const myState = { page: 1, limit: MY_LIMIT, total: 0, pages: 1 };

function cardHtml(x) {
  const img = x.image || 'https://placehold.co/520x340?text=No+photo';
  const mm  = [x.make, x.model].filter(Boolean).join(' ') || '—';
  const price = fmtPriceUSD(x.price_usd);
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
      </div>
    </a>
  </article>`;
}

function renderMyPager(page, total, limit) {
  const pager = $('myPager');
  if (!pager) return;

  pager.innerHTML = '';
  const pages = Math.max(1, Math.ceil(total / limit));
  myState.pages = pages;

  if (pages <= 1) {
    pager.style.display = 'none';
    return;
  }

  pager.style.display = 'flex';

  const windowPages = (() => {
    const show = new Set([1, pages, page - 2, page - 1, page, page + 1, page + 2]
      .filter(n => n >= 1 && n <= pages));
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

  const res  = await fetch('api/listings/list.php?' + qs.toString(), {
    credentials: 'include'
  });
  const text = await res.text();

  let data;
  try { data = JSON.parse(text); } catch { data = null; }

  const list    = $('myList');
  const empty   = $('myEmpty');
  const pager   = $('myPager');
  const toolbar = $('myToolbar');

  if (!list || !empty || !pager) return;

  if (!data || !res.ok) {
    list.innerHTML =
      `<div class="note danger">Помилка: ${
        (data && data.error)
          ? data.error
          : (text.replace(/<[^>]*>/g, ' ') || ('HTTP ' + res.status))
      }</div>`;
    empty.style.display = 'none';
    pager.innerHTML = '';
    pager.style.display = 'none';
    if (toolbar) toolbar.style.display = '';
    return;
  }

  const items = data.items || [];
  myState.page  = Number(data.page)  || page;
  myState.limit = Number(data.limit) || MY_LIMIT;
  myState.total = Number(data.total ?? 0);

  if (!items.length) {
    list.innerHTML = '';
    empty.style.display = '';
    pager.innerHTML = '';
    pager.style.display = 'none';
    if (toolbar) toolbar.style.display = 'none';
  } else {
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

 
function savedCardHtml(x) {
  const img = x.image || 'https://placehold.co/520x340?text=No+photo';
  const mm  = [x.make, x.model].filter(Boolean).join(' ') || '—';
  const price = fmtPriceUSD(x.price_usd);
  const mileage = x.mileage_km ? `${Number(x.mileage_km).toLocaleString('uk-UA')} км` : '—';
  const bodyFuel = [x.body, x.fuel].filter(Boolean).join(' / ') || '—';
  const driveTr  = [x.drive, x.transmission].filter(Boolean).join(' / ') || '—';
  const pressed  = isSaved(x.id);

  return `
  <article class="card">
    <a class="rowh" href="listing-view.html?id=${x.id}">
      <div class="thumb-wrap">
        <button type="button"
                class="save-btn"
                data-id="${x.id}"
                aria-pressed="${pressed}"
                title="${pressed ? 'У збережених' : 'Зберегти'}">
          ${pressed ? '★' : '☆'}
        </button>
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
  const r = await fetch('api/listings/get.php?id=' + encodeURIComponent(id), {
    credentials: 'include'
  });
  const t = await r.text();
  let j;
  try { j = JSON.parse(t); } catch { j = null; }
  if (!j || !r.ok || !j.item) return null;
  return j.item;
}

async function loadSaved() {
  const ids   = getSavedIds();
  const list  = $('savedList');
  const empty = $('savedEmpty');

  if (!list || !empty) return;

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

 
document.addEventListener('click', (e) => {
   
  const savedSection = $('savedListings');
  if (!savedSection || savedSection.style.display === 'none') return;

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
      if ($('savedList'))  $('savedList').innerHTML = '';
      if ($('savedEmpty')) $('savedEmpty').style.display = '';
    }
  }
});

onSavedChange(() => {
  const savedSection = $('savedListings');
  if (!savedSection || savedSection.style.display === 'none') return;
  loadSaved();
});

$('clearSavedBtn')?.addEventListener('click', () => {
  clearSaved();
  if ($('savedList'))  $('savedList').innerHTML = '';
  if ($('savedEmpty')) $('savedEmpty').style.display = '';
});

 
document.addEventListener('DOMContentLoaded', async () => {
  const me = await apiMe();
  if (!me) {
    setSavedUser(null);
    location.href =
      'login.html?redirect=' + encodeURIComponent(location.pathname + location.search);
    return;
  }

  currentUser = me;

  setSavedUser(me.id);
  fillProfile(me);

  document.querySelectorAll('#sideMenu .menu-item').forEach(b => {
    b.addEventListener('click', () => setActiveTab(b.dataset.tab));
  });

  $('editBtn')?.addEventListener('click', () => {
    if ($('profileView')) $('profileView').style.display = 'none';
    if ($('profileEdit')) $('profileEdit').style.display = '';
  });

  $('cancelEditBtn')?.addEventListener('click', () => {
    if ($('profileEdit')) $('profileEdit').style.display = 'none';
    if ($('profileView')) $('profileView').style.display = '';
  });

  if ($('profileForm')) {
    $('profileForm').addEventListener('submit', async (e) => {
      e.preventDefault();

      const msg = $('savedMsg');
      const btn = e.submitter || $('saveProfileBtn');

      if (btn) btn.disabled = true;
      if (msg) {
        msg.textContent = 'Збереження...';
        msg.className = 'note info';
        msg.style.display = 'inline-block';
      }

      const payload = {
        name:  $('name')  ? $('name').value.trim()  || null : null,
        city:  $('city')  ? $('city').value.trim()  : '',
        phone: $('phone') ? $('phone').value.trim() : '',
        pref:  $('pref')  ? $('pref').value.trim()  : ''
      };

      try {
        const res  = await fetch('api/profile/save.php', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          credentials: 'include',
          body: JSON.stringify(payload)
        });

        const text = await res.text();
        let data;
        try { data = JSON.parse(text); } catch { data = null; }

        const success = res.ok && data && !data.error &&
                        (data.ok === true || !!data.user);

        if (!success) {
          if (msg) {
            msg.textContent = data && data.error
              ? data.error
              : ('Помилка збереження профілю: ' + (text || ('HTTP ' + res.status)));
            msg.className = 'note danger';
          }
          return;
        }

        const updatedUser = data.user || (data.data && data.data.user) || null;
        if (updatedUser) {
          currentUser = updatedUser;
          fillProfile(updatedUser);
        }

        if ($('profileEdit')) $('profileEdit').style.display = 'none';
        if ($('profileView')) $('profileView').style.display = '';

        if (msg) {
          msg.textContent = 'Профіль збережено';
          msg.className = 'note success';
          setTimeout(() => { msg.style.display = 'none'; }, 1500);
        }

      } catch (err) {
        console.error(err);
        if (msg) {
          msg.textContent = 'Помилка мережі: ' + err.message;
          msg.className = 'note danger';
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }

  $('logoutBtn')?.addEventListener('click', async () => {
    try {
      await fetch('api/auth/logout.php', {
        method: 'POST',
        credentials: 'include'
      });
    } catch {}
    location.href = 'index.html';
  });

  setActiveTab('profile');
});
