// assets/js/analytics.js

// ===== ЗАВАНТАЖЕННЯ ОГОЛОШЕНЬ ДЛЯ АНАЛІТИКИ ====================

async function loadListingsForAnalytics() {
  const url = 'api/listings/list.php?limit=50&with_total=0&sort=new';

  const res = await fetch(url, {
    headers: { 'Accept': 'application/json' }
  });

  if (!res.ok) {
    throw new Error('HTTP ' + res.status);
  }

  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error || 'Помилка API оголошень');
  }

  return Array.isArray(data.items) ? data.items : [];
}

// Формуємо топ-10 моделей за середньою ціною
function buildTop10Avg(modelsSource) {
  const byModel = new Map();

  modelsSource.forEach(c => {
    const make  = (c.make  || '').trim();
    const model = (c.model || '').trim();
    const price = Number(c.price_usd);

    if (!make || !model) return;
    if (!price || !Number.isFinite(price) || price <= 0) return;

    const key = `${make} ${model}`;
    const stat = byModel.get(key) || { sum: 0, count: 0 };
    stat.sum   += price;
    stat.count += 1;
    byModel.set(key, stat);
  });

  const rows = [];
  for (const [label, stat] of byModel.entries()) {
    if (stat.count === 0) continue;
    rows.push({
      label,
      avg: stat.sum / stat.count,
      count: stat.count
    });
  }

  rows.sort((a, b) => b.avg - a.avg);

  // Топ-10
  return rows.slice(0, 10);
}

// Малюємо графік Chart.js
function renderAvgPriceChart(cars) {
  const canvas = document.getElementById('avgChart');
  if (!canvas || typeof Chart === 'undefined') return;

  const top10 = buildTop10Avg(cars);

  if (!top10.length) {
    canvas.insertAdjacentHTML(
      'afterend',
      '<p class="note">Поки що недостатньо даних, щоб побудувати графік середніх цін.</p>'
    );
    return;
  }

  const labels = top10.map(r => r.label);
  const values = top10.map(r => Math.round(r.avg));

  new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Середня ціна, $',
        data: values,
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: value => '$ ' + Number(value).toLocaleString('en-US')
          }
        }
      },
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label: ctx => {
              const row = top10[ctx.dataIndex];
              const avg = Math.round(row.avg).toLocaleString('en-US');
              return [
                `Середня ціна: $ ${avg}`,
                `Кількість оголошень: ${row.count}`
              ];
            }
          }
        }
      }
    }
  });

  const section = canvas.closest('.section');
  if (section) {
    const list = document.createElement('ol');
    list.className = 'mt-2';
    top10.forEach(row => {
      const li = document.createElement('li');
      li.textContent =
        `${row.label} — ~ $${Math.round(row.avg).toLocaleString('en-US')} (${row.count} огол.)`;
      list.appendChild(li);
    });
    section.appendChild(list);
  }
}

// === Хелпер: дістаємо координати з об'єкта оголошення ===
function getCoordsFromListing(c) {
  if (!c || typeof c !== 'object') return null;

  // 1) основний варіант – з БД (lat/lng)
  const lat = Number(c.lat ?? c.latitude);
  const lng = Number(c.lng ?? c.lon ?? c.longitude);

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return [lat, lng];
  }

  // 2) fallback: кілька найбільших міст України по назві
  const fallbackCities = {
    'Київ':             [50.450001, 30.523333],
    'Львів':            [49.842957, 24.031111],
    'Харків':           [49.9935, 36.2304],
    'Одеса':            [46.482526, 30.7233095],
    'Дніпро':           [48.467, 35.041],
    'Запоріжжя':        [47.8388, 35.1396],
    'Миколаїв':         [46.9750, 31.9946],
    'Чернігів':         [51.5055, 31.2849],
    'Вінниця':          [49.2331, 28.4682],
    'Полтава':          [49.5883, 34.5514],
    'Рівне':            [50.6199, 26.2516],
    'Черкаси':          [49.4444, 32.0598],
    'Хмельницький':     [49.4229, 26.9871],
    'Суми':             [50.9077, 34.7981],
    'Івано-Франківськ': [48.9226, 24.7111],
    'Тернопіль':        [49.5535, 25.5948],
    'Ужгород':          [48.6210, 22.2879],
    'Луцьк':            [50.7472, 25.3254],
    'Херсон':           [46.6354, 32.6169],
    'Чернівці':         [48.2915, 25.9403],
    'Кропивницький':    [48.5079, 32.2623],
    'Житомир':          [50.2547, 28.6587]
  };

  const cityName = (c.city || '').trim();
  if (cityName && Object.prototype.hasOwnProperty.call(fallbackCities, cityName)) {
    return fallbackCities[cityName];
  }


  return null;
}

