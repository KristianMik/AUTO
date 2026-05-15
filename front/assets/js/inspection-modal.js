const $ = (id) => document.getElementById(id);

let selectedPackageId = null;
let selectedInspectorId = null;
let packagesLoaded = false;

function getListingId() {
  const id = new URLSearchParams(location.search).get('id');
  return id && /^\d+$/.test(id) ? id : null;
}

function openModal() {
  const modal = $('inspectionModal');
  if (!modal) return;

  const cityFromListing = $('city')?.textContent?.trim();
  if ($('inspectionCity') && cityFromListing && cityFromListing !== '—') {
    $('inspectionCity').value = cityFromListing;
  }

  modal.classList.add('open');
  loadPackages();
}

function closeModal() {
  $('inspectionModal')?.classList.remove('open');
}

function showMsg(text, type = 'info') {
  const msg = $('inspectionMsg');
  if (!msg) return;

  msg.textContent = text;
  msg.className = 'note ' + type;
  msg.style.display = text ? 'block' : 'none';
}

async function loadPackages() {
  if (packagesLoaded) return;

  const box = $('inspectionPackages');
  if (!box) return;

  box.innerHTML = '<div class="muted">Завантаження пакетів...</div>';

  try {
    const res = await fetch('api/inspections/packages.php', {
      credentials: 'include'
    });

    const data = await res.json();
    const items = data.data || [];

    box.innerHTML = items.map(p => `
      <div class="inspection-package" data-id="${p.id}">
        <h4>${p.name}</h4>
        <p>${p.price_uah ?? p.price ?? 0} грн</p>
      </div>
    `).join('');

    box.querySelectorAll('.inspection-package').forEach(card => {
      card.addEventListener('click', () => {
        box.querySelectorAll('.inspection-package').forEach(x => x.classList.remove('active'));
        card.classList.add('active');
        selectedPackageId = card.dataset.id;
        updateCreateBtn();
      });
    });

    packagesLoaded = true;
  } catch (e) {
    box.innerHTML = '<div class="note danger">Не вдалося завантажити пакети</div>';
  }
}

async function findInspectors() {
  const city = $('inspectionCity')?.value?.trim();
  const box = $('inspectionInspectors');

  selectedInspectorId = null;
  updateCreateBtn();

  if (!city) {
    showMsg('Місто авто не знайдено.', 'danger');
    return;
  }

  if (!box) return;

  box.innerHTML = '<div class="muted">Пошук інспекторів...</div>';
  showMsg('', 'info');

  try {
    const res = await fetch('api/inspections/inspectors.php?city=' + encodeURIComponent(city), {
      credentials: 'include'
    });

    const data = await res.json();
    const items = data.data || [];

    if (!items.length) {
      box.innerHTML = '<div class="note danger">Інспекторів у цьому місті поки немає.</div>';
      return;
    }

    box.innerHTML = items.map(i => `
      <div class="inspection-inspector" data-id="${i.id}">
        <h4>${i.name || 'Інспектор'}</h4>
        <p>${i.city || '—'} · ⭐ ${i.rating ?? '0.00'} · виконано: ${i.completed_orders ?? 0}</p>
      </div>
    `).join('');

    box.querySelectorAll('.inspection-inspector').forEach(card => {
      card.addEventListener('click', () => {
        box.querySelectorAll('.inspection-inspector').forEach(x => x.classList.remove('active'));
        card.classList.add('active');
        selectedInspectorId = card.dataset.id;
        updateCreateBtn();
      });
    });

  } catch (e) {
    box.innerHTML = '<div class="note danger">Помилка пошуку інспекторів</div>';
  }
}

function updateCreateBtn() {
  const btn = $('createInspectionBtn');
  if (!btn) return;

  btn.disabled = !(selectedPackageId && selectedInspectorId);
}

async function createInspection(e) {
  e.preventDefault();

  const listingId = getListingId();

  if (!listingId) {
    showMsg('Не знайдено ID оголошення.', 'danger');
    return;
  }

  if (!selectedPackageId || !selectedInspectorId) {
    showMsg('Оберіть пакет та інспектора.', 'danger');
    return;
  }

  const payload = {
    listing_id: listingId,
    inspector_id: selectedInspectorId,
    package_id: selectedPackageId,
    car_city: $('inspectionCity')?.value?.trim() || '',
    date: $('inspectionDate')?.value || '',
    time: $('inspectionTime')?.value || '',
    comment: $('inspectionComment')?.value?.trim() || ''
  };

  try {
    showMsg('Створення замовлення...', 'info');

    const res = await fetch('api/inspections/create.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload)
    });

    const data = await res.json();

    if (!res.ok || !data.ok) {
      showMsg(data.error || 'Помилка створення замовлення.', 'danger');
      return;
    }

    showMsg('Замовлення створено ✅', 'success');

    setTimeout(() => {
      closeModal();
      location.href = 'profile.html';
    }, 900);

  } catch (e) {
    showMsg('Помилка мережі.', 'danger');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  $('inspectionBtn')?.addEventListener('click', openModal);
  $('inspectionClose')?.addEventListener('click', closeModal);
  $('findInspectorsBtn')?.addEventListener('click', findInspectors);
  $('inspectionForm')?.addEventListener('submit', createInspection);

  $('inspectionModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'inspectionModal') closeModal();
  });
});