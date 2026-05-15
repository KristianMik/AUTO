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
  const r = await fetch('api/auth/me.php?v=' + Date.now(), {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      'Cache-Control': 'no-cache'
    },
    credentials: 'include',
    cache: 'no-store'
  });

  const text = await r.text();

  let j;
  try {
    j = JSON.parse(text);
  } catch {
    console.error('me.php не JSON:', text);
    return null;
  }

  if (!r.ok) return null;

  console.log('ME USER:', j);

  if (j.user) return j.user;
  if (j.ok && j.data && j.data.user) return j.data.user;
  if (j.ok && j.user) return j.user;

  return null;
}

function escapeHtml(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function fmtUah(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0.00';
  return n.toFixed(2);
}

function fmtPriceUSD(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? ('$ ' + n.toLocaleString('en-US')) : '—';
}

function isInspector() {
  return currentUser && currentUser.role === 'inspector';
}

function statusText(status) {
  return {
    pending: 'Очікує відповіді інспектора',
    waiting_inspector: 'Очікує інспектора',
    assigned: 'Інспектор прийняв замовлення',
    rejected: 'Відхилено',
    in_progress: 'Перевірка виконується',
    completed: 'Завершено',
    cancelled: 'Скасовано'
  }[status] || status || '—';
}

function statusClass(status) {
  return {
    pending: 'info',
    waiting_inspector: 'info',
    assigned: 'good',
    rejected: 'warn',
    in_progress: 'info',
    completed: 'good',
    cancelled: 'warn',
    good: 'good',
    normal: 'info',
    bad: 'warn',
    not_checked: 'info'
  }[status] || 'info';
}

function conditionText(v) {
  return {
    good: 'Добрий',
    normal: 'Нормальний',
    bad: 'Поганий',
    not_checked: 'Не перевірено'
  }[v] || '—';
}

function setupInspectorAccess() {
  const menu = $('sideMenu');
  const inspectorSection = $('inspectorOrdersView');
  let inspectorBtn = document.querySelector('[data-tab="inspector-orders"]');

  if (isInspector()) {
    if (menu && !inspectorBtn) {
      inspectorBtn = document.createElement('button');
      inspectorBtn.className = 'menu-item';
      inspectorBtn.dataset.tab = 'inspector-orders';
      inspectorBtn.textContent = 'Замовлення інспектора';
      menu.appendChild(inspectorBtn);

      inspectorBtn.addEventListener('click', () => setActiveTab('inspector-orders'));
    }

    if (inspectorSection) inspectorSection.style.display = 'none';
  } else {
    if (inspectorBtn) inspectorBtn.remove();
    if (inspectorSection) inspectorSection.style.display = 'none';
  }
}

function setActiveTab(tab) {
  if (tab === 'inspector-orders' && !isInspector()) {
    tab = 'profile';
  }

  document.querySelectorAll('#sideMenu .menu-item').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });

  if ($('profileView')) $('profileView').style.display = (tab === 'profile') ? '' : 'none';
  if ($('profileEdit')) $('profileEdit').style.display = 'none';
  if ($('myListings')) $('myListings').style.display = (tab === 'mylistings') ? '' : 'none';
  if ($('savedListings')) $('savedListings').style.display = (tab === 'saved') ? '' : 'none';
  if ($('inspectionsView')) $('inspectionsView').style.display = (tab === 'inspections') ? '' : 'none';

  if ($('inspectorOrdersView')) {
    $('inspectorOrdersView').style.display = (tab === 'inspector-orders' && isInspector()) ? '' : 'none';
  }

  if (tab === 'mylistings') loadMyListings(1);
  if (tab === 'saved') loadSaved();
  if (tab === 'inspections') loadMyInspections();
  if (tab === 'inspector-orders' && isInspector()) loadInspectorOrders();
}

