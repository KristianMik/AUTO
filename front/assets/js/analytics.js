console.info('[analytics.js] loaded');

const NEAR_PAGE_SIZE = 5;
const NEAR_TOP_LIMIT = 15;

const nearState = {
  cars: [],
  page: 1,
  userLocation: null
};


const $ = (id) => document.getElementById(id);

function escHtml(s){
  return String(s ?? '')
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'","&#039;");
}

function fmtPriceUsd(v){
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? ('$ ' + n.toLocaleString('en-US')) : '—';
}

function fmtKm(v){
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? (n.toLocaleString('uk-UA') + ' км') : '';
}

function placeholderImgDataUri(){
  const svg =
`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#1a1a1a"/><stop offset="1" stop-color="#0f0f0f"/>
  </linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <text x="50%" y="50%" fill="#777" font-size="28" font-family="Inter,Arial"
        text-anchor="middle" dominant-baseline="middle">AutoMind</text>
</svg>`;
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
}

function getListingImage(c){
  const direct = c?.image_url || c?.photo_url || c?.image || c?.thumb || c?.cover || c?.photo || c?.img;
  if (direct && typeof direct === 'string') return direct;

  const maybeArr = c?.images || c?.photos || c?.gallery;
  if (Array.isArray(maybeArr) && maybeArr[0]) return maybeArr[0];

  if (typeof maybeArr === 'string') {
    try {
      const parsed = JSON.parse(maybeArr);
      if (Array.isArray(parsed) && parsed[0]) return parsed[0];
    } catch {}
  }
  return placeholderImgDataUri();
}

function getMileageKm(c){
  const v = c?.mileage_km ?? c?.odometer_km ?? c?.km ?? c?.run_km ?? c?.mileage ?? c?.odometer;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}


async function loadListingsForAnalytics() {
  const url = 'api/listings/list.php?limit=50&with_total=0&sort=new';
  const res = await fetch(url, { headers: { 'Accept':'application/json' } });

  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = {}; }

  if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
  if (!data.ok) throw new Error(data.error || 'Помилка API оголошень');

  return Array.isArray(data.items) ? data.items : [];
}

async function loadNearestFromApi(limit = NEAR_TOP_LIMIT, coords = null) {
  const params = new URLSearchParams();
  params.set('limit', String(limit));

  if (coords && Number.isFinite(Number(coords.lat)) && Number.isFinite(Number(coords.lng))) {
    params.set('lat', String(coords.lat));
    params.set('lng', String(coords.lng));
  }

  const res = await fetch('api/listings/nearest.php?' + params.toString(), {
    headers: { 'Accept':'application/json' },
    credentials: 'include'
  });

  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = {}; }

  if (!res.ok || !data.ok) throw new Error(data.error || ('HTTP ' + res.status));

  const items = Array.isArray(data.items) ? data.items : [];
  data.items = items.slice(0, NEAR_TOP_LIMIT);

  return data;
}


function buildTop10Avg(modelsSource) {
  const byModel = new Map();

  modelsSource.forEach(c => {
    const make  = (c.make  || '').trim();
    const model = (c.model || '').trim();
    const price = Number(c.price_usd);

    if (!make || !model) return;
    if (!Number.isFinite(price) || price <= 0) return;

    const key = `${make} ${model}`;
    const stat = byModel.get(key) || { sum: 0, count: 0 };
    stat.sum += price; stat.count += 1;
    byModel.set(key, stat);
  });

  const rows = [];
  for (const [label, stat] of byModel.entries()){
    if (!stat.count) continue;
    rows.push({ label, avg: stat.sum / stat.count, count: stat.count });
  }

  rows.sort((a,b) => b.avg - a.avg);
  return rows.slice(0, 10);
}

let avgChartInstance = null;

