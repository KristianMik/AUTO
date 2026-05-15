const listEl   = document.getElementById('list');
const pagerEl  = document.getElementById('pagerAll');
const summaryEl= document.getElementById('summary');

const PAGE_LIMIT_ALL = 12;

let lastQuery = null;
let state = { page: 1, limit: PAGE_LIMIT_ALL, total: 0, pages: 1 };

function qs(){ return new URLSearchParams(location.search); }
function setQS(sp){
  const url = location.pathname + (sp.toString() ? ('?' + sp.toString()) : '');
  history.replaceState(null, '', url);
}

function fmtPriceUSD(v){
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? `$ ${n.toLocaleString('en-US')}` : '—';
}

function escapeHtml(s){
  return String(s ?? '')
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'","&#039;");
}

function valueHtml(v){
  if (!v) return '';
  const cls = v.status === 'good' ? 'good'
            : v.status === 'expensive' ? 'danger'
            : 'info';

  const diff = Number(v.diff_pct || 0);
  const diffText = diff === 0
    ? 'на рівні ринку'
    : diff < 0
      ? `${Math.abs(diff)}% дешевше за ринок`
      : `${Math.abs(diff)}% дорожче за ринок`;

  return `
    <div class="value-box ${cls}">
      <div class="value-top">
        <span class="value-pill ${cls}">${escapeHtml(v.label)}</span>
        <span class="value-market">Ринок: ${fmtPriceUSD(v.avg_price_usd)}</span>
      </div>
      <div class="value-note">${escapeHtml(diffText)} · ${escapeHtml(v.sample_count)} схожих авто</div>
    </div>
  `;
}

function cardHtml(x){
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
        <h3>${escapeHtml(x.title || mm)}</h3>
        <div class="badges">
          <span class="badge info">${escapeHtml(mm)}</span>
          <span class="badge">${escapeHtml(x.year || '—')}</span>
          <span class="badge">${escapeHtml(mileage)}</span>
          <span class="badge good">${escapeHtml(price)}</span>
        </div>
        <div class="muted">${escapeHtml(x.city || '—')} · ${escapeHtml(bodyFuel)} · ${escapeHtml(driveTr)}</div>
        ${valueHtml(x.value_score)}
      </div>
    </a>
  </article>`;
}

function renderList(items){
  listEl.innerHTML = '';
  if(!items.length){
    listEl.innerHTML = `<div class="section">Поки що немає оголошень.</div>`;
    return;
  }
  const frag = document.createDocumentFragment();
  items.forEach(x=>{
    const wrap = document.createElement('div');
    wrap.innerHTML = cardHtml(x);
    frag.appendChild(wrap.firstElementChild);
  });
  listEl.appendChild(frag);
}

function pagesWindow(current, total){
  const show = new Set([1, total, current-2, current-1, current, current+1, current+2].filter(n => n>=1 && n<=total));
  const arr = Array.from(show).sort((a,b)=>a-b);
  const out = [];
  for(let i=0;i<arr.length;i++){
    out.push(arr[i]);
    if(i < arr.length-1 && arr[i+1] !== arr[i]+1) out.push('…');
  }
  return out;
}

function renderPager(page, total, limit){
  pagerEl.innerHTML = '';
  const pages = Math.max(1, Math.ceil(total / limit));
  if(pages <= 1) return;

  const sp = qs();
  const btn = (label, target, {disabled=false, active=false, aria=null}={})=>{
    if(label === '…'){
      const span = document.createElement('span');
      span.className = 'page-ellipsis';
      span.textContent = '…';
      pagerEl.appendChild(span);
      return;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'page-btn' + (active ? ' active' : '');
    b.textContent = label;
    if(aria) b.setAttribute('aria-label', aria);
    if(disabled) b.disabled = true;
    b.addEventListener('click', ()=>{
      if(disabled || active) return;
      sp.set('page', String(target));
      setQS(sp);
      loadPage(target, {scrollTop:true});
    });
    pagerEl.appendChild(b);
  };

  btn('⟨', Math.max(1, page-1), {disabled: page<=1, aria:'Попередня сторінка'});
  pagesWindow(page, pages).forEach(p=>{
    if(p === '…') btn('…');
    else btn(String(p), p, {active: p===page, aria:`Сторінка ${p}`});
  });
  btn('⟩', Math.min(pages, page+1), {disabled: page>=pages, aria:'Наступна сторінка'});
}

async function fetchPage(page){
  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_LIMIT_ALL),
    sort: 'new',
    with_total: '1'
  });
  const url = 'api/listings/list.php?' + params.toString();

  lastQuery = url;
  const res  = await fetch(url, { credentials:'include' });
  const text = await res.text();
  if(lastQuery !== url) return null;

  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error(text.replace(/<[^>]*>/g,' ')); }

  if(!res.ok) throw new Error(data?.error || ('HTTP '+res.status));
  return data;
}

function renderSummary(total, page, pages){
  summaryEl.textContent = (total == null) ? 'Завантаження…' : `Усього ${total} • сторінка ${page} із ${pages}`;
}

async function loadPage(page=1, {scrollTop=false} = {}){
  try{
    const data = await fetchPage(page);
    if(!data) return;

    state.page  = Number(data.page)  || page;
    state.limit = Number(data.limit) || PAGE_LIMIT_ALL;
    state.total = Number(data.total ?? 0);
    state.pages = Math.max(1, Math.ceil(state.total / state.limit));

    renderSummary(state.total, state.page, state.pages);
    renderList(data.items || []);
    renderPager(state.page, state.total, state.limit);

    if(scrollTop) listEl.scrollIntoView({behavior:'smooth', block:'start'});
  }catch(ex){
    listEl.innerHTML = `<div class="section">Помилка: ${String(ex.message || ex)}</div>`;
    summaryEl.textContent = 'Помилка';
    pagerEl.innerHTML = '';
  }
}

document.addEventListener('DOMContentLoaded', ()=>{
  const p = Math.max(1, parseInt(qs().get('page') || '1', 10));
  loadPage(p);
});