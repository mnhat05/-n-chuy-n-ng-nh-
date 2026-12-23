const $ = id => document.getElementById(id);
let me = null, page = 1, pages = 1;

function summaryVi(summary) {
  if (!summary) return 'Không phát hiện';
  return summary.split(',').map(part => {
    const match = part.trim().match(/^(.+):\s*(\d+)$/);
    return match ? `${classNameVi(match[1])}: ${match[2]}` : part.trim();
  }).join(', ');
}

async function loadStats() {
  const s = await api('/api/stats?scope=' + $('scope').value);
  $('statCards').innerHTML = [
    ['▤', 'Số lần nhận diện đã lưu', s.runs],
    ['✦', 'Tổng đối tượng phát hiện', s.objects],
    ['⌁', 'Thời gian xử lý trung bình', (s.avg_ms == null ? 0 : s.avg_ms) + ' ms']
  ].map(([icon, title, value]) => `<div class="col-md-4"><div class="dashboard-stat">
      <span class="stat-icon">${icon}</span><span>${title}</span><strong>${esc(value)}</strong></div></div>`).join('');

  const max = s.top.length ? s.top[0].count : 1;
  $('topBars').innerHTML = s.top.length ? s.top.map(t => `
    <div class="mb-2">
      <div class="d-flex justify-content-between small">
        <span>${esc(classNameVi(t.name))}</span><span>${t.count} lần · tin cậy TB ${t.avg_score}%</span></div>
      <div class="progress" style="height:10px"><div class="progress-bar" style="width:${(t.count / max) * 100}%"></div></div>
    </div>`).join('') : '<span class="text-muted">Chưa có dữ liệu.</span>';
}

async function loadRows() {
  const qs = new URLSearchParams({ page, limit: 10, scope: $('scope').value, q: $('q').value.trim() });
  const d = await api('/api/history?' + qs);
  pages = d.pages;
  $('rows').innerHTML = d.rows.length ? d.rows.map(r => `
    <tr>
      <td>${r.id}</td>
      <td>${esc(r.created_at)}</td>
      <td>${esc(r.username)}</td>
      <td>${r.source === 'camera' ? 'Camera' : 'Tải ảnh'}</td>
      <td class="text-truncate" style="max-width:140px">${esc(r.image_name)}</td>
      <td>${esc(summaryVi(r.summary))}</td>
      <td>${r.inference_ms == null ? '' : Math.round(r.inference_ms)}</td>
      <td class="text-nowrap">
        <button class="btn btn-sm btn-outline-primary" data-view="${r.id}">Xem</button>
        <button class="btn btn-sm btn-outline-danger" data-del="${r.id}">Xóa</button>
      </td>
    </tr>`).join('') : '<tr><td colspan="8" class="text-center text-muted">Chưa có bản ghi.</td></tr>';
  $('pageInfo').textContent = `Trang ${d.page}/${d.pages} (${d.total} bản ghi)`;
  $('prev').disabled = page <= 1;
  $('next').disabled = page >= pages;
}

async function reloadAll() {
  try { await Promise.all([loadStats(), loadRows()]); }
  catch (e) { alert(e.message); }
}

$('rows').addEventListener('click', async e => {
  const v = e.target.dataset.view, d = e.target.dataset.del;
  try {
    if (v) {
      const h = await api('/api/history/' + v);
      $('detailBody').innerHTML = `
        <p class="mb-2"><b>#${h.id}</b> · ${esc(h.created_at)} · ${esc(h.username)} ·
           ${h.source === 'camera' ? 'Camera' : 'Tải ảnh'} · ${esc(h.image_name)}<br>
           Ngưỡng: ${Math.round((h.threshold || 0) * 100)}% · Xử lý: ${Math.round(h.inference_ms || 0)} ms ·
           ${h.object_count} đối tượng</p>
        <div class="table-responsive"><table class="table table-sm">
          <thead><tr><th>Đối tượng</th><th>Độ tin cậy</th><th>Màu sắc</th><th>Giới tính</th><th>Vị trí (x, y)</th><th>Kích thước (w × h)</th></tr></thead>
          <tbody>${h.items.map(i => `<tr><td>${esc(classNameVi(i.class_name))}<small class="result-object-meta">${OBJECT_GROUP_NAMES[objectGroup(i.class_name)]}</small></td><td>${(i.score * 100).toFixed(1)}%</td>
            <td>${renderObjectColor(i.class_name, { name: i.color_name, hex: i.color_hex })}</td>
            <td>${isPersonClass(i.class_name) ? esc(i.gender || 'Chưa xác nhận') : '—'}</td>
            <td>${Math.round(i.x)}, ${Math.round(i.y)}</td><td>${Math.round(i.w)} × ${Math.round(i.h)}</td></tr>`).join('')
            || '<tr><td colspan="6" class="text-muted">Không có đối tượng</td></tr>'}</tbody>
        </table></div>`;
      new bootstrap.Modal($('detailModal')).show();
    } else if (d) {
      if (!confirm('Xóa bản ghi #' + d + '?')) return;
      await api('/api/history/' + d, { method: 'DELETE' });
      reloadAll();
    }
  } catch (err) { alert(err.message); }
});

$('btnSearch').onclick = () => { page = 1; reloadAll(); };
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { page = 1; reloadAll(); } });
$('scope').onchange = () => { page = 1; reloadAll(); };
$('prev').onclick = () => { if (page > 1) { page--; loadRows(); } };
$('next').onclick = () => { if (page < pages) { page++; loadRows(); } };

(async () => {
  me = await initNav('history');
  if (!me) { location.href = '/login.html'; return; }
  $('profileName').textContent = me.full_name || me.username;
  $('profileUsername').textContent = '@' + me.username;
  $('profileAvatar').textContent = (me.full_name || me.username).slice(0, 1).toUpperCase();
  $('profileRole').textContent = ROLE_LABEL[me.role] || 'Người dùng';
  if (me.role === 'admin' || me.role === 'nhanvien') $('scope').classList.remove('d-none');
  reloadAll();
})();