function fillProfile(u) {
  if (!u) return;

  const profile = u.profile || {};
  const city = u.city ?? '';
  const phone = profile.phone ?? u.phone ?? '';
  const pref = profile.pref ?? u.pref ?? '';
  const bal = u.balance_uah ?? u.balance ?? 0;

  const inspectorStatsBox = $('inspectorStatsBox');

if (u.role === 'inspector') {
  if (inspectorStatsBox) inspectorStatsBox.style.display = '';

  if ($('vInspectorRating')) {
    $('vInspectorRating').textContent = Number(u.inspector_rating || 0).toFixed(2);
  }

  if ($('vInspectorCompleted')) {
    $('vInspectorCompleted').textContent = u.inspector_completed_orders || 0;
  }
} else {
  if (inspectorStatsBox) inspectorStatsBox.style.display = 'none';
}

  if ($('uName')) $('uName').textContent = u.name || 'користувач';
  if ($('uEmail')) $('uEmail').textContent = u.email || '';
  if ($('uBalance')) $('uBalance').textContent = fmtUah(bal);

  if ($('vName')) $('vName').textContent = u.name || '—';
  if ($('vEmail')) $('vEmail').textContent = u.email || '—';
  if ($('vCity')) $('vCity').textContent = city || '—';
  if ($('vPhone')) $('vPhone').textContent = phone || '—';
  if ($('vPref')) $('vPref').textContent = pref || '—';
  if ($('vBalance')) $('vBalance').textContent = fmtUah(bal) + ' грн';

  if ($('name')) $('name').value = u.name || '';
  if ($('city')) $('city').value = city || '';
  if ($('phone')) $('phone').value = phone || '';
  if ($('pref')) $('pref').value = pref || '';
}

const MY_LIMIT = 10;
const myState = { page: 1, limit: MY_LIMIT, total: 0, pages: 1 };

