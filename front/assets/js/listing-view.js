import { isSaved, toggleSaved, setSavedUser } from './saved.js';

console.info('[listing-view.js] loaded');

const $ = (id) => document.getElementById(id);

const msg  = $('msg');
const view = $('view');

const editBtn    = $('editBtn');
const deleteBtn  = $('deleteBtn');
const featureBtn = $('featureBtn');

let currentUser = null;
let pageListingId = null;
let currentListing = null;

let galleryUrls = [];
let galleryIndex = 0;

let lightboxEl = null;
let lightboxImg = null;
let lightboxCounter = null;
let onKeydownBound = null;

let toastWrap = null;
let similarItemsCache = [];

function toast(type, title, desc, ms = 2600){
  if (!toastWrap){
    toastWrap = document.createElement('div');
    toastWrap.className = 'am-toast-wrap';
    document.body.appendChild(toastWrap);
  }

  const ico = type === 'ok' ? '✓' : type === 'err' ? '!' : 'i';

  const el = document.createElement('div');
  el.className = `am-toast ${type}`;
  el.innerHTML = `
    <div class="ico" aria-hidden="true">${ico}</div>
    <div class="txt">
      <p class="title">${escapeHtml(title || '')}</p>
      <p class="desc">${escapeHtml(desc || '')}</p>
    </div>
    <button class="close" type="button" aria-label="Закрити">✕</button>
  `;

  const close = () => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 170);
  };

  el.querySelector('.close')?.addEventListener('click', close);
  toastWrap.appendChild(el);

  if (ms > 0) setTimeout(close, ms);
}

function escapeHtml(s){
  return String(s ?? '')
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'","&#039;");
}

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

function qsId(){
  const id = new URLSearchParams(location.search).get('id');
  return id && /^\d+$/.test(id) ? Number(id) : null;
}

function fmtPrice(v){
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? ('$ ' + n.toLocaleString('en-US')) : '—';
}

function fmtKm(v){
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? (n.toLocaleString('uk-UA') + ' км') : '—';
}

function safe(v, dash='—'){
  return (v ?? '').toString().trim() || dash;
}

function setMsg(text, kind='warn'){
  if(!msg) return;
  msg.className = 'note ' + (kind === 'err' ? 'danger' : kind);
  msg.textContent = text;
  msg.style.display = 'block';
}

function clearMsg(){
  if(!msg) return;
  msg.style.display = 'none';
}

