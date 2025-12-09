// assets/js/analytics.js

// Завантаження оголошень для аналітики з бекенду
async function loadListingsForAnalytics() {
  // якщо analytics.html лежить у корені front/, то шлях такий:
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

  // Сортуємо за середньою ціною (від найдорожчої до найдешевшої)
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
  if (cityName && fallbackCities[cityName]) {
    return fallbackCities[cityName];
  }

  // нічого не знайшли
  return null;
}

// === Малюємо карту з мітками ===
function renderMap(cars) {
  const mapEl = document.getElementById('map');
  if (!mapEl || typeof L === 'undefined') return;

  // Стартовий центр – умовний центр України
  const map = L.map('map', {
    scrollWheelZoom: false
  }).setView([49.0, 31.0], 6);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);

  const bounds = [];

  cars.forEach(c => {
    const coords = getCoordsFromListing(c);
    if (!coords) return;

    const [lat, lng] = coords;

    const make  = (c.make  || '').trim();
    const model = (c.model || '').trim();
    const year  = c.year || '';
    const city  = (c.city || '').trim();
    const price = c.price_usd
      ? Number(c.price_usd).toLocaleString('en-US')
      : '—';

    const title = [make, model, year].filter(Boolean).join(' ');

    L.marker([lat, lng])
      .addTo(map)
      .bindPopup(`
        <strong>${title || 'Авто'}</strong><br>
        ${city ? city + '<br>' : ''}
        Ціна: $${price}
      `.trim());

    bounds.push([lat, lng]);
  });

  // Якщо є хоч одна мітка – підігнати карту під усі
  if (bounds.length) {
    map.fitBounds(bounds, { padding: [20, 20] });
  } else {
    // якщо даних нема – показати нотатку
    const section = mapEl.closest('.section') || mapEl.parentElement;
    if (section) {
      const p = document.createElement('p');
      p.className = 'note';
      p.textContent = 'Поки що немає оголошень з координатами для відображення на мапі.';
      section.appendChild(p);
    }
  }
}

// === Старт аналітики ===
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
    renderMap(cars);
  } catch (e) {
    console.error('Помилка побудови карти аналітики', e);
  }
})();