// ===== МАПА =====================================================

let analyticsMap = null;
let markersLayer = null;

// Малюємо карту з мітками; userLocation – опційно {lat,lng}
function renderMap(cars, userLocation) {
  const mapEl = document.getElementById('map');
  if (!mapEl || typeof L === 'undefined') return;

  // 1) ініціалізуємо карту один раз
  if (!analyticsMap) {
    analyticsMap = L.map('map', {
      scrollWheelZoom: false
    }).setView([49.0, 31.0], 6);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(analyticsMap);
  }

  // 2) шар з маркерами (очищаємо при кожному перемальовуванні)
  if (!markersLayer) {
    markersLayer = L.layerGroup().addTo(analyticsMap);
  } else {
    markersLayer.clearLayers();
  }

  const bounds = [];

  // === НОВЕ: щоб кілька оголошень з одного міста не лягали в одну точку ===
  const coordCounter = new Map();
  const MAX_PER_RING = 8;     // скільки маркерів в одному "кільці" навколо міста
  const BASE_RADIUS_KM = 1.5; // базовий радіус ~1.5 км від центра міста

  // мітки авто
  cars.forEach(c => {
    const coords = getCoordsFromListing(c);
    if (!coords) return;

    let [lat, lng] = coords;

    // ключ координат для підрахунку дублікатів
    const key = lat.toFixed(5) + ',' + lng.toFixed(5);
    const dupIndex = coordCounter.get(key) || 0;
    coordCounter.set(key, dupIndex + 1);

    // якщо це не перший маркер у цій точці — трохи зсуваємо його
    if (dupIndex > 0) {
      const ringIndex = Math.floor(dupIndex / MAX_PER_RING);
      const posInRing = dupIndex % MAX_PER_RING;

      const angle = (2 * Math.PI / MAX_PER_RING) * posInRing;
      const radiusKm = BASE_RADIUS_KM * (ringIndex + 1);

      // грубе перетворення км -> градуси
      const dLat = radiusKm / 111; // 1° широти ≈ 111 км
      const dLng = radiusKm / (111 * Math.cos(lat * Math.PI / 180) || 1);

      lat += dLat * Math.cos(angle);
      lng += dLng * Math.sin(angle);
    }

    const make  = (c.make  || '').trim();
    const model = (c.model || '').trim();
    const year  = c.year || '';
    const city  = (c.city || '').trim();
    const price = c.price_usd
      ? Number(c.price_usd).toLocaleString('en-US')
      : '—';

    const title = [make, model, year].filter(Boolean).join(' ');

    L.marker([lat, lng])
      .addTo(markersLayer)
      .bindPopup(`
        <strong>${title || 'Авто'}</strong><br>
        ${city ? city + '<br>' : ''}
        Ціна: $${price}
      `.trim());

    bounds.push([lat, lng]);
  });

  // мітка місцезнаходження користувача (якщо є)
  if (userLocation &&
      Number.isFinite(Number(userLocation.lat)) &&
      Number.isFinite(Number(userLocation.lng))) {

    const ulat = Number(userLocation.lat);
    const ulng = Number(userLocation.lng);

    const userMarker = L.circleMarker([ulat, ulng], { radius: 7 });
    userMarker.bindPopup('Ваше місцезнаходження');
    userMarker.addTo(markersLayer);

    bounds.push([ulat, ulng]);
  }

  // авто-масштаб під усі мітки
  if (bounds.length) {
    analyticsMap.fitBounds(bounds, { padding: [20, 20] });
  } else {
    const section = mapEl.closest('.section') || mapEl.parentElement;
    if (section && !section.querySelector('.note')) {
      const p = document.createElement('p');
      p.className = 'note';
      p.textContent = 'Поки що немає оголошень з координатами для відображення на мапі.';
      section.appendChild(p);
    }
  }
}

// ===== ГЕОЛОКАЦІЯ БРАУЗЕРА =====================================