function getListingId(listing){
  const v =
    listing?.id ??
    listing?.listing_id ??
    listing?.listingId ??
    pageListingId ??
    null;

  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function getOwnerId(listing){
  const v =
    listing?.user_id ??
    listing?.owner_id ??
    listing?.seller_id ??
    listing?.seller_user_id ??
    listing?.userId ??
    listing?.ownerId ??
    listing?.user?.id ??
    listing?.owner?.id ??
    null;

  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function isOwnerOf(listing){
  const meId = Number(currentUser?.id);
  const ownerId = getOwnerId(listing);
  return Number.isFinite(meId) && Number.isFinite(ownerId) && meId === ownerId;
}

function getFeaturedFlag(listing){
  const v =
    listing?.is_featured ??
    listing?.featured ??
    listing?.in_slider ??
    listing?.in_recommended ??
    listing?.isFeatured ??
    listing?.isFeaturedListing ??
    listing?.promoted ??
    listing?.is_promoted ??
    listing?.featured_until ??
    listing?.featuredUntil ??
    null;

  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v > 0;

  if (typeof v === 'string'){
    const s = v.trim().toLowerCase();
    if (s === '1' || s === 'true' || s === 'yes') return true;
    if (s === '0' || s === 'false' || s === 'no' || s === '') return false;
    return true;
  }

  return null;
}

function ensureLightbox(){
  if (lightboxEl) return;

  lightboxEl = document.createElement('div');
  lightboxEl.className = 'am-lightbox';
  lightboxEl.setAttribute('role', 'dialog');
  lightboxEl.setAttribute('aria-modal', 'true');
  lightboxEl.setAttribute('aria-label', 'Перегляд фото');

  lightboxImg = document.createElement('img');
  lightboxImg.className = 'am-lightbox__img';
  lightboxImg.alt = 'Фото оголошення';

  const btnClose = document.createElement('button');
  btnClose.type = 'button';
  btnClose.className = 'am-lightbox__btn am-lightbox__close';
  btnClose.setAttribute('aria-label', 'Закрити');
  btnClose.textContent = '✕';

  const btnPrev = document.createElement('button');
  btnPrev.type = 'button';
  btnPrev.className = 'am-lightbox__btn am-lightbox__prev';
  btnPrev.setAttribute('aria-label', 'Попереднє фото');
  btnPrev.textContent = '‹';

  const btnNext = document.createElement('button');
  btnNext.type = 'button';
  btnNext.className = 'am-lightbox__btn am-lightbox__next';
  btnNext.setAttribute('aria-label', 'Наступне фото');
  btnNext.textContent = '›';

  lightboxCounter = document.createElement('div');
  lightboxCounter.className = 'am-lightbox__counter';

  lightboxEl.appendChild(lightboxImg);
  lightboxEl.appendChild(btnClose);
  lightboxEl.appendChild(btnPrev);
  lightboxEl.appendChild(btnNext);
  lightboxEl.appendChild(lightboxCounter);
  document.body.appendChild(lightboxEl);

  btnClose.addEventListener('click', closeLightbox);
  btnPrev.addEventListener('click', () => stepLightbox(-1));
  btnNext.addEventListener('click', () => stepLightbox(+1));

  lightboxEl.addEventListener('click', (e) => {
    if (e.target === lightboxEl) closeLightbox();
  });

  onKeydownBound = (e) => {
    if (!lightboxEl.classList.contains('open')) return;
    if (e.key === 'Escape') { e.preventDefault(); closeLightbox(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(+1); }
  };

  document.addEventListener('keydown', onKeydownBound);
}

function openLightbox(i){
  ensureLightbox();
  if (!Array.isArray(galleryUrls) || !galleryUrls.length) return;

  galleryIndex = clampIndex(i, galleryUrls.length);
  setLightboxImage(galleryIndex);

  lightboxEl.classList.add('open');
  document.documentElement.style.overflow = 'hidden';
}

function closeLightbox(){
  if (!lightboxEl) return;
  lightboxEl.classList.remove('open');
  document.documentElement.style.overflow = '';
}

function stepLightbox(delta){
  if (!galleryUrls.length) return;
  galleryIndex = clampIndex(galleryIndex + delta, galleryUrls.length);
  setLightboxImage(galleryIndex);
}

function setLightboxImage(i){
  if (!lightboxImg) return;
  lightboxImg.src = galleryUrls[i];
  if (lightboxCounter) {
    lightboxCounter.textContent = `${i + 1} / ${galleryUrls.length}`;
  }
}

function clampIndex(i, n){
  if (n <= 0) return 0;
  return (i % n + n) % n;
}

function renderBadges(x){
  const mm = [x.make, x.model].filter(Boolean).join(' ');
  $('topBadges').innerHTML = `
    <span class="badge info">${escapeHtml(mm || '—')}</span>
    <span class="badge">${escapeHtml(x.year || '—')}</span>
  `;
}

function renderSpecs(x){
  const S = $('specs');
  const row = (k,v) => {
    if(!v && v !== 0) return '';
    return `<div class="muted">${escapeHtml(k)}</div><div>${escapeHtml(v)}</div>`;
  };

  S.innerHTML = [
    row('Марка/Модель', [x.make, x.model].filter(Boolean).join(' ') || '—'),
    row('Рік', x.year || '—'),
    row('Кузов', x.body || '—'),
    row('Паливо', x.fuel || '—'),
    row('Привід', x.drive || '—'),
    row('КПП', x.transmission || '—'),
    row('Пробіг', fmtKm(x.mileage_km)),
    row('Обʼєм', x.engine_capacity_cc ? (x.engine_capacity_cc + ' см³') : ''),
    row('Потужність', x.engine_power_hp ? (x.engine_power_hp + ' к.с.') : (x.engine_power_kw ? (x.engine_power_kw + ' кВт') : '')),
    row('Витрата (місто)', x.consumption_city ? (x.consumption_city + ' л/100км') : ''),
    row('Витрата (траса)', x.consumption_highway ? (x.consumption_highway + ' л/100км') : ''),
    row('Витрата (зміш.)', x.consumption_mixed ? (x.consumption_mixed + ' л/100км') : ''),
    row('Колір кузова', x.color_ext || ''),
    row('Колір салону', x.color_int || ''),
    row('Місць', x.seats || ''),
    row('Дверей', x.doors || ''),
    row('VIN', x.vin_public && x.vin ? x.vin : (x.vin ? 'приховано' : '')),
    row('Екостандарт', x.euro_class || ''),
    row('ТО дійсне до', x.inspection_valid || ''),
    row('Страховка до', x.insurance_valid || ''),
    row('Власників', x.owners_count || ''),
    row('Ключі', x.keys_count || '')
  ].filter(Boolean).join('');
}

function renderRightCol(x){
  $('price').textContent = fmtPrice(x.price_usd);
  $('city').textContent = safe(x.city);
  $('mileage').textContent = fmtKm(x.mileage_km);
  $('bfuel').textContent = [x.body, x.fuel].filter(Boolean).join(' / ') || '—';
  $('dtr').textContent = [x.drive, x.transmission].filter(Boolean).join(' / ') || '—';

  const feats = Array.isArray(x.features) ? x.features : [];
  if (feats.length){
    $('features').innerHTML = feats.map(f => `<span class="chip">${escapeHtml(f)}</span>`).join('');
    $('featuresWrap').style.display = '';
  } else {
    $('featuresWrap').style.display = 'none';
  }

  $('sellerType').textContent = ({ private:'Приватна особа', dealer:'Дилер/салон', broker:'Посередник' })[x.seller_type] || '—';
  $('contactPhone').textContent = x.contact_phone || '—';
  $('contactEmail').textContent = x.contact_email || '—';
  $('contactHours').textContent = x.contact_hours || '—';

  const ms = [];
  if (x.contact_telegram) ms.push('Telegram: ' + x.contact_telegram);
  if (x.contact_viber) ms.push('Viber: ' + x.contact_viber);
  if (x.contact_whatsapp) ms.push('WhatsApp: ' + x.contact_whatsapp);
  $('messengers').textContent = ms.join(', ') || '—';

  if (x.contact_phone){
    $('btnCall').href = 'tel:' + x.contact_phone.replace(/\s+/g,'');
    $('btnCall').classList.remove('disabled');
  } else {
    $('btnCall').classList.add('disabled');
    $('btnCall').href = '#';
  }

  if (x.contact_telegram){
    $('btnTg').style.display = '';
    const h = x.contact_telegram.replace(/^@/,'');
    $('btnTg').href = 'https://t.me/' + encodeURIComponent(h);
  } else {
    $('btnTg').style.display = 'none';
  }

  if (x.contact_viber){
    $('btnViber').style.display = '';
    $('btnViber').href = 'viber://chat?number=' + encodeURIComponent(x.contact_viber);
  } else {
    $('btnViber').style.display = 'none';
  }

  if (x.contact_whatsapp){
    $('btnWa').style.display = '';
    const w = x.contact_whatsapp.replace(/\D/g,'');
    $('btnWa').href = 'https://wa.me/' + w;
  } else {
    $('btnWa').style.display = 'none';
  }
}

function goToSimilar(){
  const wrap = $('similarWrap');
  if (!wrap || wrap.style.display === 'none') return;

  if (similarItemsCache.length === 1 && similarItemsCache[0]?.id) {
    location.href = `listing-view.html?id=${encodeURIComponent(similarItemsCache[0].id)}`;
    return;
  }

  wrap.scrollIntoView({ behavior:'smooth', block:'start' });
}

function renderValueScore(v){
  const wrap = $('valueScoreWrap');
  const badge = $('valueScoreBadge');
  const market = $('valueScoreMarket');
  const diff = $('valueScoreDiff');
  const note = $('valueScoreNote');
  const action = $('valueScoreAction');

  if (!wrap || !badge || !market || !diff || !note) return;

  if (!v) {
    wrap.style.display = 'none';
    return;
  }

  wrap.style.display = '';
  badge.className = 'value-pill ' + (
    v.status === 'good' ? 'good' :
    v.status === 'expensive' ? 'danger' : 'info'
  );
  badge.textContent = v.label || 'Оцінка';

  market.textContent = fmtPrice(v.avg_price_usd);

  const d = Number(v.diff_pct || 0);
  diff.textContent = d === 0
    ? 'На рівні ринку'
    : d < 0
      ? `${Math.abs(d)}% дешевше за ринок`
      : `${Math.abs(d)}% дорожче за ринок`;

  note.textContent = `${v.note || ''} · ${v.sample_count || 0} схожих авто`;

  if (action) {
    const count = Number(v.sample_count || 0);
    if (count > 0) {
      action.style.display = '';
      action.textContent = count === 1
        ? 'Перейти до схожого оголошення'
        : 'Переглянути схожі авто';
      action.onclick = goToSimilar;
    } else {
      action.style.display = 'none';
    }
  }
}

function renderDesc(x){
  if (x.description && x.description.trim()){
    $('description').textContent = x.description.trim();
    $('descWrap').style.display = '';
  } else {
    $('descWrap').style.display = 'none';
  }
}

function renderGallery(images){
  const hero = $('hero');
  const thumbs = $('thumbs');
  thumbs.innerHTML = '';

  const urls = (images && images.length)
    ? images
    : ['https://placehold.co/1200x675?text=No+photo'];

  galleryUrls = urls.slice();
  galleryIndex = 0;

  function setHero(i){
    galleryIndex = clampIndex(i, galleryUrls.length);
    hero.src = galleryUrls[galleryIndex];

    [...thumbs.querySelectorAll('img')].forEach((el, idx) => {
      el.classList.toggle('active', idx === galleryIndex);
    });
  }

  hero.style.cursor = 'zoom-in';
  hero.addEventListener('click', (e) => {
    e.preventDefault();
    openLightbox(galleryIndex);
  });

  galleryUrls.forEach((u, i) => {
    const img = new Image();
    img.alt = 'Фото ' + (i + 1);

    img.addEventListener('click', (e) => {
      e.preventDefault();
      setHero(i);
      openLightbox(i);
    });

    img.addEventListener('error', () => { img.remove(); });

    img.src = u;
    thumbs.appendChild(img);
  });

  setHero(0);

  hero.addEventListener('error', () => {
    hero.src = 'https://placehold.co/1200x675?text=No+photo';
  }, { once:true });
}

function similarCardHtml(x){
  const img = x.image || 'https://placehold.co/520x340?text=No+photo';
  const mm  = [x.make, x.model].filter(Boolean).join(' ') || '—';
  const price = fmtPrice(x.price_usd);
  const mileage = fmtKm(x.mileage_km);

  return `
    <a class="similar-card" href="listing-view.html?id=${x.id}">
      <div class="similar-thumb-wrap">
        <img class="similar-thumb" src="${escapeHtml(img)}" alt="" loading="lazy">
      </div>
      <div class="similar-body">
        <h4>${escapeHtml(x.title || mm)}</h4>
        <div class="badges">
          <span class="badge info">${escapeHtml(mm)}</span>
          <span class="badge">${escapeHtml(x.year || '—')}</span>
          <span class="badge good">${escapeHtml(price)}</span>
        </div>
        <div class="muted">${escapeHtml(x.city || '—')} · ${escapeHtml(mileage)}</div>
      </div>
    </a>
  `;
}

async function loadSimilar(listingId){
  const wrap = $('similarWrap');
  const list = $('similarList');
  if (!wrap || !list || !listingId) return;

  similarItemsCache = [];

  try {
    const res = await fetch(`api/listings/similar.php?id=${encodeURIComponent(listingId)}&limit=4`, {
      credentials: 'include'
    });

    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch {}

    if (!res.ok || !data || !data.ok) {
      wrap.style.display = 'none';
      return;
    }

    const items = Array.isArray(data.items) ? data.items : [];
    similarItemsCache = items;

    if (!items.length) {
      wrap.style.display = 'none';
      return;
    }

    list.innerHTML = items.map(similarCardHtml).join('');
    wrap.style.display = '';
  } catch {
    wrap.style.display = 'none';
  }
}

function setupSaveToggle(listingId){
  const btn = $('saveBtn');
  if (!btn) return;

  const setBtn = (pressed) => {
    btn.setAttribute('aria-pressed', String(pressed));
    btn.setAttribute('aria-label', pressed ? 'Прибрати зі збережених' : 'Додати в збережені');
    btn.innerHTML = pressed
      ? '<span class="star">★</span> У збережених'
      : '<span class="star">☆</span> Додати в збережені';
  };

  const sync = () => setBtn(isSaved(listingId));

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    toggleSaved(listingId);
    sync();
    btn.classList.add('pulse');
    setTimeout(() => btn.classList.remove('pulse'), 450);
  });

  window.addEventListener('saved:change', sync);
  sync();
}

async function apiDeleteListing(id){
  const res = await fetch('api/listings/delete.php', {
    method: 'POST',
    headers: { 'Content-Type':'application/json', 'Accept':'application/json' },
    credentials:'include',
    body: JSON.stringify({ id })
  });

  let data = null;
  try { data = await res.json(); } catch {}

  if (!res.ok || !data || !data.ok){
    const err = (data && data.error) ? data.error : ('HTTP ' + res.status);
    throw new Error(err);
  }
}

async function apiAddToSlider(listingId){
  const id = Number(listingId);
  if (!Number.isFinite(id) || id <= 0) {
    throw new Error('Не вдалося визначити ID оголошення. Онови сторінку і спробуй ще раз.');
  }

  const res = await fetch('api/listings/feature.php', {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json; charset=UTF-8'
    },
    credentials: 'include',
    body: JSON.stringify({ listing_id: id })
  });

  const raw = await res.text();
  let data = null;
  try { data = JSON.parse(raw); } catch {}

  if (!res.ok || !data || data.ok === false){
    throw new Error((data && (data.error || data.message)) || raw || ('HTTP ' + res.status));
  }

  return data;
}

