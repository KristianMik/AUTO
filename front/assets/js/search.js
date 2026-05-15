import { isSaved, toggleSaved, onSavedChange } from './saved.js';

const listEl    = document.getElementById('list');
const pagerEl   = document.getElementById('pager');
const summaryEl = document.getElementById('summary');
const chipsEl   = document.getElementById('activeChips');
const sortSel   = document.getElementById('sort');
const form      = document.getElementById('filtersForm');
const resetBtn  = document.getElementById('resetBtn');

const PAGE_LIMIT = 5;

let lastQuery = null;
let state = { page: 1, limit: PAGE_LIMIT, total: 0, pages: 1 };

function qs(){ return new URLSearchParams(location.search); }
function setQS(sp){
  const url = location.pathname + (sp.toString() ? ('?' + sp.toString()) : '');
  history.replaceState(null, '', url);
}
function nonEmpty(v){ return v !== null && v !== undefined && String(v).trim() !== ''; }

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
      <div class="value-note">
        ${escapeHtml(diffText)} · ${escapeHtml(v.sample_count)} схожих авто
      </div>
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

function buildApiQS({page=1} = {}){
  const sp = qs();
  const params = new URLSearchParams({
    q: sp.get('q') || '',
    make: sp.get('make') || '',
    model: sp.get('model') || '',
    body: sp.get('body') || '',
    fuel: sp.get('fuel') || '',
    drive: sp.get('drive') || '',
    transmission: sp.get('transmission') || '',
    city: sp.get('city') || '',
    region: sp.get('region') || '',
    year_min: sp.get('year_min') || '',
    year_max: sp.get('year_max') || '',
    price_min: sp.get('price_min') || '',
    price_max: sp.get('price_max') || '',
    mileage_min: sp.get('mileage_min') || '',
    mileage_max: sp.get('mileage_max') || '',
    sort: sp.get('sort') || 'new',
    page: String(page),
    limit: String(PAGE_LIMIT),
    with_total: '1'
  });
  return params;
}

function renderChips(sp){
  chipsEl.innerHTML = '';
  const labels = {
    q:'Пошук', make:'Марка', model:'Модель', body:'Кузов', fuel:'Пальне',
    drive:'Привід', transmission:'КПП', city:'Місто', region:'Область',
    year_min:'Рік від', year_max:'Рік до', price_min:'Ціна від', price_max:'Ціна до',
    mileage_min:'Пробіг від', mileage_max:'Пробіг до'
  };
  Object.keys(labels).forEach(k=>{
    const v = sp.get(k);
    if(nonEmpty(v)){
      const chip = document.createElement('span');
      chip.className = 'chip mini';
      chip.textContent = `${labels[k]}: ${v}`;
      chip.title = 'Скинути цей фільтр';
      chip.style.cursor = 'pointer';
      chip.addEventListener('click', ()=>{
        sp.delete(k);
        sp.set('page','1');
        setQS(sp);
        loadPage(1, {scrollTop:true});
      });
      chipsEl.appendChild(chip);
    }
  });
}

function renderSummary(total, page, pages){
  summaryEl.textContent = (total == null) ? 'Завантаження…' : `Знайдено ${total} оголошень • сторінка ${page} із ${pages}`;
}