function cardHtml(x) {
  const img = x.image || 'https://placehold.co/520x340?text=No+photo';
  const mm = [x.make, x.model].filter(Boolean).join(' ') || '—';
  const price = fmtPriceUSD(x.price_usd);
  const mileage = x.mileage_km ? `${Number(x.mileage_km).toLocaleString('uk-UA')} км` : '—';
  const bodyFuel = [x.body, x.fuel].filter(Boolean).join(' / ') || '—';
  const driveTr = [x.drive, x.transmission].filter(Boolean).join(' / ') || '—';

  return `
    <article class="card">
      <a class="rowh" href="listing-view.html?id=${escapeHtml(x.id)}">
        <div class="thumb-wrap">
          <img class="thumb" src="${escapeHtml(img)}" alt="" loading="lazy" width="260" height="170">
        </div>
        <div class="card-body">
          <h3>${escapeHtml(x.title || mm)}</h3>
          <div class="badges">
            <span class="badge info">${escapeHtml(mm)}</span>
            <span class="badge">${escapeHtml(x.year || '—')}</span>
            <span class="badge">${escapeHtml(mileage)}</span>
            <span class="badge good">${escapeHtml(price)}</span>
          </div>
          <div class="muted">${escapeHtml(x.city || '—')} · ${escapeHtml(bodyFuel)} · ${escapeHtml(driveTr)}</div>
        </div>
      </a>
    </article>
  `;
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

  const btn = (label, target, { disabled = false, active = false } = {}) => {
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

  for (let p = 1; p <= pages; p++) {
    btn(String(p), p, { active: p === page });
  }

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

  const res = await fetch('api/listings/list.php?' + qs.toString(), {
    credentials: 'include'
  });

  const text = await res.text();

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }

  const list = $('myList');
  const empty = $('myEmpty');
  const pager = $('myPager');
  const toolbar = $('myToolbar');

  if (!list || !empty || !pager) return;

  if (!data || !res.ok) {
    list.innerHTML = `<div class="note danger">Помилка завантаження оголошень</div>`;
    empty.style.display = 'none';
    pager.innerHTML = '';
    pager.style.display = 'none';
    if (toolbar) toolbar.style.display = '';
    return;
  }

  const items = data.items || [];
  myState.page = Number(data.page) || page;
  myState.limit = Number(data.limit) || MY_LIMIT;
  myState.total = Number(data.total ?? 0);

  if (!items.length) {
    list.innerHTML = '';
    empty.style.display = '';
    pager.innerHTML = '';
    pager.style.display = 'none';
    if (toolbar) toolbar.style.display = 'none';
    return;
  }

  empty.style.display = 'none';
  if (toolbar) toolbar.style.display = '';

  list.innerHTML = items.map(cardHtml).join('');
  renderMyPager(myState.page, myState.total, myState.limit);

  if (scrollTop) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function savedCardHtml(x) {
  const img = x.image || 'https://placehold.co/520x340?text=No+photo';
  const mm = [x.make, x.model].filter(Boolean).join(' ') || '—';
  const price = fmtPriceUSD(x.price_usd);
  const mileage = x.mileage_km ? `${Number(x.mileage_km).toLocaleString('uk-UA')} км` : '—';
  const bodyFuel = [x.body, x.fuel].filter(Boolean).join(' / ') || '—';
  const driveTr = [x.drive, x.transmission].filter(Boolean).join(' / ') || '—';
  const pressed = isSaved(x.id);

  return `
    <article class="card">
      <a class="rowh" href="listing-view.html?id=${escapeHtml(x.id)}">
        <div class="thumb-wrap">
          <button type="button"
                  class="save-btn"
                  data-id="${escapeHtml(x.id)}"
                  aria-pressed="${pressed}">
            ${pressed ? '★' : '☆'}
          </button>
          <img class="thumb" src="${escapeHtml(img)}" alt="" loading="lazy" width="260" height="170">
        </div>
        <div class="card-body">
          <h3>${escapeHtml(x.title || mm)}</h3>
          <div class="badges">
            <span class="badge info">${escapeHtml(mm)}</span>
            <span class="badge">${escapeHtml(x.year || '—')}</span>
            <span class="badge">${escapeHtml(mileage)}</span>
            <span class="badge good">${escapeHtml(price)}</span>
          </div>
          <div class="muted">${escapeHtml(x.city || '—')} · ${escapeHtml(bodyFuel)} · ${escapeHtml(driveTr)}</div>
        </div>
      </a>
    </article>
  `;
}

async function fetchListing(id) {
  const r = await fetch('api/listings/get.php?id=' + encodeURIComponent(id), {
    credentials: 'include'
  });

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
  const list = $('savedList');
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

  list.innerHTML = items.map(savedCardHtml).join('');
}

function inspectionOrderHtml(o) {
  const status = statusText(o.status);
  const cls = statusClass(o.status);
  const title = o.title || o.listing_title || 'Оголошення';
  const inspector = o.inspector_name || '—';
  const date = [o.preferred_date, o.preferred_time].filter(Boolean).join(' ') || '—';

  const hasReview = !!o.review_id;

  return `
    <article class="card inspection-card">
      <div class="card-body">
        <div class="row-between">
          <h3>${escapeHtml(title)}</h3>
          <span class="badge ${escapeHtml(cls)}">${escapeHtml(status)}</span>
        </div>

        <div class="kv mt-2">
          <div class="muted">Інспектор</div><div>${escapeHtml(inspector)}</div>
          <div class="muted">Місто</div><div>${escapeHtml(o.car_city || '—')}</div>
          <div class="muted">Дата</div><div>${escapeHtml(date)}</div>
          <div class="muted">Пакет</div><div>${escapeHtml(o.package_name || o.package_code || '—')}</div>
          <div class="muted">Ціна</div><div>${fmtUah(o.total_price_uah || 0)} грн</div>
          ${
            hasReview
              ? `<div class="muted">Ваш відгук</div><div>⭐ ${escapeHtml(o.review_rating || '—')}</div>`
              : ''
          }
        </div>

        <div class="mt-3" style="display:flex; gap:8px; flex-wrap:wrap">
          <a class="btn" href="listing-view.html?id=${encodeURIComponent(o.listing_id)}">Відкрити авто</a>

          ${
            o.status === 'completed'
              ? `<button class="btn primary report-view-btn" data-order-id="${escapeHtml(o.id)}" type="button">
                  Переглянути звіт
                </button>`
              : ''
          }

          ${
            o.status === 'completed' && !hasReview
              ? `<button class="btn review-open-btn" data-order-id="${escapeHtml(o.id)}" type="button">
                  Залишити відгук
                </button>`
              : ''
          }
        </div>

        <div class="inspection-report-box mt-3" id="clientReport${escapeHtml(o.id)}" style="display:none"></div>
        <div class="inspection-review-box mt-3" id="reviewBox${escapeHtml(o.id)}" style="display:none"></div>
      </div>
    </article>
  `;
}

async function loadMyInspections() {
  const list = $('inspectionsList');
  const empty = $('inspectionsEmpty');

  if (!list) return;

  list.innerHTML = '<div class="muted">Завантаження перевірок…</div>';
  if (empty) empty.style.display = 'none';

  try {
    const res = await fetch('api/inspections/my-orders.php', {
      credentials: 'include',
      headers: { 'Accept': 'application/json' }
    });

    const text = await res.text();

    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }

    if (!res.ok || !data || data.ok === false) {
      list.innerHTML = `<div class="note danger">${escapeHtml(data?.error || 'Помилка завантаження перевірок')}</div>`;
      return;
    }

    const items = data.data || data.items || [];

    if (!items.length) {
      list.innerHTML = '';
      if (empty) empty.style.display = '';
      else list.innerHTML = '<div class="note">У вас ще немає замовлень на перевірку.</div>';
      return;
    }

    list.innerHTML = items.map(inspectionOrderHtml).join('');
  } catch (err) {
    list.innerHTML = `<div class="note danger">Помилка мережі: ${escapeHtml(err.message)}</div>`;
  }
}