function setFeaturedUi(isFeatured){
  if (!featureBtn) return;

  if (isFeatured){
    featureBtn.classList.add('is-featured');
    featureBtn.setAttribute('aria-label', 'Вже у рекомендованих');
    featureBtn.title = 'Вже у рекомендованих';
    featureBtn.disabled = true;
  } else {
    featureBtn.classList.remove('is-featured');
    featureBtn.setAttribute('aria-label', 'Додати в рекомендовані');
    featureBtn.title = 'Додати в рекомендовані';
    featureBtn.disabled = false;
  }
}

function setupOwnerActions(listing){
  if (!editBtn && !deleteBtn && !featureBtn) return;

  const owner = isOwnerOf(listing);
  if (!owner){
    if (editBtn) editBtn.style.display = 'none';
    if (deleteBtn) deleteBtn.style.display = 'none';
    if (featureBtn) featureBtn.style.display = 'none';
    return;
  }

  const listingId = getListingId(listing);

  if (editBtn) editBtn.style.display = '';
  if (deleteBtn) deleteBtn.style.display = '';
  if (featureBtn) featureBtn.style.display = listingId ? '' : 'none';

  if (editBtn && listingId){
    editBtn.href = 'add-listing.html?id=' + encodeURIComponent(listingId);
  }

  if (deleteBtn && listingId){
    deleteBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      if (!confirm('Ви впевнені, що хочете видалити це оголошення? Цю дію не можна скасувати.')) return;

      deleteBtn.disabled = true;
      const oldHtml = deleteBtn.innerHTML;
      deleteBtn.innerHTML = '⏳';

      try{
        await apiDeleteListing(listingId);
        location.href = 'listing.html?deleted=1';
      }catch(err){
        deleteBtn.disabled = false;
        deleteBtn.innerHTML = oldHtml;
        toast('err', 'Не вдалося видалити', err?.message || 'Спробуй ще раз трохи пізніше.', 3200);
      }
    }, { once:true });
  }

  if (featureBtn && listingId){
    featureBtn.addEventListener('click', async (e) => {
      e.preventDefault();

      if (!isOwnerOf(currentListing)){
        toast('err', 'Недоступно', 'Додавати в рекомендовані може лише власник оголошення.', 3200);
        return;
      }

      if (featureBtn.classList.contains('is-featured') || featureBtn.disabled){
        toast('info', 'Вже у рекомендованих', 'Це оголошення вже додане у “Рекомендовані”.', 2400);
        return;
      }

      featureBtn.disabled = true;
      const oldHtml = featureBtn.innerHTML;
      featureBtn.innerHTML = '⏳';

      try{
        const data = await apiAddToSlider(listingId);
        setFeaturedUi(true);
        toast('ok', 'Додано в рекомендовані', data?.message || 'Готово! Оголошення зʼявиться у слайдері.', 2600);
      }catch(err){
        const m = (err?.message || '').toLowerCase();
        if (/(вже|already|exists|додано)/i.test(m)) {
          setFeaturedUi(true);
          toast('info', 'Вже у рекомендованих', 'Це оголошення вже було додане раніше.', 2600);
        } else {
          featureBtn.disabled = false;
          toast('err', 'Не вдалося додати', err?.message || 'Перевір авторизацію і спробуй ще раз.', 3200);
        }
      }finally{
        if (!featureBtn.classList.contains('is-featured')) featureBtn.disabled = false;
        featureBtn.innerHTML = oldHtml;
      }
    }, { once:true });
  }
}