function renderList(items){
  listEl.innerHTML = '';
  if(!items.length){
    listEl.innerHTML = `<div class="section">За вибраними фільтрами нічого не знайдено.</div>`;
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
  const apiQs = buildApiQS({page});
  const url = 'api/listings/list.php?' + apiQs.toString();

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

async function loadPage(page=1, {scrollTop=false} = {}){
  try{
    const data = await fetchPage(page);
    if(!data) return;

    state.page  = Number(data.page)  || page;
    state.limit = Number(data.limit) || PAGE_LIMIT;
    state.total = Number(data.total ?? 0);
    state.pages = Math.max(1, Math.ceil(state.total / state.limit));

    renderSummary(state.total, state.page, state.pages);
    renderChips(qs());
    renderList(data.items || []);
    renderPager(state.page, state.total, state.limit);

    if(scrollTop) listEl.scrollIntoView({behavior:'smooth', block:'start'});
  }catch(ex){
    listEl.innerHTML = `<div class="section">Помилка: ${String(ex.message || ex)}</div>`;
    renderSummary(0, 1, 1);
    pagerEl.innerHTML = '';
  }
}

function applyFormToQuery(){
  const sp = qs();
  const fd = new FormData(form);

  ['q','make','model','body','fuel','drive','transmission','city','region',
   'year_min','year_max','price_min','price_max','mileage_min','mileage_max','limit'].forEach(k=> sp.delete(k));

  for(const [k,v] of fd.entries()){
    if(nonEmpty(v)) sp.set(k, String(v).trim());
  }
  if(sortSel && nonEmpty(sortSel.value)) sp.set('sort', sortSel.value); else sp.delete('sort');

  sp.set('page','1');
  setQS(sp);
}
function fillFormFromQuery(){
  const sp = qs();
  form.querySelectorAll('input,select,textarea').forEach(el=>{
    const name = el.name; if(!name) return;
    el.value = sp.get(name) || '';
  });
  if(sortSel) sortSel.value = sp.get('sort') || 'new';
}

listEl.addEventListener('click', (e)=>{
  const btn = e.target.closest('.save-btn');
  if(!btn) return;
  e.preventDefault(); e.stopPropagation();
  const id = btn.dataset.id;
  const pressed = toggleSaved(id);
  btn.setAttribute('aria-pressed', String(pressed));
  btn.textContent = pressed ? '★' : '☆';
  btn.title = pressed ? 'У збережених' : 'Зберегти';
});
onSavedChange(() => {
  document.querySelectorAll('.save-btn[data-id]').forEach(btn=>{
    const pressed = isSaved(btn.dataset.id);
    btn.setAttribute('aria-pressed', String(pressed));
    btn.textContent = pressed ? '★' : '☆';
    btn.title = pressed ? 'У збережених' : 'Зберегти';
  });
});

const SCENARIOS = {
  city:      { body:'hatchback', transmission:'AT', year_min:'2012', mileage_max:'160000', sort:'new' },
  family:    { body:'minivan',   year_min:'2010',   price_max:'15000',             sort:'new' },
  badroads:  { body:'suv',       drive:'AWD',       year_min:'2008', mileage_max:'250000', sort:'new' },
  firstcar:  { body:'hatchback', price_max:'7000',  year_min:'2005', mileage_max:'200000', sort:'new' },
};
function applyScenarioIfAny() {
  const sp = new URLSearchParams(location.search);
  const sc = (sp.get('scenario') || '').trim();
  if (!sc || !SCENARIOS[sc]) return;
  const preset = SCENARIOS[sc];
  Object.entries(preset).forEach(([k,v])=>{ if (!sp.has(k)) sp.set(k, v); });
  sp.delete('scenario');
  sp.set('page','1');
  history.replaceState(null, '', location.pathname + '?' + sp.toString());
}

let qDebounce = null;
form?.q?.addEventListener('input', ()=>{
  if(qDebounce) clearTimeout(qDebounce);
  qDebounce = setTimeout(()=>{
    applyFormToQuery();
    loadPage(1, {scrollTop:true});
  }, 350);
});
form?.addEventListener('submit', (e)=>{
  e.preventDefault();
  applyFormToQuery();
  loadPage(1, {scrollTop:true});
});
resetBtn?.addEventListener('click', ()=>{
  form.reset();
  const sp = new URLSearchParams();
  sp.set('sort', sortSel?.value || 'new');
  sp.set('page','1');
  setQS(sp);
  fillFormFromQuery();
  loadPage(1, {scrollTop:true});
});
sortSel?.addEventListener('change', ()=>{
  const sp = qs();
  if(nonEmpty(sortSel.value)) sp.set('sort', sortSel.value); else sp.delete('sort');
  sp.set('page','1');
  setQS(sp);
  loadPage(1, {scrollTop:true});
});

document.addEventListener('DOMContentLoaded', ()=>{
  applyScenarioIfAny();
  const p = Math.max(1, parseInt(qs().get('page') || '1', 10));
  fillFormFromQuery();
  loadPage(p);
});