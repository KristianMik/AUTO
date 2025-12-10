// assets/js/add-listing.js

console.info('[add-listing.js] loaded');

const $ = (id) => document.getElementById(id);

// Фіксовані координати для міст України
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

let editingId = null;
let currentUser = null;

const form = $('listingForm');
const msg  = $('msg');

// Функція, яку фото-блок використає, щоб підкинути існуючі фото при редагуванні
let applyExistingPhotos = null;

/* ---- повідомлення ---- */
function setMsg(text, kind = 'warn') {
  if (!msg) return;
  msg.className = 'note ' + (kind === 'err' ? 'danger' : kind);
  msg.textContent = text;
  msg.style.display = 'inline-block';
}
function clearMsg() {
  if (!msg) return;
  msg.style.display = 'none';
}

/* ---- apiMe ---- */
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
function qsId() {
  const id = new URLSearchParams(location.search).get('id');
  return id && /^\d+$/.test(id) ? Number(id) : null;
}

function getVal(form, name) {
  const el = form.elements[name];
  if (!el) return null;
  const val = (el.value ?? '').trim();
  return val === '' ? null : val;
}
function getNum(form, name) {
  const el = form.elements[name];
  if (!el) return null;
  const raw = (el.value ?? '').replace(/\s+/g, '');
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/* ---- координати по місту ---- */
function updateLatLngFromCity() {
  if (!form) return;
  const cityEl = form.elements['city'];
  if (!cityEl) return;

  const city = (cityEl.value || '').trim();
  const latEl = form.elements['lat'] || $('lat');
  const lngEl = form.elements['lng'] || $('lng');

  if (city && fallbackCities[city]) {
    const [lat, lng] = fallbackCities[city];
    if (latEl) latEl.value = lat;
    if (lngEl) lngEl.value = lng;
  } else {
    if (latEl) latEl.value = '';
    if (lngEl) lngEl.value = '';
  }
}

/* ---- заповнюємо select "Місто" ---- */
function populateCitySelect() {
  if (!form) return;
  const cityEl = form.elements['city'] || $('city');
  if (!cityEl) return;

  // зберігаємо поточне значення, якщо є
  const current = cityEl.value;

  // шукаємо плейсхолдер "Місто"
  const placeholder =
    cityEl.querySelector('option[value=""]') ||
    cityEl.options[0] ||
    null;

  // чистимо список
  cityEl.innerHTML = '';

  // додаємо плейсхолдер
  if (placeholder) {
    placeholder.value = '';
    placeholder.textContent = placeholder.textContent || 'Місто';
    cityEl.appendChild(placeholder);
  } else {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Місто';
    cityEl.appendChild(opt);
  }

  // додаємо міста
  const cities = Object.keys(fallbackCities).sort((a, b) => a.localeCompare(b, 'uk'));
  for (const name of cities) {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    cityEl.appendChild(opt);
  }

  // якщо редагуємо й місто вже є — виставляємо його
  if (current && fallbackCities[current]) {
    cityEl.value = current;
  }
}

/* ---- формуємо payload з форми (для чисел/булів) ---- */
function formToPayload(form) {
  const payload = {
    title:          getVal(form, 'title'),
    make:           getVal(form, 'make'),
    model:          getVal(form, 'model'),
    year:           getNum(form, 'year'),
    price_usd:      getNum(form, 'price_usd'),
    city:           getVal(form, 'city'),
    mileage_km:     getNum(form, 'mileage_km'),
    body:           getVal(form, 'body'),
    fuel:           getVal(form, 'fuel'),
    drive:          getVal(form, 'drive'),
    transmission:   getVal(form, 'transmission'),
    description:    getVal(form, 'description'),
    vin:            getVal(form, 'vin'),
    euro_class:     getVal(form, 'euro_class'),
    engine_capacity_cc:  getNum(form, 'engine_capacity_cc'),
    engine_power_hp:     getNum(form, 'engine_power_hp'),
    engine_power_kw:     getNum(form, 'engine_power_kw'),
    consumption_city:    getNum(form, 'consumption_city'),
    consumption_highway: getNum(form, 'consumption_highway'),
    consumption_mixed:   getNum(form, 'consumption_mixed'),
    wheel_size:          getVal(form, 'wheel_size'),
    tire_season:         getVal(form, 'tire_season'),
    tire_year:           getNum(form, 'tire_year'),
    tire_condition:      getVal(form, 'tire_condition'),
    color_ext:           getVal(form, 'color_ext'),
    color_int:           getVal(form, 'color_int'),
    seats:               getNum(form, 'seats'),
    doors:               getNum(form, 'doors'),

    inspection_valid: getVal(form, 'inspection_valid'),
    insurance_valid:  getVal(form, 'insurance_valid'),
    owners_count:     getNum(form, 'owners_count'),
    keys_count:       getNum(form, 'keys_count'),

    service_history:  getVal(form, 'service_history'),
    accident_notes:   getVal(form, 'accident_notes'),

    seller_type:         getVal(form, 'seller_type'),
    contact_phone:       getVal(form, 'contact_phone'),
    contact_email:       getVal(form, 'contact_email'),
    contact_telegram:    getVal(form, 'contact_telegram'),
    contact_viber:       getVal(form, 'contact_viber'),
    contact_whatsapp:    getVal(form, 'contact_whatsapp'),
    contact_hours:       getVal(form, 'contact_hours'),

    price_negotiable:    0,
    trade_in_possible:   0,
    financing_possible:  0,
    customs_cleared:     0,
    first_reg_ua:        0,
    service_book:        0
  };

  // чекбокси boolean (1/0)
  const boolNames = [
    'vin_public',
    'customs_cleared',
    'first_reg_ua',
    'service_book',
    'price_negotiable',
    'trade_in_possible',
    'financing_possible'
  ];
  boolNames.forEach(name => {
    const el = form.elements[name];
    if (!el) return;
    payload[name] = el.checked ? 1 : 0;
  });

  // опції features[] (чекбокси)
  const featNodes = form.querySelectorAll('input[name="features[]"]:checked');
  const feats = Array.from(featNodes).map(el => el.value);
  if (feats.length) {
    payload.features = feats;
  }

  // координати по місту
  const city = (payload.city || '').trim();
  if (city && fallbackCities[city]) {
    const [lat, lng] = fallbackCities[city];
    payload.lat = lat;
    payload.lng = lng;
  } else {
    const latEl = form.elements['lat'];
    const lngEl = form.elements['lng'];
    if (latEl && latEl.value) payload.lat = Number(latEl.value);
    if (lngEl && lngEl.value) payload.lng = Number(lngEl.value);
  }

  return payload;
}

/* ---- заповнення форми даними оголошення ---- */
function setField(name, value) {
  if (!form) return;
  let el = form.elements[name] || document.getElementById(name);
  if (!el) return;

  // якщо RadioNodeList / NodeList — пропускаємо (для features[] є окрема логіка)
  if (NodeList.prototype.isPrototypeOf(el) || Array.isArray(el)) {
    return;
  }

  if (el.type === 'checkbox') {
    el.checked = !!value;
  } else {
    el.value = value ?? '';
  }
}

function fillFormFromListing(x) {
  setField('title', x.title || '');
  setField('make', x.make || '');
  setField('model', x.model || '');
  setField('year', x.year ?? '');
  setField('price_usd', x.price_usd ?? '');
  setField('city', x.city || '');
  setField('mileage_km', x.mileage_km ?? '');
  setField('body', x.body || '');
  setField('fuel', x.fuel || '');
  setField('drive', x.drive || '');
  setField('transmission', x.transmission || '');
  setField('description', x.description || '');
  setField('vin', x.vin || '');
  setField('vin_public', x.vin_public ? 1 : 0);
  setField('euro_class', x.euro_class || '');
  setField('engine_capacity_cc', x.engine_capacity_cc ?? '');
  setField('engine_power_hp', x.engine_power_hp ?? '');
  setField('engine_power_kw', x.engine_power_kw ?? '');
  setField('consumption_city', x.consumption_city ?? '');
  setField('consumption_highway', x.consumption_highway ?? '');
  setField('consumption_mixed', x.consumption_mixed ?? '');
  setField('wheel_size', x.wheel_size || '');
  setField('tire_season', x.tire_season || '');
  setField('tire_year', x.tire_year ?? '');
  setField('tire_condition', x.tire_condition || '');
  setField('color_ext', x.color_ext || '');
  setField('color_int', x.color_int || '');
  setField('seats', x.seats ?? '');
  setField('doors', x.doors ?? '');

  setField('inspection_valid', x.inspection_valid || '');
  setField('insurance_valid', x.insurance_valid || '');
  setField('owners_count', x.owners_count ?? '');
  setField('keys_count', x.keys_count ?? '');
  setField('service_history', x.service_history || '');
  setField('accident_notes', x.accident_notes || '');

  setField('seller_type', x.seller_type || '');
  setField('contact_phone', x.contact_phone || '');
  setField('contact_email', x.contact_email || '');
  setField('contact_telegram', x.contact_telegram || '');
  setField('contact_viber', x.contact_viber || '');
  setField('contact_whatsapp', x.contact_whatsapp || '');
  setField('contact_hours', x.contact_hours || '');

  setField('customs_cleared', x.customs_cleared);
  setField('first_reg_ua', x.first_reg_ua);
  setField('service_book', x.service_book);
  setField('price_negotiable', x.price_negotiable);
  setField('trade_in_possible', x.trade_in_possible);
  setField('financing_possible', x.financing_possible);

  setField('lat', x.lat ?? '');
  setField('lng', x.lng ?? '');

  const featsArr = Array.isArray(x.features) ? x.features : [];
  if (form) {
    form.querySelectorAll('input[name="features[]"]').forEach(cb => {
      cb.checked = featsArr.includes(cb.value);
    });
  }

  populateCitySelect();
  if (x.city) {
    const cityEl = form.elements['city'];
    if (cityEl) {
      cityEl.value = x.city;
    }
  }
  updateLatLngFromCity();

  const h2 = document.querySelector('main h2');
  if (h2) h2.textContent = 'Редагування оголошення';

  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.textContent = 'Зберегти зміни';
}

/* ---- завантаження оголошення для редагування ---- */
async function loadForEdit(id) {
  setMsg('Завантаження оголошення…', 'info');

  const res = await fetch('api/listings/get.php?id=' + encodeURIComponent(id), {
    headers: { 'Accept': 'application/json' },
    credentials: 'include'
  });

  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch {
    setMsg('Помилка формату відповіді: ' + text.replace(/<[^>]*>/g, ' '), 'err');
    return;
  }

  if (!res.ok) {
    setMsg(data?.error || ('HTTP ' + res.status), 'err');
    return;
  }
  if (!data?.item) {
    setMsg('Оголошення не знайдено', 'err');
    return;
  }

  const item = data.item;
  fillFormFromListing(item);

  // підкинемо існуючі фото в превʼю, якщо фото-блок уже ініціалізувався
  if (typeof applyExistingPhotos === 'function') {
    applyExistingPhotos(item);
  }

  clearMsg();
}

/* ---- старт ---- */
document.addEventListener('DOMContentLoaded', async () => {
  if (!form) return;

  // заповнюємо список міст
  populateCitySelect();

  const cityEl = form.elements['city'] || $('city');
  if (cityEl) {
    cityEl.addEventListener('change', updateLatLngFromCity);
  }

  /* ====== ФОТО: превʼю + існуючі фото при редагуванні ====== */

  const dropzone = $('dropzone');
  const imgInput = $('imagesInput');
  const previews = $('previews');
  const imgErr   = $('imgErr');
  const imgCount = $('imgCount');

  // лайтбокс
  const viewer    = $('imgViewer');
  const viewerImg = $('imgViewerImg');
  const viewerCap = $('imgViewerCap');
  const btnPrev   = viewer ? viewer.querySelector('.lb-prev')  : null;
  const btnNext   = viewer ? viewer.querySelector('.lb-next')  : null;
  const btnClose  = viewer ? viewer.querySelector('.lb-close') : null;

  const MAX_FILES = 10;
  const MAX_SIZE  = 6 * 1024 * 1024; // 6MB
  const ALLOWED   = ['image/jpeg', 'image/png', 'image/webp'];

  // існуючі фото з сервера
  let existingImages = []; // {id?, url, name?}

  // нові фото з клієнта
  let selected = [];       // File[]

  // спільна галерея для превʼю/лайтбокса
  let gallery = [];        // [{kind:'existing',...} | {kind:'new',...}]
  let currentIndex = -1;

  const showErr = (m) => {
    if (!imgErr) return;
    imgErr.textContent = m || '';
    imgErr.style.display = m ? 'block' : 'none';
  };

  const updateCount = () => {
    if (imgCount) imgCount.textContent = `(${existingImages.length + selected.length}/${MAX_FILES})`;
  };

  function syncInputFiles() {
    if (!imgInput) return;
    const dt = new DataTransfer();
    selected.slice(0, MAX_FILES).forEach(f => dt.items.add(f));
    imgInput.files = dt.files;
  }

  function rebuildGallery() {
    gallery = [];
    existingImages.forEach((p, idx) => {
      if (!p.url) return;
      gallery.push({
        kind: 'existing',
        id:   p.id ?? null,
        url:  p.url,
        name: p.name || `Фото ${idx + 1}`
      });
    });
    selected.forEach((f) => {
      gallery.push({
        kind: 'new',
        file: f,
        name: f.name
      });
    });
  }

  function getGalleryItemUrl(item) {
    if (item.kind === 'existing') {
      return item.url;
    }
    if (!item._url) {
      item._url = URL.createObjectURL(item.file);
    }
    return item._url;
  }

  function openViewer(i) {
    if (!viewer) return;
    rebuildGallery();
    if (!gallery.length) return;

    currentIndex = Math.max(0, Math.min(i, gallery.length - 1));
    const item = gallery[currentIndex];

    const url  = getGalleryItemUrl(item);
    const name = item.name || 'Фото';

    viewerImg.src = url;
    viewerCap.innerHTML =
      `${name} (${currentIndex + 1}/${gallery.length}) · ` +
      `<a href="${url}" target="_blank" rel="noopener">Відкрити у вкладці</a>`;

    viewer.hidden = false;
    document.body.style.overflow = 'hidden';

    if (btnPrev) btnPrev.style.display = gallery.length > 1 ? '' : 'none';
    if (btnNext) btnNext.style.display = gallery.length > 1 ? '' : 'none';
  }

  function closeViewer() {
    if (!viewer) return;
    viewer.hidden = true;
    document.body.style.overflow = '';
    currentIndex = -1;
  }

  function showDelta(d) {
    if (!viewer) return;
    rebuildGallery();
    if (currentIndex < 0 || !gallery.length) return;

    currentIndex = (currentIndex + d + gallery.length) % gallery.length;
    const item = gallery[currentIndex];
    const url  = getGalleryItemUrl(item);
    const name = item.name || 'Фото';

    viewerImg.src = url;
    viewerCap.innerHTML =
      `${name} (${currentIndex + 1}/${gallery.length}) · ` +
      `<a href="${url}" target="_blank" rel="noopener">Відкрити у вкладці</a>`;
  }

  function renderPreviews() {
    if (!previews) return;

    rebuildGallery();
    previews.innerHTML = '';

    gallery.forEach((item, idx) => {
      const url = getGalleryItemUrl(item);
      const wrap = document.createElement('div');
      wrap.className = 'thumbx';

      const canDelete = (item.kind === 'new');

      wrap.innerHTML = `
        <img src="${url}" alt="">
        ${canDelete ? '<button type="button" aria-label="Видалити">&times;</button>' : ''}
      `;

      const imgEl = wrap.querySelector('img');
      if (imgEl) imgEl.onclick = () => openViewer(idx);

      if (canDelete) {
        const btnEl = wrap.querySelector('button');
        if (btnEl) {
          btnEl.onclick = () => {
            const wasCurrent = (idx === currentIndex);

            rebuildGallery();
            const toDelete = gallery[idx];
            if (toDelete && toDelete.kind === 'new') {
              const pos = selected.indexOf(toDelete.file);
              if (pos !== -1) {
                selected.splice(pos, 1);
              }
              if (toDelete._url) {
                URL.revokeObjectURL(toDelete._url);
                toDelete._url = null;
              }
            }

            renderPreviews();
            updateCount();
            syncInputFiles();

            rebuildGallery();
            if (!viewer?.hidden) {
              if (!gallery.length) {
                closeViewer();
              } else if (wasCurrent) {
                currentIndex = Math.min(currentIndex, gallery.length - 1);
                showDelta(0);
              } else if (idx < currentIndex) {
                currentIndex -= 1;
                showDelta(0);
              }
            }
          };
        }
      }

      previews.appendChild(wrap);
    });
  }

  function addFiles(files) {
    showErr('');
    for (const f of Array.from(files || [])) {
      if (existingImages.length + selected.length >= MAX_FILES) {
        showErr(`Максимум ${MAX_FILES} фото`);
        break;
      }
      if (!ALLOWED.includes(f.type)) {
        showErr('Дозволено JPG/PNG/WebP');
        continue;
      }
      if (f.size > MAX_SIZE) {
        showErr('Зображення > 6 МБ');
        continue;
      }
      selected.push(f);
    }
    renderPreviews();
    updateCount();
    syncInputFiles();
  }

  imgInput?.addEventListener('change', (e) => addFiles(e.target.files));

  ['dragenter', 'dragover'].forEach(ev =>
    dropzone?.addEventListener(ev, e => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.add('dragover');
    })
  );
  ['dragleave', 'drop'].forEach(ev =>
    dropzone?.addEventListener(ev, e => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.remove('dragover');
    })
  );
  dropzone?.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
  dropzone?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'pickBtn') return;
    imgInput?.click();
  });

  btnClose?.addEventListener('click', closeViewer);
  btnPrev ?.addEventListener('click', () => showDelta(-1));
  btnNext ?.addEventListener('click', () => showDelta(+1));
  viewer   ?.addEventListener('click', e => {
    if (e.target === viewer) closeViewer();
  });
  document.addEventListener('keydown', e => {
    if (viewer?.hidden) return;
    if (e.key === 'Escape') closeViewer();
    else if (e.key === 'ArrowLeft')  showDelta(-1);
    else if (e.key === 'ArrowRight') showDelta(+1);
  });

  updateCount();

  // функція, яку викликає loadForEdit, щоб показати існуючі фото
  applyExistingPhotos = function(item) {
    const raw = Array.isArray(item?.photos)
      ? item.photos
      : (Array.isArray(item?.images) ? item.images : []);

    existingImages = raw
      .map((p, idx) => {
        if (typeof p === 'string') {
          return { url: p, name: `Фото ${idx + 1}` };
        }
        return {
          id:   p.id   ?? null,
          url:  p.thumb || p.url || p.src || '',
          name: p.name || p.caption || `Фото ${idx + 1}`
        };
      })
      .filter(p => p.url);

    renderPreviews();
    updateCount();
  };

  /* ====== КІНЕЦЬ ФОТО-БЛОКУ ====== */

  currentUser = await apiMe();

  editingId = qsId();
  if (editingId) {
    await loadForEdit(editingId);
  }

  // ---- API create/update через FormData (з фото) ----
  async function apiMultipart(url, extraFields = {}) {
    const payload = formToPayload(form);
    const fd = new FormData();

    // додаємо всі скалярні поля payload
    for (const [k, v] of Object.entries(payload)) {
      if (v === null || v === undefined) continue;
      if (Array.isArray(v)) {
        v.forEach(val => fd.append(k + '[]', val));
      } else {
        fd.append(k, String(v));
      }
    }

    // додаткові поля (id при оновленні тощо)
    for (const [k, v] of Object.entries(extraFields)) {
      if (v === null || v === undefined) continue;
      fd.append(k, String(v));
    }

    // нові фото
    selected.slice(0, MAX_FILES).forEach(f => fd.append('images[]', f));

    const res = await fetch(url, {
      method: 'POST',
      body: fd,
      credentials: 'include'
    });

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(
        text.replace(/<[^>]*>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 300) || 'Сервер повернув не-JSON'
      );
    }

    if (!res.ok || !data || !data.ok) {
      const err = data && data.error ? data.error : ('HTTP ' + res.status);
      throw new Error(err);
    }
    return data;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearMsg();

    const submitBtn = form.querySelector('button[type="submit"]');
    const oldBtnText = submitBtn ? submitBtn.textContent : '';

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = editingId ? 'Збереження…' : 'Створення…';
    }

    try {
      let data;
      if (editingId) {
        // оновлення: відправляємо FormData з id + новими фото
        data = await apiMultipart('api/listings/update.php', { id: editingId });
      } else {
        // створення
        data = await apiMultipart('api/listings/create.php');
      }

      const newId = data?.item?.id ?? data?.id ?? editingId;
      location.href = 'listing-view.html?id=' + encodeURIComponent(newId);

    } catch (err) {
      setMsg(err.message || 'Помилка збереження оголошення', 'err');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = oldBtnText;
      }
    }
  });
});