function inspectorOrderHtml(o) {
  const status = statusText(o.status);
  const cls = statusClass(o.status);
  const title = o.title || o.listing_title || 'Оголошення';
  const client = o.client_name || '—';
  const date = [o.preferred_date, o.preferred_time].filter(Boolean).join(' ') || '—';

  const actions = [];

  if (o.status === 'pending') {
    actions.push(`<button class="btn primary inspector-action" data-action="accept" data-id="${escapeHtml(o.id)}" type="button">Прийняти</button>`);
    actions.push(`<button class="btn inspector-action" data-action="reject" data-id="${escapeHtml(o.id)}" type="button">Відхилити</button>`);
  }

  if (o.status === 'assigned') {
    actions.push(`<button class="btn primary inspector-action" data-action="start" data-id="${escapeHtml(o.id)}" type="button">Почати перевірку</button>`);
  }

  if (o.status === 'in_progress') {
    actions.push(`<button class="btn primary inspector-report-open" data-id="${escapeHtml(o.id)}" type="button">Заповнити чекліст</button>`);
  }

  if (o.status === 'completed') {
    actions.push(`<button class="btn report-view-btn" data-order-id="${escapeHtml(o.id)}" type="button">Переглянути звіт</button>`);
  }

  return `
    <article class="card inspection-card">
      <div class="card-body">
        <div class="row-between">
          <h3>${escapeHtml(title)}</h3>
          <span class="badge ${escapeHtml(cls)}">${escapeHtml(status)}</span>
        </div>

        <div class="kv mt-2">
          <div class="muted">Клієнт</div><div>${escapeHtml(client)}</div>
          <div class="muted">Місто авто</div><div>${escapeHtml(o.car_city || '—')}</div>
          <div class="muted">Дата</div><div>${escapeHtml(date)}</div>
          <div class="muted">Пакет</div><div>${escapeHtml(o.package_name || o.package_code || '—')}</div>
          <div class="muted">Коментар</div><div>${escapeHtml(o.client_comment || '—')}</div>
        </div>

        <div class="mt-3" style="display:flex; gap:8px; flex-wrap:wrap">
          <a class="btn" href="listing-view.html?id=${encodeURIComponent(o.listing_id)}">Відкрити авто</a>
          ${actions.join('')}
        </div>

        <div class="inspection-report-form mt-3" id="reportForm${escapeHtml(o.id)}" style="display:none"></div>
        <div class="inspection-report-box mt-3" id="clientReport${escapeHtml(o.id)}" style="display:none"></div>
      </div>
    </article>
  `;
}

async function loadInspectorOrders() {
  if (!isInspector()) return;

  const list = $('inspectorOrdersList');
  const empty = $('inspectorOrdersEmpty');

  if (!list) return;

  list.innerHTML = '<div class="muted">Завантаження замовлень інспектора…</div>';
  if (empty) empty.style.display = 'none';

  try {
    const res = await fetch('api/inspections/inspector-orders.php', {
      credentials: 'include',
      headers: { 'Accept': 'application/json' }
    });

    const text = await res.text();

    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }

    if (!res.ok || !data || data.ok === false) {
      list.innerHTML = `<div class="note danger">${escapeHtml(data?.error || 'Помилка завантаження замовлень інспектора')}</div>`;
      return;
    }

    const items = data.data || data.items || [];

    if (!items.length) {
      list.innerHTML = '';
      if (empty) empty.style.display = '';
      else list.innerHTML = '<div class="note">Для вас ще немає замовлень.</div>';
      return;
    }

    list.innerHTML = items.map(inspectorOrderHtml).join('');
  } catch (err) {
    list.innerHTML = `<div class="note danger">Помилка мережі: ${escapeHtml(err.message)}</div>`;
  }
}

async function postFormApi(url, payload) {
  const form = new FormData();

  Object.entries(payload || {}).forEach(([k, v]) => {
    form.append(k, v);
  });

  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    body: form
  });

  const text = await res.text();

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }

  if (!res.ok || !data || data.ok === false) {
    throw new Error((data && data.error) || text || 'Помилка запиту');
  }

  return data;
}