function renderAvgPriceChart(cars) {
  const canvas = $('avgChart');
  if (!canvas) return;

  const section = canvas.closest('.section');
  section?.querySelectorAll('.avg-note').forEach(el => el.remove());

  if (typeof Chart === 'undefined') {
    const p = document.createElement('p');
    p.className = 'note avg-note';
    p.textContent = 'Chart.js не завантажився (перевір підключення).';
    section?.appendChild(p);
    return;
  }

  const top10 = buildTop10Avg(cars);

  if (avgChartInstance) { avgChartInstance.destroy(); avgChartInstance = null; }

  if (!top10.length) {
    const p = document.createElement('p');
    p.className = 'note avg-note';
    p.textContent = 'Поки що недостатньо даних, щоб побудувати графік середніх цін.';
    section?.appendChild(p);
    return;
  }

  const labels = top10.map(r => r.label);
  const values = top10.map(r => Math.round(r.avg));

  avgChartInstance = new Chart(canvas, {
    type: 'bar',
    data: { labels, datasets: [{ label:'Середня ціна, $', data: values, borderWidth: 1 }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          ticks: { callback: v => '$ ' + Number(v).toLocaleString('en-US') }
        }
      },
      plugins: { legend: { display:false } }
    }
  });
}


function getCoordsFromListing(c) {
  const lat = Number(c?.lat ?? c?.latitude);
  const lng = Number(c?.lng ?? c?.lon ?? c?.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return [lat, lng];

  const fallbackCities = {
    'Київ':[50.450001,30.523333],'Львів':[49.842957,24.031111],
    'Харків':[49.9935,36.2304],'Одеса':[46.482526,30.7233095],
    'Дніпро':[48.467,35.041],'Запоріжжя':[47.8388,35.1396],
    'Миколаїв':[46.9750,31.9946],'Чернігів':[51.5055,31.2849],
    'Вінниця':[49.2331,28.4682],'Полтава':[49.5883,34.5514],
    'Рівне':[50.6199,26.2516],'Черкаси':[49.4444,32.0598],
    'Хмельницький':[49.4229,26.9871],'Суми':[50.9077,34.7981],
    'Івано-Франківськ':[48.9226,24.7111],'Тернопіль':[49.5535,25.5948],
    'Ужгород':[48.6210,22.2879],'Луцьк':[50.7472,25.3254],
    'Херсон':[46.6354,32.6169],'Чернівці':[48.2915,25.9403],
    'Кропивницький':[48.5079,32.2623],'Житомир':[50.2547,28.6587]
  };

  const city = (c?.city || '').trim();
  return city && fallbackCities[city] ? fallbackCities[city] : null;
}

let analyticsMap = null;
let markersLayer = null;

function ensureMap(){
  const mapEl = $('map');
  if (!mapEl) return false;

  if (typeof L === 'undefined') {
    console.warn('Leaflet не завантажився');
    return false;
  }

  if (!analyticsMap) {
    analyticsMap = L.map('map', { scrollWheelZoom:false }).setView([49.0,31.0], 6);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(analyticsMap);

    setTimeout(() => analyticsMap.invalidateSize(), 150);
  }

  if (!markersLayer) markersLayer = L.layerGroup().addTo(analyticsMap);
  else markersLayer.clearLayers();

  return true;
}

function renderMap(cars, userLocation) {
  if (!ensureMap()) return;

  const bounds = [];

  const counter = new Map();
  const MAX_PER_RING = 8;
  const BASE_RADIUS_KM = 1.5;

  cars.forEach(c => {
    const coords = getCoordsFromListing(c);
    if (!coords) return;

    let [lat,lng] = coords;

    const key = lat.toFixed(5)+','+lng.toFixed(5);
    const dup = counter.get(key) || 0;
    counter.set(key, dup + 1);

    if (dup > 0) {
      const ring = Math.floor(dup / MAX_PER_RING);
      const pos  = dup % MAX_PER_RING;
      const angle = (2*Math.PI/MAX_PER_RING) * pos;
      const radiusKm = BASE_RADIUS_KM * (ring + 1);
      const dLat = radiusKm / 111;
      const dLng = radiusKm / (111 * Math.cos(lat * Math.PI/180) || 1);
      lat += dLat * Math.cos(angle);
      lng += dLng * Math.sin(angle);
    }

    const title = (c.title || [c.make, c.model, c.year].filter(Boolean).join(' ')).trim() || 'Авто';
    const city  = (c.city || '').trim();
    const price = fmtPriceUsd(c.price_usd);

    L.marker([lat,lng]).addTo(markersLayer).bindPopup(
      `<strong>${escHtml(title)}</strong><br>${city ? escHtml(city)+'<br>' : ''}Ціна: ${escHtml(price)}`
    );

    bounds.push([lat,lng]);
  });

  if (userLocation && Number.isFinite(Number(userLocation.lat)) && Number.isFinite(Number(userLocation.lng))) {
    const ulat = Number(userLocation.lat);
    const ulng = Number(userLocation.lng);
    L.circleMarker([ulat,ulng], { radius:7 }).addTo(markersLayer).bindPopup('Ваше місцезнаходження');
    bounds.push([ulat,ulng]);
  }

  if (bounds.length) analyticsMap.fitBounds(bounds, { padding:[20,20] });
}


function getBrowserLocation({ timeout = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Ваш браузер не підтримує геолокацію.'));
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      err => {
        let msg = 'Не вдалося отримати місцезнаходження.';
        if (err.code === err.PERMISSION_DENIED) msg = 'Доступ до геолокації заборонено. Дозвольте геолокацію в браузері або збережіть координати в профілі.';
        else if (err.code === err.POSITION_UNAVAILABLE) msg = 'Інформація про місцезнаходження недоступна.';
        else if (err.code === err.TIMEOUT) msg = 'Час очікування геолокації вичерпано.';
        reject(new Error(msg));
      },
      { enableHighAccuracy:true, timeout, maximumAge:30000 }
    );
  });
}

