const PROFILE_CACHE_KEY = 'automind-profile-contact';

const citySelect = document.getElementById('city');
const phoneInput = document.getElementById('phone');
const prefInput = document.getElementById('pref');

const cityView = document.getElementById('vCity');
const phoneView = document.getElementById('vPhone');
const prefView = document.getElementById('vPref');

const profileForm = document.getElementById('profileForm');

function setProfileContactUI(user) {
  const city = String(user?.city || '').trim();
  const phone = String(user?.phone || '').trim();
  const pref = String(user?.pref || '').trim();

  if (cityView) cityView.textContent = city || '—';
  if (phoneView) phoneView.textContent = phone || '—';
  if (prefView) prefView.textContent = pref || '—';

  if (citySelect) citySelect.value = city;
  if (phoneInput) phoneInput.value = phone;
  if (prefInput) prefInput.value = pref;

  localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify({
    city,
    phone,
    pref
  }));
}

async function loadProfileContact() {
  const cached = localStorage.getItem(PROFILE_CACHE_KEY);

  if (cached) {
    try {
      setProfileContactUI(JSON.parse(cached));
    } catch {}
  }

  try {
    const res = await fetch('api/auth/me.php?v=' + Date.now(), {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Accept': 'application/json',
        'Cache-Control': 'no-cache'
      },
      cache: 'no-store'
    });

    const data = await res.json();
    const user = data.user || data?.data?.user || null;

    if (!res.ok || !user) return;

    setProfileContactUI(user);
  } catch (err) {
    console.warn('Не вдалося завантажити контактні дані:', err);
  }
}

if (profileForm) {
  profileForm.addEventListener('submit', () => {
    setProfileContactUI({
      city: citySelect?.value || '',
      phone: phoneInput?.value || '',
      pref: prefInput?.value || ''
    });
  });
}

document.addEventListener('DOMContentLoaded', loadProfileContact);
window.addEventListener('pageshow', loadProfileContact);