// listing-detail.js — сторінка перегляду одного оголошення

const viewEl = document.getElementById('view');
const titleEl = document.getElementById('ttl');

// Лайтбокс елементи
const viewer    = document.getElementById('imgViewer');
const viewerImg = document.getElementById('imgViewerImg');
const viewerCap = document.getElementById('imgViewerCap');
const btnPrev   = viewer?.querySelector('.lb-prev');
const btnNext   = viewer?.querySelector('.lb-next');
const btnClose  = viewer?.querySelector('.lb-close');

let images = [];      // масив URL-ів
let current = -1;     // індекс активного фото

function qs(name){
  const v = new URLSearchParams(location.search).get(name);
  return v && v.trim();
}
function nl2br(s){
  if(!s) return '';
  return String(s).replace(/\r\n|\r|\n/g, '\n');
}
function fmtNum(n, locale='uk-UA'){
  if(n === null || n === undefined || n === '') return '';
  const x = Number(n); if(Number.isNaN(x)) return '';
  return x.toLocaleString(locale);
}

function openViewer(i){
  if(!viewer || !images.length) return;
  current = Math.max(0, Math.min(i, images.length - 1));
  const url = images[current];
  viewerImg.src = url;
  viewerCap.innerHTML = `${current+1}/${images.length} · <a href="${url}" target="_blank" rel="noopener">Відкрити у вкладці</a>`;
  viewer.hidden = false;
  document.body.style.overflow = 'hidden';
  btnPrev && (btnPrev.style.display = images.length > 1 ? '' : 'none');
  btnNext && (btnNext.style.display = images.length > 1 ? '' : 'none');
}
function closeViewer(){
  if(!viewer) return;
  viewer.hidden = true;
  document.body.style.overflow = '';
  current = -1;
}
function stepViewer(delta){
  if(viewer?.hidden || !images.length) return;
  current = (current + delta + images.length) % images.length;
  const url = images[current];
  viewerImg.src = url;
  viewerCap.innerHTML = `${current+1}/${images.length} · <a href="${url}" target="_blank" rel="noopener">Відкрити у вкладці</a>`;
}

// Події лайтбокса
btnClose?.addEventListener('click', closeViewer);
btnPrev ?.addEventListener('click', () => stepViewer(-1));
btnNext ?.addEventListener('click', () => stepViewer(+1));
viewer  ?.addEventListener('click', e => { if(e.target === viewer) closeViewer(); });
document.addEventListener('keydown', e=>{
  if(viewer?.hidden) return;
  if(e.key === 'Escape') closeViewer();
  else if(e.key === 'ArrowLeft')  stepViewer(-1);
  else if(e.key === 'ArrowRight') stepViewer(+1);
});

async function load(){
  const id = Number(qs('id'));
  if(!id){
    viewEl.innerHTML = `<div class="card"><div class="card-body">Не передано id оголошення. <a href="listing.html" class="btn">← До списку</a></div></div>`;
    return;
  }

  const res  = await fetch('api/listings/get.php?id=' + encodeURIComponent(String(id)), { credentials:'include' });
  const text = await res.text();

  let data;
  try { data = JSON.parse(text); }
  catch {
    viewEl.innerHTML = `<div class="card"><div class="card-body">Помилка відповіді сервера: ${text.replace(/<[^>]*>/g,' ')}</div></div>`;
    return;
  }

  if(!res.ok){
    viewEl.innerHTML = `<div class="card"><div class="card-body">Помилка: ${data?.error || ('HTTP '+res.status)}</div></div>`;
    return;
  }

  const L = data.listing;
  if(!L){
    viewEl.innerHTML = `<div class="card"><div class="card-body">Оголошення не знайдене.</div></div>`;
    return;
  }

  // Збираємо фото: images[] або поле image
  images = Array.isArray(L.images) && L.images.length ? L.images.slice(0, 50) : (L.image ? [L.image] : []);
  if(!images.length){
    images = ['https://placehold.co/1200x800?text=No+photo'];
  }

  const mm = [L.make, L.model].filter(Boolean).join(' ');
  const ttl = L.title || mm || 'Оголошення';
  if(titleEl) titleEl.textContent = ttl;

  const price = L.price_usd ? `$ ${fmtNum(L.price_usd, 'en-US')}` : '—';
  const mileage = L.mileage_km ? `${fmtNum(L.mileage_km)} км` : '—';
  const bodyFuel = [L.body, L.fuel].filter(Boolean).join(' / ') || '—';
  const driveTr  = [L.drive, L.transmission].filter(Boolean).join(' / ') || '—';
  const loc      = [L.city, L.region].filter(Boolean).join(', ') || (L.city || '—');

  const main = images[0];

  // Рендер
  viewEl.innerHTML = `
    <div class="layout">
      <!-- Галерея -->
      <div>
        <div class="gallery">
          <div class="gallery-main"><img id="gMain" src="${main}" alt=""></div>
          <div id="gThumbs" class="gallery-thumbs">
            ${images.map((u,i)=>`<img src="${u}" data-i="${i}" class="${i===0?'active':''}" alt="">`).join('')}
          </div>
        </div>

        <section class="section mt-2">
          <h3>Опис</h3>
          <div class="desc">${(nl2br(L.description)||'').replace(/</g,'&lt;')}</div>
        </section>
      </div>

      <!-- Бокова панель -->
      <aside class="card">
        <div class="card-body">
          <h2 class="m-0">${ttl}</h2>
          <div class="price-big">${price}</div>

          <div class="badges">
            <span class="badge info">${mm || '—'}</span>
            <span class="badge">${L.year || '—'}</span>
            <span class="badge">${mileage}</span>
            <span class="badge">${bodyFuel}</span>
            <span class="badge">${driveTr}</span>
            <span class="badge">${loc}</span>
          </div>

          <div class="divider"></div>

          <div class="kvs">
            <div class="kv"><small>VIN</small><strong>${L.vin || '—'}</strong></div>
            <div class="kv"><small>Екостандарт</small><strong>${L.euro_class || '—'}</strong></div>
            <div class="kv"><small>Обʼєм</small><strong>${L.engine_capacity_cc ? fmtNum(L.engine_capacity_cc)+' см³' : '—'}</strong></div>
            <div class="kv"><small>Потужність</small><strong>${
              L.engine_power_hp ? fmtNum(L.engine_power_hp)+' к.с.' :
              (L.engine_power_kw ? fmtNum(L.engine_power_kw)+' кВт' : '—')
            }</strong></div>
          </div>

          <div class="divider"></div>

          <div class="mt-1">
            <strong>Продавець:</strong><br>
            <div class="muted">${L.owner_name || '—'}</div>
            ${L.owner_email ? `<a class="btn mt-1" href="mailto:${L.owner_email}">Написати продавцю</a>` : ''}
          </div>
        </div>
      </aside>
    </div>
  `;

  // Події галереї
  const gMain   = document.getElementById('gMain');
  const thumbs  = Array.from(document.querySelectorAll('#gThumbs img'));
  thumbs.forEach(img => {
    img.addEventListener('click', () => {
      const i = Number(img.dataset.i);
      thumbs.forEach(t => t.classList.remove('active'));
      img.classList.add('active');
      gMain.src = images[i];
    });
  });
  gMain?.addEventListener('click', () => {
    const active = document.querySelector('#gThumbs img.active');
    const i = active ? Number(active.dataset.i) : 0;
    openViewer(i);
  });
}

document.addEventListener('DOMContentLoaded', load);
