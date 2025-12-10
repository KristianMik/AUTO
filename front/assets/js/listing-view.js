// assets/js/listing-view.js
import { isSaved, toggleSaved, setSavedUser } from './saved.js';

console.info('[listing-view.js] loaded');

const $ = (id) => document.getElementById(id);
const msg  = $('msg');
const view = $('view');

// поточний користувач
let currentUser = null;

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

/* ---- helpers ---- */
function qsId(){
  const id = new URLSearchParams(location.search).get('id');
  return id && /^\d+$/.test(id) ? Number(id) : null;
}
function fmtPrice(v){ return v ? ('$ ' + Number(v).toLocaleString('en-US')) : '—'; }
function fmtKm(v){ return v ? (Number(v).toLocaleString('uk-UA') + ' км') : '—'; }
function safe(v, dash='—'){ return (v ?? '').toString().trim() || dash; }

function setMsg(text, kind='warn'){
  msg.className = 'note ' + (kind==='err'?'danger':kind);
  msg.textContent = text;
  msg.style.display = 'block';
}
function clearMsg(){ msg.style.display = 'none'; }

function renderBadges(x){
  const mm = [x.make, x.model].filter(Boolean).join(' ');
  $('topBadges').innerHTML = `
    <span class="badge info">${mm || '—'}</span>
    <span class="badge">${x.year || '—'}</span>
  `;
}