function getNearTotalPages(){
  return Math.max(1, Math.ceil(nearState.cars.length / NEAR_PAGE_SIZE));
}

function getNearPageCars(){
  const start = (nearState.page - 1) * NEAR_PAGE_SIZE;
  return nearState.cars.slice(start, start + NEAR_PAGE_SIZE);
}

function renderNearestCards(listEl, cars){
  listEl.innerHTML = '';
  listEl.classList.add('nearest-list');

  cars.forEach(c => {
    const make  = (c.make  || '').trim();
    const model = (c.model || '').trim();
    const year  = c.year ? String(c.year) : '';
    const city  = (c.city || '').trim();

    const title = (c.title || [make, model, year].filter(Boolean).join(' ')).trim() || 'Авто';
    const img   = getListingImage(c);

    const price = fmtPriceUsd(c.price_usd);

    const dist = (c.distance_km != null && Number.isFinite(Number(c.distance_km)))
      ? `~${Math.round(Number(c.distance_km))} км`
      : '';

    const mileageVal = getMileageKm(c);
    const mileage = mileageVal ? fmtKm(mileageVal) : '';

    const li = document.createElement('li');
    li.className = 'near-card';

    li.innerHTML = `
      <a href="listing-view.html?id=${encodeURIComponent(c.id)}">
        <img class="near-thumb" src="${escHtml(img)}" alt="${escHtml(title)}" loading="lazy">
        <div class="near-body">
          <div class="near-title">${escHtml(title)}</div>
          <div class="near-sub">${escHtml([make, model].filter(Boolean).join(' '))}${city ? ' · ' + escHtml(city) : ''}</div>

          <div class="near-meta">
            <span class="near-price">${escHtml(price)}</span>
            ${year ? `<span class="near-chip">${escHtml(year)} р.</span>` : ''}
            ${mileage ? `<span class="near-chip">Пробіг: ${escHtml(mileage)}</span>` : ''}
            ${dist ? `<span class="near-chip">${escHtml(dist)}</span>` : ''}
          </div>
        </div>
      </a>
    `.trim();

    const imgEl = li.querySelector('img.near-thumb');
    imgEl?.addEventListener('error', () => { imgEl.src = placeholderImgDataUri(); }, { once:true });

    listEl.appendChild(li);
  });
}

