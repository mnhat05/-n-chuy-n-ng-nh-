let me = null;
let users = [];

async function loadUsers() {
  users = await api('/api/users');
  document.getElementById('totalUsers').textContent = users.length;
  document.getElementById('totalAdmins').textContent = users.filter(u => u.role === 'admin').length;
  document.getElementById('totalMembers').textContent = users.filter(u => u.role === 'nguoidung').length;
  document.getElementById('totalHistory').textContent = users.reduce((sum, u) => sum + Number(u.history_count || 0), 0);
  renderUsers();
}

function renderUsers() {
  const query = document.getElementById('userSearch').value.trim().toLowerCase();
  const filtered = users.filter(u => [u.username, u.full_name].some(value => String(value || '').toLowerCase().includes(query)));
  document.getElementById('users').innerHTML = filtered.length ? filtered.map(u => {
    const self = u.id === me.id;
    return `<tr>
      <td class="text-muted">#${u.id}</td><td><strong>${esc(u.username)}</strong></td><td>${esc(u.full_name)}</td>
      <td><select class="form-select form-select-sm w-auto" data-role="${u.id}" ${self ? 'disabled' : ''}>
        ${Object.entries(ROLE_LABEL).map(([k, v]) =>
          `<option value="${k}" ${u.role === k ? 'selected' : ''}>${v}</option>`).join('')}
      </select></td>
      <td>${esc(u.created_at)}</td><td><span class="badge rounded-pill text-bg-light">${u.history_count}</span></td>
      <td><button class="btn btn-sm btn-outline-danger" data-del="${u.id}" ${self ? 'disabled' : ''}>Xóa tài khoản</button></td>
    </tr>`;
  }).join('') : '<tr><td colspan="7" class="text-center text-muted py-4">Không tìm thấy tài khoản phù hợp.</td></tr>';
}

document.getElementById('users').addEventListener('change', async e => {
  if (!e.target.dataset.role) return;
  try {
    await api(`/api/users/${e.target.dataset.role}/role`, { method: 'PUT', body: { role: e.target.value } });
    await loadUsers();
  } catch (err) {
    alert(err.message);
    loadUsers().catch(showAdminError);
  }
});

document.getElementById('users').addEventListener('click', async e => {
  const id = e.target.dataset.del;
  if (!id || !confirm('Xóa tài khoản này cùng toàn bộ lịch sử của họ?')) return;
  try { await api('/api/users/' + id, { method: 'DELETE' }); await loadUsers(); }
  catch (err) { alert(err.message); }
});

function showAdminError(error) {
  const box = document.getElementById('adminError');
  box.textContent = error.message || 'Không thể tải dữ liệu quản trị.';
  box.classList.remove('d-none');
}
document.getElementById('userSearch').addEventListener('input', renderUsers);

const createUserForm = document.getElementById('createUserForm');
const createUserModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('createUserModal'));
const createUserError = document.getElementById('createUserError');

createUserForm.addEventListener('submit', async e => {
  e.preventDefault();
  createUserError.classList.add('d-none');
  const submit = document.getElementById('createUserSubmit');
  submit.disabled = true;
  try {
    await api('/api/users', {
      method: 'POST',
      body: {
        full_name: document.getElementById('newFullName').value.trim(),
        username: document.getElementById('newUsername').value.trim(),
        password: document.getElementById('newPassword').value,
        role: document.getElementById('newRole').value
      }
    });
    createUserModal.hide();
    const notice = document.getElementById('adminNotice');
    notice.textContent = 'Tài khoản đã được tạo thành công.';
    notice.classList.remove('d-none');
    try { await loadUsers(); } catch (error) { showAdminError(error); }
  } catch (error) {
    createUserError.textContent = error.message || 'Không thể tạo tài khoản.';
    createUserError.classList.remove('d-none');
  } finally {
    submit.disabled = false;
  }
});

document.getElementById('createUserModal').addEventListener('hidden.bs.modal', () => {
  createUserForm.reset();
  createUserError.classList.add('d-none');
});

(async () => {
  me = await initNav('admin');
  if (!me || me.role !== 'admin') { location.href = '/index.html'; return; }
  try { await loadUsers(); } catch (error) { showAdminError(error); }
})();