async function handleInspectorAction(action, id) {
  if (!isInspector()) return;

  try {
    if (action === 'accept') {
      await postFormApi('api/inspections/accept.php', { id });
    }

    if (action === 'reject') {
      const reason = prompt('Причина відхилення замовлення:') || '';
      await postFormApi('api/inspections/reject.php', { id, reason });
    }

    if (action === 'start') {
      await postFormApi('api/inspections/start.php', { id });
    }

    await loadInspectorOrders();
  } catch (err) {
    alert('Помилка: ' + err.message);
  }
}

function renderReviewForm(orderId) {
  const box = $('reviewBox' + orderId);
  if (!box) return;

  box.style.display = '';

  box.innerHTML = `
    <div class="section-subtle">
      <h3>Відгук про інспектора</h3>

      <div class="form-row">
        <label>Оцінка</label>
        <select class="input" id="reviewRating${orderId}">
          <option value="5">5 — Відмінно</option>
          <option value="4">4 — Добре</option>
          <option value="3">3 — Нормально</option>
          <option value="2">2 — Погано</option>
          <option value="1">1 — Дуже погано</option>
        </select>
      </div>

      <div class="form-row">
        <label>Коментар</label>
        <textarea class="input" id="reviewComment${orderId}" rows="3" placeholder="Напишіть ваш відгук..."></textarea>
      </div>

      <button class="btn primary save-review-btn" data-order-id="${orderId}" type="button">
        Зберегти відгук
      </button>
    </div>
  `;
}