function renderPaginationCapsule(rootEl, page, totalPages, onGo){
  rootEl.innerHTML = '';

  if (totalPages <= 1) { rootEl.style.display = 'none'; return; }
  rootEl.style.display = 'flex';

  const addBtn = (label, p, { active=false, disabled=false } = {}) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'page-btn' + (active ? ' active' : '');
    b.textContent = label;
    b.disabled = !!disabled;
    if (!disabled && !active) b.addEventListener('click', () => onGo(p));
    rootEl.appendChild(b);
  };

  const addEllipsis = () => {
    const s = document.createElement('span');
    s.className = 'page-ellipsis';
    s.textContent = '…';
    rootEl.appendChild(s);
  };

  addBtn('‹', page - 1, { disabled: page <= 1 });

  const show = new Set([1, totalPages, page - 1, page, page + 1]);
  const pages = [...show].filter(p => p >= 1 && p <= totalPages).sort((a,b)=>a-b);

  let last = 0;
  for (const p of pages) {
    if (p - last > 1) addEllipsis();
    addBtn(String(p), p, { active: p === page });
    last = p;
  }

  addBtn('›', page + 1, { disabled: page >= totalPages });
}

function renderNearestPage(){
  const listEl = $('nearestList');
  const pagEl  = $('nearestPagination');
  if (!listEl || !pagEl) return;

  const totalPages = getNearTotalPages();
  if (nearState.page > totalPages) nearState.page = totalPages;

  const pageCars = getNearPageCars();
  renderNearestCards(listEl, pageCars);

  renderPaginationCapsule(pagEl, nearState.page, totalPages, (p) => {
    nearState.page = p;
    renderNearestPage();
  });

  renderMap(pageCars, nearState.userLocation);
}

async function handleNearestClick(){
  const btn   = $('nearestBtn');
  const msgEl = $('nearestMsg');

  if (msgEl) { msgEl.style.display = 'none'; msgEl.textContent = ''; }

  let coords = null;

  try {
    if (btn) btn.disabled = true;

    try {
      coords = await getBrowserLocation({ timeout: 10000 });
    } catch (geoErr) {
      console.warn('Помилка геолокації', geoErr);
      if (msgEl) {
        msgEl.textContent = geoErr.message + ' Буде використано місцезнаходження з вашого профілю (якщо воно вказане).';
        msgEl.style.display = 'block';
      }
      coords = null;
    }

    const data = await loadNearestFromApi(NEAR_TOP_LIMIT, coords);

    nearState.userLocation = data.user_location || coords || null;
    nearState.cars = Array.isArray(data.items) ? data.items.slice(0, NEAR_TOP_LIMIT) : [];
    nearState.page = 1;

    if (!nearState.cars.length) {
      $('nearestList')?.replaceChildren();
      const pag = $('nearestPagination');
      if (pag) pag.style.display = 'none';
      renderMap([], nearState.userLocation);
      return;
    }

    renderNearestPage();

  } catch (e) {
    console.error('Помилка пошуку найближчих авто', e);
    if (msgEl) {
      msgEl.textContent = e.message || 'Помилка пошуку найближчих авто';
      msgEl.style.display = 'block';
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}


(async function initAnalytics(){
 
  const msgEl = $('nearestMsg');

  let cars = [];
  try {
    cars = await loadListingsForAnalytics();
  } catch(e) {
    console.error(e);
    if (msgEl) {
      msgEl.textContent = 'Не вдалося завантажити оголошення для аналітики: ' + (e.message || '');
      msgEl.style.display = 'block';
    }
  }

  try { renderAvgPriceChart(cars); } catch(e){ console.error(e); }
  try { renderMap(cars, null); } catch(e){ console.error(e); }

  $('nearestBtn')?.addEventListener('click', handleNearestClick);
})();
