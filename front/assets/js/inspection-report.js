const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function conditionText(v) {
  return {
    good: 'Добрий',
    normal: 'Нормальний',
    bad: 'Поганий',
    not_checked: 'Не перевірено'
  }[v] || '—';
}

function conditionBadge(v) {
  const cls = {
    good: 'good',
    normal: 'info',
    bad: 'warn',
    not_checked: 'info'
  }[v] || 'info';

  return `<span class="badge ${cls}">${esc(conditionText(v))}</span>`;
}

async function fetchReport(orderId) {
  const res = await fetch('api/inspections/report-get.php?order_id=' + encodeURIComponent(orderId), {
    credentials: 'include',
    headers: { Accept: 'application/json' },
    cache: 'no-store'
  });

  const data = await res.json();

  if (!res.ok || !data.ok || !data.data) {
    throw new Error(data.error || 'Звіт не знайдено');
  }

  return data.data;
}

function renderClientReport(report) {
  const items = report.items || [];

  return `
    <div class="report-box">
      <div class="report-head">
        <div>
          <h3>Звіт перевірки авто</h3>
          <p class="muted">Дата: ${esc(report.created_at || '—')}</p>
        </div>
        <div>Загальний стан: ${conditionBadge(report.overall_condition)}</div>
      </div>

      <div class="section-subtle">
        <strong>Фінальний висновок:</strong>
        <p class="muted">${esc(report.final_comment || '—')}</p>
      </div>

      <table class="report-table mt-3">
        <thead>
          <tr>
            <th>Категорія</th>
            <th>Пункт</th>
            <th>Стан</th>
            <th>Коментар</th>
          </tr>
        </thead>
        <tbody>
          ${items.map(item => `
            <tr>
              <td>${esc(item.category)}</td>
              <td>${esc(item.title)}</td>
              <td>${conditionBadge(item.condition_status)}</td>
              <td>${esc(item.comment || 'Без коментаря')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function groupByCategory(items) {
  return items.reduce((acc, item) => {
    const key = item.category || 'Інше';
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});
}

function renderInspectorReport(report, orderId) {
  const groups = groupByCategory(report.items || []);

  return `
    <div class="report-box">
      <div class="report-head">
        <div>
          <h3>Карта звіту інспектора</h3>
          <p class="muted">Дата: ${esc(report.created_at || '—')}</p>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center">
          ${conditionBadge(report.overall_condition)}
          <button class="btn primary report-edit-open" data-order-id="${esc(orderId)}" type="button">
            Редагувати звіт
          </button>
        </div>
      </div>

      <div class="section-subtle">
        <strong>Фінальний висновок:</strong>
        <p class="muted">${esc(report.final_comment || '—')}</p>
      </div>

      ${Object.entries(groups).map(([category, items]) => `
        <h3 class="report-category">${esc(category)}</h3>
        ${items.map(item => `
          <div class="report-card">
            <div class="row-between">
              <strong>${esc(item.title)}</strong>
              ${conditionBadge(item.condition_status)}
            </div>
            <p class="muted">${esc(item.comment || 'Без коментаря')}</p>
          </div>
        `).join('')}
      `).join('')}
    </div>
  `;
}

function renderEditForm(report, orderId) {
  const items = report.items || [];

  return `
    <div class="report-box">
      <h3>Редагування звіту</h3>

      <div class="form-row">
        <label>Загальний стан авто</label>
        <select class="input" id="editOverall${esc(orderId)}">
          <option value="good" ${report.overall_condition === 'good' ? 'selected' : ''}>Добрий</option>
          <option value="normal" ${report.overall_condition === 'normal' ? 'selected' : ''}>Нормальний</option>
          <option value="bad" ${report.overall_condition === 'bad' ? 'selected' : ''}>Поганий</option>
        </select>
      </div>

      <div class="report-edit-grid">
        ${items.map((item, idx) => `
          <div class="report-edit-item">
            <input type="hidden" id="editCategory${esc(orderId)}_${idx}" value="${esc(item.category)}">
            <input type="hidden" id="editTitle${esc(orderId)}_${idx}" value="${esc(item.title)}">

            <strong>${esc(item.category)} — ${esc(item.title)}</strong>

            <div class="form-row mt-2">
              <label>Стан</label>
              <select class="input" id="editStatus${esc(orderId)}_${idx}">
                <option value="good" ${item.condition_status === 'good' ? 'selected' : ''}>Добрий</option>
                <option value="normal" ${item.condition_status === 'normal' ? 'selected' : ''}>Нормальний</option>
                <option value="bad" ${item.condition_status === 'bad' ? 'selected' : ''}>Поганий</option>
                <option value="not_checked" ${item.condition_status === 'not_checked' ? 'selected' : ''}>Не перевірено</option>
              </select>
            </div>

            <div class="form-row">
              <label>Коментар</label>
              <textarea class="input" id="editComment${esc(orderId)}_${idx}" rows="2">${esc(item.comment || '')}</textarea>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="form-row mt-3">
        <label>Фінальний висновок</label>
        <textarea class="input" id="editFinal${esc(orderId)}" rows="4">${esc(report.final_comment || '')}</textarea>
      </div>

      <div class="mt-3" style="display:flex; gap:8px; flex-wrap:wrap">
        <button class="btn primary report-save-edit" data-order-id="${esc(orderId)}" data-count="${items.length}" type="button">
          Зберегти зміни
        </button>
        <button class="btn report-cancel-edit" data-order-id="${esc(orderId)}" type="button">
          Скасувати
        </button>
      </div>
    </div>
  `;
}

async function openReport(orderId, mode, btn = null) {
  const box =
    $('clientReport' + orderId) ||
    $('reportForm' + orderId);

  if (!box) return;

  const alreadyOpen =
    box.style.display !== 'none' &&
    box.innerHTML.trim() !== '';

  if (alreadyOpen) {
    box.style.display = 'none';
    box.innerHTML = '';

    if (btn) {
      btn.textContent = 'Переглянути звіт';
    }

    return;
  }

  box.style.display = '';
  box.innerHTML = '<div class="muted">Завантаження звіту…</div>';

  if (btn) {
    btn.textContent = 'Згорнути звіт';
  }

  try {
    const report = await fetchReport(orderId);

    box.dataset.reportJson = JSON.stringify(report);

    box.innerHTML =
      mode === 'inspector'
        ? renderInspectorReport(report, orderId)
        : renderClientReport(report);

  } catch (err) {
    box.innerHTML =
      `<div class="note danger">${esc(err.message)}</div>`;

    if (btn) {
      btn.textContent = 'Переглянути звіт';
    }
  }
}

function openEdit(orderId) {
  const box = $('clientReport' + orderId) || $('reportForm' + orderId);
  if (!box) return;

  const report = JSON.parse(box.dataset.reportJson || '{}');
  box.innerHTML = renderEditForm(report, orderId);
}

async function saveEdit(orderId, count) {
  const checklist = [];

  for (let i = 0; i < count; i++) {
    checklist.push({
      category: $('editCategory' + orderId + '_' + i)?.value || '',
      title: $('editTitle' + orderId + '_' + i)?.value || '',
      condition_status: $('editStatus' + orderId + '_' + i)?.value || 'not_checked',
      comment: $('editComment' + orderId + '_' + i)?.value || ''
    });
  }

  const payload = {
    order_id: orderId,
    overall_condition: $('editOverall' + orderId)?.value || 'normal',
    final_comment: $('editFinal' + orderId)?.value || '',
    checklist
  };

  const res = await fetch('api/inspections/report-update.php', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    credentials: 'include',
    body: JSON.stringify(payload)
  });

  const data = await res.json();

  if (!res.ok || !data.ok) {
    alert(data.error || 'Помилка збереження');
    return;
  }

  alert('Звіт оновлено ✅');
  openReport(orderId, 'inspector');
}

document.addEventListener('click', (e) => {
  const viewBtn = e.target.closest('.report-view-btn');
  if (viewBtn) {
    e.preventDefault();

    const orderId = viewBtn.dataset.orderId;
    const isInspector = !!viewBtn.closest('#inspectorOrdersView');

openReport(
  orderId,
  isInspector ? 'inspector' : 'client',
  viewBtn
);
    return;
  }

  const editBtn = e.target.closest('.report-edit-open');
  if (editBtn) {
    e.preventDefault();
    openEdit(editBtn.dataset.orderId);
    return;
  }

  const saveBtn = e.target.closest('.report-save-edit');
  if (saveBtn) {
    e.preventDefault();
    saveEdit(saveBtn.dataset.orderId, Number(saveBtn.dataset.count || 0));
    return;
  }

  const cancelBtn = e.target.closest('.report-cancel-edit');
  if (cancelBtn) {
    e.preventDefault();
    openReport(cancelBtn.dataset.orderId, 'inspector');
  }
});