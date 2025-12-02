// Вивід усіх оголошень з пагінацією по 12 шт на сторінку

const listEl    = document.getElementById('list');
const pagerEl   = document.getElementById('pagerAll');
const summaryEl = document.getElementById('summary');

function cardHtml(x){
  const img       = x.image || 'https://placehold.co/220x150?text=No+photo';
  const mm        = [x.make, x.model].filter(Boolean).join(' ') || '—';
  const price     = x.price_usd   ? `$ ${Number(x.price_usd).toLocaleString('en-US')}` : '—';
  const mileage   = x.mileage_km  ? `${Number(x.mileage_km).toLocaleString('uk-UA')} км` : '—';
  const bodyFuel  = [x.body, x.fuel].filter(Boolean).join(' / ') || '—';
  const driveTr   = [x.drive, x.transmission].filter(Boolean).join(' / ') || '—';
  const title     = x.title || mm;
  const city      = x.city || '—';
  const year      = x.year || '—';

  return `
    <article class="card">
      <div class="rowh">
        <div class="thumb-wrap">
          <img class="thumb" src="${img}" alt="">
        </div>
        <div class="card-body">
          <h3>${title}</h3>
          <div class="badges">
            <span class="badge info">${mm}</span>
            <span class="badge">${year}</span>
            <span class="badge">${mileage}</span>
            <span class="badge good">${price}</span>
          </div>
          <div class="muted">
            ${city} · ${bodyFuel} · ${driveTr}
          </div>
        </div>
      </div>
    </article>
  `;
}

let currentPage = 1;
const limit = 12; // ✅ ТУТ: максимум 12 оголошень на сторінку

let totalItems = 0;
let totalPages = 1;
let loading = false;

async function fetchPage(page){
  if (loading) return;
  loading = true;

  if (summaryEl) summaryEl.textContent = 'Завантаження…';

  const qs = new URLSearchParams({
    page: String(page),
    limit: String(limit)
  });

  let res, text;
  try {
    res  = await fetch('api/listings/list.php?' + qs.toString(), { credentials: 'include' });
    text = await res.text();
  } catch (e) {
    listEl.innerHTML = `<div class="section">Помилка запиту: ${e.message}</div>`;
    if (pagerEl) pagerEl.innerHTML = '';
    if (summaryEl) summaryEl.textContent = 'Помилка завантаження.';
    loading = false;
    return;
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    listEl.innerHTML = `<div class="section">Помилка: ${text.replace(/<[^>]*>/g,' ')}</div>`;
    if (pagerEl) pagerEl.innerHTML = '';
    if (summaryEl) summaryEl.textContent = 'Помилка завантаження.';
    loading = false;
    return;
  }

  if (!res.ok){
    listEl.innerHTML = `<div class="section">Помилка: ${data?.error || ('HTTP '+res.status)}</div>`;
    if (pagerEl) pagerEl.innerHTML = '';
    if (summaryEl) summaryEl.textContent = 'Помилка завантаження.';
    loading = false;
    return;
  }

  const items = data.items || [];

  // Очікується від API: total, page, total_pages (якщо зробиш на бекенді)
  totalItems = typeof data.total === 'number' ? data.total : items.length;
  totalPages = data.total_pages || Math.max(1, Math.ceil(totalItems / limit));
  currentPage = data.page || page;

  if (items.length === 0){
    listEl.innerHTML = `<div class="section">Поки що немає оголошень.</div>`;
    if (pagerEl) pagerEl.innerHTML = '';
    if (summaryEl) summaryEl.textContent = 'Нічого не знайдено.';
    loading = false;
    return;
  }



  listEl.classList.add('cards');
  listEl.innerHTML = items.map(cardHtml).join('');

  if (summaryEl){
    const totalText = totalItems ? `Знайдено ${totalItems} оголошень` : 'Сторінка';
    summaryEl.textContent = `${totalText} · Сторінка ${currentPage} з ${totalPages}`;
  }

  renderPager();
  loading = false;
}

function goToPage(page){
  if (page < 1 || page > totalPages || page === currentPage || loading) return;
  fetchPage(page);
}

function renderPager(){
  if (!pagerEl) return;

  if (totalPages <= 1){
    pagerEl.innerHTML = '';
    return;
  }

  pagerEl.innerHTML = '';

  const makeBtn = (label, page, opts = {}) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'page-btn';
    btn.textContent = label;

    if (opts.disabled) btn.disabled = true;
    if (opts.active)  btn.classList.add('active');

    if (!opts.disabled && !opts.active){
      btn.addEventListener('click', () => goToPage(page));
    }

    pagerEl.appendChild(btn);
  };

  const addPageBtn = (p) => makeBtn(String(p), p, { active: p === currentPage });

  const addEllipsis = () => {
    const span = document.createElement('span');
    span.className = 'page-ellipsis';
    span.textContent = '…';
    pagerEl.appendChild(span);
  };

  // Кнопка "Назад"
  makeBtn('‹', currentPage - 1, { disabled: currentPage === 1 });

  
  if (totalPages <= 7){
    for (let p = 1; p <= totalPages; p++) addPageBtn(p);
  } else {
    addPageBtn(1);

    if (currentPage > 4) addEllipsis();

    const start = Math.max(2, currentPage - 1);
    const end   = Math.min(totalPages - 1, currentPage + 1);

    for (let p = start; p <= end; p++) addPageBtn(p);

    if (currentPage < totalPages - 3) addEllipsis();

    addPageBtn(totalPages);
  }

  // Кнопка "Вперед"
  makeBtn('›', currentPage + 1, { disabled: currentPage === totalPages });
}

document.addEventListener('DOMContentLoaded', () => {
  fetchPage(1);
});
