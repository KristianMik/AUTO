// --- auth gate ---
async function apiMe(){
  const r = await fetch('api/auth/me.php', {
    headers:{'Accept':'application/json'},
    credentials:'include'
  });
  try {
    const j = await r.json();
    return r.ok ? j.user : null;
  } catch {
    return null;
  }
}

(async ()=>{
  const me = await apiMe();
  if(!me){
    const here = location.pathname + location.search;
    location.href = 'login.html?redirect=' + encodeURIComponent(here);
    return;
  }
})();

document.addEventListener('DOMContentLoaded', () => {
  const form     = document.getElementById('listingForm');
  const dropzone = document.getElementById('dropzone');
  const input    = document.getElementById('imagesInput');
  const previews = document.getElementById('previews');
  const imgErr   = document.getElementById('imgErr');
  const imgCount = document.getElementById('imgCount');

  // лайтбокс
  const viewer    = document.getElementById('imgViewer');
  const viewerImg = document.getElementById('imgViewerImg');
  const viewerCap = document.getElementById('imgViewerCap');
  const btnPrev   = viewer?.querySelector('.lb-prev');
  const btnNext   = viewer?.querySelector('.lb-next');
  const btnClose  = viewer?.querySelector('.lb-close');

  // регіони/міста
  const regionSel = document.getElementById('region');
  const citySel   = document.getElementById('city');
  const latInput  = document.getElementById('lat'); // hidden
  const lngInput  = document.getElementById('lng'); // hidden

  // структура геоданих
  let geo = {
    regions: [],              // ["Львівська", ...]
    citiesByRegion: {},       // { "Львівська": [ {name,lat,lng}, ... ] }
    coordsByCity: {}          // "Львів" -> {lat,lng}
  };

  const MAX_FILES = 10;
  const MAX_SIZE  = 6 * 1024 * 1024; // 6MB
  const ALLOWED   = ['image/jpeg','image/png','image/webp'];

  let selected = [];     // File[]
  let currentIndex = -1; // для лайтбокса

  // ---- helpers ----
  const showErr = (m)=>{
    if(imgErr){
      imgErr.textContent = m || '';
      imgErr.style.display = m ? 'block' : 'none';
    }
  };
  const updateCount = ()=>{
    if(imgCount) imgCount.textContent = `(${selected.length}/${MAX_FILES})`;
  };

  const objUrlFor = (i)=> selected[i] ? URL.createObjectURL(selected[i]) : '';

  function openViewer(i){
    if(!viewer || !selected.length) return;
    currentIndex = Math.max(0, Math.min(i, selected.length-1));
    const f = selected[currentIndex];
    const url = objUrlFor(currentIndex);
    viewerImg.src = url;
    viewerCap.innerHTML = `${f.name} (${currentIndex+1}/${selected.length}) · <a href="${url}" target="_blank" rel="noopener">Відкрити у вкладці</a>`;
    viewer.hidden = false;
    document.body.style.overflow = 'hidden';
    if (btnPrev) btnPrev.style.display = selected.length > 1 ? '' : 'none';
    if (btnNext) btnNext.style.display = selected.length > 1 ? '' : 'none';
  }
  function closeViewer(){
    if(!viewer) return;
    viewer.hidden = true;
    document.body.style.overflow = '';
    currentIndex = -1;
  }
  function showDelta(d){
    if(currentIndex < 0 || !selected.length) return;
    currentIndex = (currentIndex + d + selected.length) % selected.length;
    const f = selected[currentIndex];
    const url = objUrlFor(currentIndex);
    viewerImg.src = url;
    viewerCap.innerHTML = `${f.name} (${currentIndex+1}/${selected.length}) · <a href="${url}" target="_blank" rel="noopener">Відкрити у вкладці</a>`;
  }

  function renderPreviews(){
    if(!previews) return;
    previews.innerHTML = '';
    selected.forEach((file, idx)=>{
      const url  = URL.createObjectURL(file);
      const wrap = document.createElement('div');
      wrap.className = 'thumbx';
      wrap.innerHTML = `
        <img src="${url}" alt="">
        <button type="button" aria-label="Видалити">&times;</button>
      `;
      wrap.querySelector('img').onclick = () => openViewer(idx);
      wrap.querySelector('button').onclick = () => {
        const wasCurrent = (idx === currentIndex);
        selected.splice(idx,1);
        renderPreviews();
        updateCount();
        if(!viewer?.hidden){
          if(!selected.length){
            closeViewer();
          } else if(wasCurrent){
            currentIndex = Math.min(currentIndex, selected.length-1);
            showDelta(0);
          } else if(idx < currentIndex){
            currentIndex -= 1;
            showDelta(0);
          }
        }
        URL.revokeObjectURL(url);
      };
      previews.appendChild(wrap);
    });
  }

  function addFiles(files){
    showErr('');
    for(const f of Array.from(files || [])){
      if(selected.length >= MAX_FILES){
        showErr(`Максимум ${MAX_FILES} фото`);
        break;
      }
      if(!ALLOWED.includes(f.type)){
        showErr('Дозволено JPG/PNG/WebP');
        continue;
      }
      if(f.size > MAX_SIZE){
        showErr('Зображення > 6 МБ');
        continue;
      }
      selected.push(f);
    }
    renderPreviews();
    updateCount();
  }

  // ---- drag&drop / input ----
  input?.addEventListener('change', e => addFiles(e.target.files));
  ['dragenter','dragover'].forEach(ev =>
    dropzone?.addEventListener(ev, e => {
      e.preventDefault(); e.stopPropagation();
      dropzone.style.opacity='0.92';
    })
  );
  ['dragleave','drop'].forEach(ev =>
    dropzone?.addEventListener(ev, e => {
      e.preventDefault(); e.stopPropagation();
      dropzone.style.opacity='1';
    })
  );
  dropzone?.addEventListener('drop', e => addFiles(e.dataTransfer.files));
  dropzone?.addEventListener('click', e=>{
    if(e.target && e.target.id === 'pickBtn') return; // label сам клікне input
    input?.click();
  });

  // ---- регіони/міста + координати ----
  async function loadGeo(){
    try{
      const r = await fetch('assets/data/ua-cities.json', {cache:'no-store'});
      if(!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if(!Array.isArray(j?.regions) || !j.citiesByRegion){
        throw new Error('Некоректний формат ua-cities.json');
      }

      geo.regions = j.regions;
      geo.citiesByRegion = {};
      geo.coordsByCity = {};

      for (const [region, list] of Object.entries(j.citiesByRegion)) {
        const normList = (list || []).map(item => {
          // підтримка і старого формату ["Львів", "Дрогобич"] і нового [{name,lat,lng}]
          if (typeof item === 'string') {
            return { name: item, lat: null, lng: null };
          }
          return {
            name: item.name,
            lat: typeof item.lat === 'number' ? item.lat : null,
            lng: typeof item.lng === 'number' ? item.lng : null
          };
        });

        geo.citiesByRegion[region] = normList;

        normList.forEach(c => {
          if(c.lat != null && c.lng != null){
            geo.coordsByCity[c.name] = { lat: c.lat, lng: c.lng };
          }
        });
      }
    }catch(e){
      console.error('Не вдалося завантажити ua-cities.json, fallback:', e);
      // fallback (кілька найбільших з координатами)
      geo = {
        regions: ['Київська','Львівська','Дніпропетровська','Харківська','Одеська'],
        citiesByRegion: {
          'Київська': [
            { name:'Київ', lat:50.450001, lng:30.523333 }
          ],
          'Львівська': [
            { name:'Львів', lat:49.842957, lng:24.031111 },
            { name:'Дрогобич', lat:49.353, lng:23.505 },
            { name:'Стрий', lat:49.2563, lng:23.8468 }
          ],
          'Дніпропетровська': [
            { name:'Дніпро', lat:48.467, lng:35.041 },
            { name:'Кривий Ріг', lat:47.9105, lng:33.3918 }
          ],
          'Харківська': [
            { name:'Харків', lat:49.9935, lng:36.2304 }
          ],
          'Одеська': [
            { name:'Одеса', lat:46.482526, lng:30.7233095 }
          ]
        },
        coordsByCity: {}
      };

      for(const list of Object.values(geo.citiesByRegion)){
        list.forEach(c => {
          if(c.lat != null && c.lng != null){
            geo.coordsByCity[c.name] = { lat: c.lat, lng: c.lng };
          }
        });
      }
    }

    fillRegions();
  }

  function fillRegions(){
    if(!regionSel) return;
    regionSel.length = 1; // лишаємо "Область"
    geo.regions.forEach(r=>{
      const opt = document.createElement('option');
      opt.value = r;
      opt.textContent = r;
      regionSel.appendChild(opt);
    });
  }

  function fillCities(region){
    if(!citySel) return;
    citySel.length = 1; // лишаємо "Місто"

    const list = geo.citiesByRegion[region] || [];
    list.forEach(c=>{
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.textContent = c.name;
      if(c.lat != null && c.lng != null){
        opt.dataset.lat = c.lat;
        opt.dataset.lng = c.lng;
      }
      citySel.appendChild(opt);
    });
  }

  regionSel?.addEventListener('change', e => {
    fillCities(e.target.value);
    // при зміні області — координати скидаємо
    if(latInput) latInput.value = '';
    if(lngInput) lngInput.value = '';
  });

  citySel?.addEventListener('change', e => {
    const opt = e.target.selectedOptions[0];
    if(!opt) return;

    let lat = opt.dataset.lat;
    let lng = opt.dataset.lng;

    // якщо немає data-атрибутів, пробуємо по імені міста з coordsByCity
    if((lat === undefined || lng === undefined) && geo.coordsByCity[opt.value]){
      lat = geo.coordsByCity[opt.value].lat;
      lng = geo.coordsByCity[opt.value].lng;
    }

    if(latInput) latInput.value = lat ?? '';
    if(lngInput) lngInput.value = lng ?? '';
  });

  loadGeo();

  // ---- submit ----
  form?.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const msg = document.getElementById('msg');
    msg.style.display='none';
    msg.textContent='';

    const fd = new FormData(form); // текстові поля + чекбокси + lat/lng

    selected.slice(0, MAX_FILES).forEach(f => fd.append('images[]', f));

    try{
      const r = await fetch('api/listings/create.php', {
        method:'POST',
        body: fd,
        credentials:'include'
      });
      const text = await r.text();
      let j;
      try { j = JSON.parse(text); }
      catch {
        throw new Error(
          text.replace(/<[^>]*>/g,' ')
              .replace(/\s+/g,' ')
              .trim()
              .slice(0,300) || 'Сервер повернув не-JSON'
        );
      }
      if(!r.ok) throw new Error(j?.error || ('HTTP '+r.status));

      msg.textContent = 'Збережено, відкриваю...';
      msg.style.display = 'inline-block';
      location.href = j.url || ('listing.html?id=' + j.id);
    }catch(ex){
      msg.textContent = ex.message;
      msg.style.display = 'inline-block';
    }
  });

  // ---- лайтбокс події ----
  btnClose?.addEventListener('click', closeViewer);
  btnPrev ?.addEventListener('click', () => showDelta(-1));
  btnNext ?.addEventListener('click', () => showDelta(+1));
  viewer?.addEventListener('click', e => { if(e.target === viewer) closeViewer(); });
  document.addEventListener('keydown', e=>{
    if(viewer?.hidden) return;
    if(e.key === 'Escape')      closeViewer();
    else if(e.key === 'ArrowLeft')  showDelta(-1);
    else if(e.key === 'ArrowRight') showDelta(+1);
  });

  // старт
  updateCount();
  console.debug('[uploader:init]', !!input, !!previews, !!imgCount);
});