function renderSpecs(x){
  const S = $('specs');
  const row = (k,v) => {
    if(!v && v!==0) return '';
    return `<div class="muted">${k}</div><div>${v}</div>`;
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
    row('Потужність', x.engine_power_hp ? (x.engine_power_hp + ' к.с.') : (x.engine_power_kw ? (x.engine_power_kw+' кВт') : '')),
    row('Витрата (місто)', x.consumption_city ? (x.consumption_city+' л/100км') : ''),
    row('Витрата (траса)', x.consumption_highway ? (x.consumption_highway+' л/100км') : ''),
    row('Витрата (зміш.)', x.consumption_mixed ? (x.consumption_mixed+' л/100км') : ''),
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
  $('dtr').textContent   = [x.drive, x.transmission].filter(Boolean).join(' / ') || '—';

  const feats = (x.features && Array.isArray(x.features)) ? x.features : [];
  if(feats.length){
    $('features').innerHTML = feats.map(f => `<span class="chip">${f}</span>`).join('');
    $('featuresWrap').style.display = '';
  }

  $('sellerType').textContent = ({private:'Приватна особа', dealer:'Дилер/салон', broker:'Посередник'})[x.seller_type] || '—';
  $('contactPhone').textContent = x.contact_phone || '—';
  $('contactEmail').textContent = x.contact_email || '—';
  $('contactHours').textContent = x.contact_hours || '—';
  const ms = [];
  if(x.contact_telegram) ms.push('Telegram: '+x.contact_telegram);
  if(x.contact_viber)    ms.push('Viber: '+x.contact_viber);
  if(x.contact_whatsapp) ms.push('WhatsApp: '+x.contact_whatsapp);
  $('messengers').textContent = ms.join(', ') || '—';

  if(x.contact_phone){
    $('btnCall').href = 'tel:' + x.contact_phone.replace(/\s+/g,'');
  } else {
    $('btnCall').classList.add('disabled');
    $('btnCall').href = '#';
  }
  if(x.contact_telegram){
    $('btnTg').style.display = '';
    const h = x.contact_telegram.replace(/^@/,'');
    $('btnTg').href = 'https://t.me/' + encodeURIComponent(h);
  }
  if(x.contact_viber){
    $('btnViber').style.display = '';
    $('btnViber').href = 'viber://chat?number=' + encodeURIComponent(x.contact_viber);
  }
  if(x.contact_whatsapp){
    $('btnWa').style.display = '';
    const w = x.contact_whatsapp.replace(/\D/g,'');
    $('btnWa').href = 'https://wa.me/' + w;
  }
}

function renderDesc(x){
  if(x.description && x.description.trim()){
    $('description').textContent = x.description.trim();
    $('descWrap').style.display = '';
  }
}

function renderGallery(images){
  const hero = $('hero');
  const thumbs = $('thumbs');
  thumbs.innerHTML = '';
  const urls = (images && images.length) ? images : ['https://placehold.co/1200x675?text=No+photo'];

  let current = 0;
  function setHero(i){
    current = i;
    hero.src = urls[i];
    [...thumbs.querySelectorAll('img')].forEach((el,idx)=> el.classList.toggle('active', idx===i));
  }

  urls.forEach((u,i)=>{
    const img = new Image();
    img.alt = 'Фото ' + (i+1);
    img.addEventListener('click', ()=> setHero(i));
    img.addEventListener('error', ()=> img.remove());
    img.src = u;
    thumbs.appendChild(img);
  });
  setHero(0);

  hero.addEventListener('error', ()=>{
    hero.src = 'https://placehold.co/1200x675?text=No+photo';
  }, {once:true});
}

/* ---- Saved toggle on details ---- */
function setupSaveToggle(listingId){
  const btn = $('saveBtn');
  if(!btn) return;

  const setBtn = (pressed) => {
    btn.setAttribute('aria-pressed', String(pressed));
    btn.setAttribute('aria-label', pressed ? 'Прибрати зі збережених' : 'Додати в збережені');
    btn.innerHTML = pressed
      ? '<span class="star">★</span> У збережених'
      : '<span class="star">☆</span> Додати в збережені';
  };

  const sync = () => setBtn(isSaved(listingId));

  btn.addEventListener('click', (e)=>{
    e.preventDefault();
    toggleSaved(listingId);
    sync();
    btn.classList.add('pulse');
    setTimeout(()=> btn.classList.remove('pulse'), 450);
  });

  window.addEventListener('saved:change', sync);
  sync();
}

/* ---- DELETE API ---- */
async function apiDeleteListing(id){
  const res = await fetch('api/listings/delete.php', {
    method: 'POST',
    headers: {
      'Content-Type':'application/json',
      'Accept':'application/json'
    },
    credentials:'include',
    body: JSON.stringify({ id })
  });

  let data = null;
  try { data = await res.json(); } catch {}

  if(!res.ok || !data || !data.ok){
    const err = (data && data.error) ? data.error : ('HTTP ' + res.status);
    throw new Error(err);
  }
}

/* ---- Кнопки "Редагувати" та "Видалити" (тільки для власника) ---- */
function setupOwnerActions(listing){
  const editBtn = $('editBtn');
  const deleteBtn = $('deleteBtn');
  if(!editBtn || !deleteBtn) return;

  const me = currentUser;
  // на бекенді має бути поле user_id (якщо інше — підлаштуй тут)
  const ownerId = listing.user_id ?? listing.owner_id ?? listing.seller_id ?? null;

  if(!me || !ownerId || Number(me.id) !== Number(ownerId)){
    editBtn.style.display = 'none';
    deleteBtn.style.display = 'none';
    return;
  }

  // показуємо кнопки
  editBtn.style.display = '';
  deleteBtn.style.display = '';

  // сторінка редагування: використовуємо той самий шаблон, що й додавання,
  // просто на add-listing.html читаємо ?id і підтягуємо існуючі дані
  editBtn.href = 'add-listing.html?id=' + encodeURIComponent(listing.id);

  deleteBtn.addEventListener('click', async (e)=>{
    e.preventDefault();
    if(!confirm('Ви впевнені, що хочете видалити це оголошення? Цю дію не можна скасувати.')) return;

    deleteBtn.disabled = true;
    const oldText = deleteBtn.textContent;
    deleteBtn.textContent = 'Видалення…';

    try{
      await apiDeleteListing(listing.id);
      // після успішного видалення — повертаємося до списку
      location.href = 'listing.html?deleted=1';
    }catch(err){
      deleteBtn.disabled = false;
      deleteBtn.textContent = oldText;
      setMsg(err.message || 'Не вдалося видалити оголошення', 'err');
    }
  }, { once:true });
}

/* ---- Завантаження оголошення ---- */
async function load(){
  const id = qsId();
  if(!id){
    setMsg('Не передано id оголошення', 'err');
    return;
  }
  clearMsg();
  setMsg('Завантаження…', 'info');

  const res  = await fetch('api/listings/get.php?id='+encodeURIComponent(id), { credentials:'include' });
  const text = await res.text();
  let data;
  try{ data = JSON.parse(text); }catch{
    setMsg('Помилка формату відповіді: ' + text.replace(/<[^>]*>/g,' '), 'err');
    return;
  }
  if(!res.ok){
    setMsg(data?.error || ('HTTP '+res.status), 'err');
    return;
  }
  if(!data?.item){
    setMsg('Оголошення не знайдено', 'err');
    return;
  }

  const x = data.item;
  $('title').textContent = x.title || [x.make, x.model, x.year].filter(Boolean).join(' ') || 'Оголошення';
  renderBadges(x);
  renderSpecs(x);
  renderRightCol(x);
  renderDesc(x);
  renderGallery(x.images || []);

  setupSaveToggle(x.id);
  setupOwnerActions(x); // 👈 показати/налаштувати кнопки редагування/видалення

  clearMsg();
  view.style.display = '';
}

/* ---- старт ---- */
document.addEventListener('DOMContentLoaded', async () => {
  currentUser = await apiMe();
  setSavedUser(currentUser?.id ?? null);
  await load();
});