async function saveReview(orderId) {
  const payload = {
    order_id: orderId,
    rating: Number($('reviewRating' + orderId)?.value || 5),
    comment: $('reviewComment' + orderId)?.value || ''
  };

  try {
    const res = await fetch('api/inspections/review-create.php', {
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
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }

    if (!res.ok || !data || data.ok === false) {
      alert((data && data.error) || text || 'Помилка збереження відгуку');
      return;
    }

    alert('Відгук збережено ✅');
    await loadMyInspections();
  } catch (err) {
    alert('Помилка мережі: ' + err.message);
  }
}

function renderReportForm(orderId) {
  const box = $('reportForm' + orderId);
  if (!box) return;

  box.style.display = '';

  const rows = [
    ['Двигун', 'Загальний стан двигуна'],
    ['Двигун', 'Сторонні шуми'],
    ['Двигун', 'Підтікання масла або рідин'],
    ['Кузов', 'Стан лакофарбового покриття'],
    ['Кузов', 'Сліди ДТП або ремонту'],
    ['Кузов', 'Корозія'],
    ['Ходова', 'Стан підвіски'],
    ['Ходова', 'Стан гальмівної системи'],
    ['Салон', 'Стан сидінь'],
    ['Салон', 'Стан панелі та пластику'],
    ['Електроніка', 'Робота світла'],
    ['Електроніка', 'Помилки на панелі приладів'],
    ['Документи', 'Перевірка VIN'],
    ['Документи', 'Перевірка сервісної історії']
  ];

  box.innerHTML = `
    <div class="section-subtle">
      <h3>Чекліст перевірки</h3>

      <div class="form-row">
        <label>Загальний стан авто</label>
        <select class="input" id="overall${orderId}">
          <option value="good">Добрий</option>
          <option value="normal">Нормальний</option>
          <option value="bad">Поганий</option>
        </select>
      </div>

      ${rows.map((r, idx) => `
        <div class="form-row">
          <label>${escapeHtml(r[0])}: ${escapeHtml(r[1])}</label>

          <select class="input" id="reportStatus${orderId}_${idx}">
            <option value="good">Добрий</option>
            <option value="normal">Нормальний</option>
            <option value="bad">Поганий</option>
            <option value="not_checked">Не перевірено</option>
          </select>

          <textarea class="input"
                    id="reportComment${orderId}_${idx}"
                    rows="2"
                    placeholder="Коментар, наприклад: була замінена деталь, є шум, є сліди ремонту..."></textarea>
        </div>
      `).join('')}

      <div class="form-row">
        <label>Фінальний висновок</label>
        <textarea class="input" id="finalComment${orderId}" rows="4" placeholder="Загальний висновок по авто"></textarea>
      </div>

      <button class="btn primary save-report-btn" data-id="${orderId}" type="button">
        Зберегти звіт
      </button>
    </div>
  `;
}

async function saveReport(orderId) {
  const rows = [
    ['Двигун', 'Загальний стан двигуна'],
    ['Двигун', 'Сторонні шуми'],
    ['Двигун', 'Підтікання масла або рідин'],
    ['Кузов', 'Стан лакофарбового покриття'],
    ['Кузов', 'Сліди ДТП або ремонту'],
    ['Кузов', 'Корозія'],
    ['Ходова', 'Стан підвіски'],
    ['Ходова', 'Стан гальмівної системи'],
    ['Салон', 'Стан сидінь'],
    ['Салон', 'Стан панелі та пластику'],
    ['Електроніка', 'Робота світла'],
    ['Електроніка', 'Помилки на панелі приладів'],
    ['Документи', 'Перевірка VIN'],
    ['Документи', 'Перевірка сервісної історії']
  ];

  const checklist = rows.map((r, idx) => ({
    category: r[0],
    title: r[1],
    condition_status: $('reportStatus' + orderId + '_' + idx)?.value || 'not_checked',
    comment: $('reportComment' + orderId + '_' + idx)?.value || ''
  }));

  const payload = {
    order_id: orderId,
    overall_condition: $('overall' + orderId)?.value || 'normal',
    final_comment: $('finalComment' + orderId)?.value || '',
    checklist
  };

  try {
    const res = await fetch('api/inspections/report-create.php', {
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
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }

    if (!res.ok || !data || data.ok === false) {
      alert((data && data.error) || text || 'Помилка збереження звіту');
      return;
    }

    alert('Звіт створено ✅');
    await loadInspectorOrders();
  } catch (err) {
    alert('Помилка мережі: ' + err.message);
  }
}

document.addEventListener('click', (e) => {
  const savedSection = $('savedListings');

  if (savedSection && savedSection.style.display !== 'none') {
    const btn = e.target.closest('.save-btn');

    if (btn) {
      e.preventDefault();
      e.stopPropagation();

      const id = btn.dataset.id;
      const pressed = toggleSaved(id);

      btn.setAttribute('aria-pressed', String(pressed));
      btn.textContent = pressed ? '★' : '☆';

      if (!pressed) {
        btn.closest('article')?.remove();

        if (!getSavedIds().length) {
          if ($('savedList')) $('savedList').innerHTML = '';
          if ($('savedEmpty')) $('savedEmpty').style.display = '';
        }
      }

      return;
    }
  }

  const reviewOpenBtn = e.target.closest('.review-open-btn');
  if (reviewOpenBtn) {
    e.preventDefault();
    renderReviewForm(reviewOpenBtn.dataset.orderId);
    return;
  }

  const saveReviewBtn = e.target.closest('.save-review-btn');
  if (saveReviewBtn) {
    e.preventDefault();
    saveReview(saveReviewBtn.dataset.orderId);
    return;
  }

  const inspectorAction = e.target.closest('.inspector-action');
  if (inspectorAction) {
    e.preventDefault();
    handleInspectorAction(inspectorAction.dataset.action, inspectorAction.dataset.id);
    return;
  }

  const reportOpen = e.target.closest('.inspector-report-open');
  if (reportOpen) {
    e.preventDefault();
    renderReportForm(reportOpen.dataset.id);
    return;
  }

  const saveReportBtn = e.target.closest('.save-report-btn');
  if (saveReportBtn) {
    e.preventDefault();
    saveReport(saveReportBtn.dataset.id);
    return;
  }
});

onSavedChange(() => {
  const savedSection = $('savedListings');
  if (!savedSection || savedSection.style.display === 'none') return;
  loadSaved();
});

$('clearSavedBtn')?.addEventListener('click', () => {
  clearSaved();
  if ($('savedList')) $('savedList').innerHTML = '';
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
  setupInspectorAccess();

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
        name: $('name') ? $('name').value.trim() || null : null,
        city: $('city') ? $('city').value.trim() : '',
        phone: $('phone') ? $('phone').value.trim() : '',
        pref: $('pref') ? $('pref').value.trim() : ''
      };

      try {
        const res = await fetch('api/profile/save.php', {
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
        try {
          data = JSON.parse(text);
        } catch {
          data = null;
        }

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
          setupInspectorAccess();
        }

        if ($('profileEdit')) $('profileEdit').style.display = 'none';
        if ($('profileView')) $('profileView').style.display = '';

        if (msg) {
          msg.textContent = 'Профіль збережено';
          msg.className = 'note success';
          setTimeout(() => {
            msg.style.display = 'none';
          }, 1500);
        }
      } catch (err) {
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