// Отримуємо координати з navigator.geolocation
function getBrowserLocation(options = {}) {
  const { timeout = 10000 } = options;

  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Ваш браузер не підтримує геолокацію.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      pos => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy
        });
      },
      err => {
        let msg = 'Не вдалося отримати місцезнаходження.';
        if (err.code === err.PERMISSION_DENIED) {
          msg = 'Доступ до геолокації заборонено. Дозвольте геолокацію в браузері або збережіть координати в профілі.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = 'Інформація про місцезнаходження недоступна.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'Час очікування геолокації вичерпано.';
        }
        reject(new Error(msg));
      },
      {
        enableHighAccuracy: true,
        timeout,
        maximumAge: 30000
      }
    );
  });
}

// ===== НАЙБЛИЖЧІ АВТО ===========================================

// завантажуємо дані з api/listings/nearest.php
async function loadNearestFromApi(limit = 10, coords = null) {
  const params = new URLSearchParams();
  params.set('limit', String(limit));

  if (coords &&
      Number.isFinite(Number(coords.lat)) &&
      Number.isFinite(Number(coords.lng))) {
    params.set('lat', String(coords.lat));
    params.set('lng', String(coords.lng));
  }

  const res = await fetch('api/listings/nearest.php?' + params.toString(), {
    headers: { 'Accept':'application/json' },
    credentials: 'include'
  });

  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }

  if (!res.ok || !data.ok) {
    throw new Error(data.error || ('HTTP ' + res.status));
  }

  return data; // { ok, user_location, items: [...] }
}

async function handleNearestClick() {
  const btn      = document.getElementById('nearestBtn');
  const msgEl    = document.getElementById('nearestMsg');
  const listEl   = document.getElementById('nearestList');

  if (msgEl) {
    msgEl.style.display = 'none';
    msgEl.textContent = '';
  }
  if (listEl) listEl.innerHTML = '';

  let coords = null;

  try {
    if (btn) btn.disabled = true;

    // 1) пробуємо отримати геолокацію з браузера
    try {
      coords = await getBrowserLocation({ timeout: 10000 });
    } catch (geoErr) {
      console.warn('Помилка геолокації', geoErr);
      if (msgEl) {
        msgEl.textContent = geoErr.message +
          ' Буде використано місцезнаходження з вашого профілю (якщо воно вказане).';
        msgEl.style.display = 'block';
      }
      // coords залишаємо null -> бекенд візьме lat/lng з профілю
    }

    const data = await loadNearestFromApi(10, coords);
    const cars = Array.isArray(data.items) ? data.items : [];

    if (!cars.length) {
      if (msgEl) {
        msgEl.textContent = 'Немає оголошень з координатами поблизу вашого місцезнаходження.';
        msgEl.style.display = 'block';
      }
      // намалюємо тільки точку користувача, якщо є
      renderMap([], data.user_location || coords || null);
      return;
    }

    // Перемальовуємо мапу лише з найближчими авто + точкою користувача
    renderMap(cars, data.user_location || coords || null);

    // Список під мапою — з посиланнями
    if (listEl) {
      cars.forEach(c => {
        const li = document.createElement('li');

        const title = [c.make, c.model, c.year].filter(Boolean).join(' ') || 'Авто';
        const price = c.price_usd
          ? '$' + Number(c.price_usd).toLocaleString('en-US')
          : '—';

        const distKm = c.distance_km != null
          ? ` (~${Math.round(Number(c.distance_km))} км)`
          : '';

        const a = document.createElement('a');
        a.href = 'listing-view.html?id=' + encodeURIComponent(c.id);
        a.textContent = `${title} — ${price}${distKm}`;
        a.className = 'near-link';

        li.appendChild(a);
        listEl.appendChild(li);
      });
    }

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

// ===== СТАРТ АНАЛІТИКИ ==========================================
(async function initAnalytics() {
  let cars = [];

  try {
    cars = await loadListingsForAnalytics();
  } catch (e) {
    console.error('Помилка завантаження оголошень для аналітики', e);
  }

  try {
    renderAvgPriceChart(cars);
  } catch (e) {
    console.error('Помилка побудови графіка аналітики', e);
  }

  try {
    // початково – показуємо всі авто, без привʼязки до користувача
    renderMap(cars, null);
  } catch (e) {
    console.error('Помилка побудови карти аналітики', e);
  }

  const btnNearest = document.getElementById('nearestBtn');
  if (btnNearest) {
    btnNearest.addEventListener('click', handleNearestClick);
  }
})();
