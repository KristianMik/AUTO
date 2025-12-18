 
const $ = (id) => document.getElementById(id);

function fmtPriceUSD(v){
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? ('$ ' + n.toLocaleString('en-US')) : '—';
}
function fmtKm(v){
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? (n.toLocaleString('uk-UA') + ' км') : '—';
}
function esc(s){
  return String(s ?? '')
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'","&#039;");
}

function cardHtml(it){
  const img = it.image || 'https://placehold.co/1200x800?text=No+photo';
  const mm  = [it.make, it.model].filter(Boolean).join(' ').trim();
  const title = (it.title || mm || 'Оголошення').trim();

  const year = it.year ? String(it.year) : '';
  const city = it.city ? String(it.city) : '';
  const mileage = fmtKm(it.mileage_km);

   
  const line = [city, year, (mileage !== '—' ? mileage : null)].filter(Boolean).join(' • ');

   
  const chips = [];
  if (it.fuel) chips.push(it.fuel);
  if (it.transmission) chips.push(it.transmission);

   
  if (chips.length < 2 && it.year) chips.push('Рік: ' + it.year);
  if (chips.length < 3 && it.mileage_km) chips.push('Пробіг: ' + mileage);

  const chipsHtml = chips.slice(0, 3).map(x => `<span class="feat-chip">${esc(x)}</span>`).join('');

  return `
    <a class="feat-card" href="listing-view.html?id=${encodeURIComponent(it.id)}">
      <div class="feat-img">
        <img src="${esc(img)}" alt="" loading="lazy">
      </div>

      <div class="feat-body">
        <h3 class="feat-name">${esc(title)}</h3>
        <p class="feat-price">${fmtPriceUSD(it.price_usd)}</p>
        <p class="feat-line">${esc(line || ' ')}</p>

        <div class="feat-chips">
          ${chipsHtml}
        </div>
      </div>
    </a>
  `;
}

function updateArrows(){
  const track = $('featTrack');
  const prev = $('featPrev');
  const next = $('featNext');
  if (!track || !prev || !next) return;

  const max = track.scrollWidth - track.clientWidth - 2;
  prev.disabled = track.scrollLeft <= 2;
  next.disabled = track.scrollLeft >= max;
}

function scrollByPage(dir){
  const track = $('featTrack');
  if (!track) return;

  const step = Math.max(260, Math.floor(track.clientWidth * 0.92));
  track.scrollBy({ left: dir * step, behavior: 'smooth' });
}

async function loadFeatured(){
  const msg = $('featMsg');
  const track = $('featTrack');
  if (!msg || !track) return;

  msg.textContent = 'Завантаження…';
  track.innerHTML = '';

  try{
    const r = await fetch('api/listings/featured.php?limit=18', {
      headers: { 'Accept':'application/json' }
    });

    const text = await r.text();
    let j = null;
    try { j = JSON.parse(text); } catch {}

    if (!j || j.ok !== true) {
      throw new Error(j?.error || text || ('HTTP ' + r.status));
    }

    const items = Array.isArray(j.items) ? j.items : [];
    if (!items.length) {
      msg.textContent = 'Поки немає оголошень у слайдері.';
      return;
    }

    msg.textContent = '';
    track.innerHTML = items.map(cardHtml).join('');

    track.scrollLeft = 0;
    updateArrows();

  } catch (e){
    msg.textContent = 'Не вдалося завантажити слайдер: ' + e.message;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const track = $('featTrack');

  $('featPrev')?.addEventListener('click', () => scrollByPage(-1));
  $('featNext')?.addEventListener('click', () => scrollByPage(1));

  track?.addEventListener('scroll', updateArrows, { passive:true });
  window.addEventListener('resize', updateArrows);

  loadFeatured();
});