async function load(){
  const id = qsId();
  pageListingId = id;

  if (!id){
    setMsg('Не передано id оголошення', 'err');
    return;
  }

  clearMsg();
  setMsg('Завантаження…', 'info');

  const res = await fetch('api/listings/get.php?id=' + encodeURIComponent(id), {
    credentials:'include'
  });
  const text = await res.text();

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    setMsg('Помилка формату відповіді: ' + text.replace(/<[^>]*>/g,' '), 'err');
    return;
  }

  if (!res.ok){
    setMsg(data?.error || ('HTTP ' + res.status), 'err');
    return;
  }

  if (!data?.item){
    setMsg('Оголошення не знайдено', 'err');
    return;
  }

  const x = data.item;
  const listingId = getListingId(x) ?? id;

  currentListing = { ...x, id: listingId };

  $('title').textContent = x.title || [x.make, x.model, x.year].filter(Boolean).join(' ') || 'Оголошення';
  renderBadges(x);
  renderSpecs(x);
  renderRightCol(x);
  renderDesc(x);
  renderGallery(x.images || []);
  await loadSimilar(listingId);
  renderValueScore(x.value_score);

  setupSaveToggle(listingId);
  setupOwnerActions(currentListing);

  const featured = getFeaturedFlag(x);
  if (featured !== null) {
    setFeaturedUi(Boolean(featured));
  } else {
    setFeaturedUi(false);
  }

  clearMsg();
  view.style.display = '';
}

document.addEventListener('DOMContentLoaded', async () => {
  currentUser = await apiMe();
  setSavedUser(currentUser?.id ?? null);
  await load();
});