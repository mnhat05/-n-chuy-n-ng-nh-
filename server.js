// Server Express: đăng nhập, phân quyền, API lưu lịch sử nhận diện (SQLite)
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const path = require('path');
const { randomBytes } = require('node:crypto');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const ROLES = ['admin', 'nhanvien', 'nguoidung'];

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '1mb' }));
app.use(session({
  secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 8 }
}));

// ---------- Middleware ----------
// Luôn đọc lại người dùng từ DB để quyền thay đổi có hiệu lực ngay
app.use((req, res, next) => {
  if (req.session.userId) {
    const u = db.prepare('SELECT id, username, full_name, role FROM users WHERE id = ?')
      .get(req.session.userId);
    if (u) req.user = u; else delete req.session.userId;
  }
  next();
});

function requireLogin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Bạn cần đăng nhập' });
  next();
}
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Bạn cần đăng nhập' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Bạn không có quyền thực hiện' });
    next();
  };
}
const canViewAll = u => u && (u.role === 'admin' || u.role === 'nhanvien');

function startSession(req, res, user, status = 200) {
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: 'Lỗi tạo phiên đăng nhập' });
    req.session.userId = user.id;
    res.status(status).json({ user: { id: user.id, username: user.username, full_name: user.full_name, role: user.role } });
  });
}

async function createUser(username, password, name, role) {
  const passwordHash = await bcrypt.hash(password, 10);
  const insert = db.prepare(`
    INSERT INTO users (username, password_hash, full_name, role) VALUES (?, ?, ?, ?)
    ON CONFLICT(username) DO NOTHING`
  ).run(username, passwordHash, name || username, role);
  if (!insert.changes) return null;
  return db.prepare('SELECT id, username, full_name, role, created_at FROM users WHERE id = ?')
    .get(insert.lastInsertRowid);
}

// ---------- Xác thực ----------
app.post('/api/register', async (req, res, next) => {
  const { username, password, full_name } = req.body || {};
  if (typeof username !== 'string' || !/^[a-zA-Z0-9_]{3,30}$/.test(username))
    return res.status(400).json({ error: 'Tên đăng nhập 3-30 ký tự: chữ, số hoặc dấu _' });
  if (typeof password !== 'string' || password.length < 6 || password.length > 72)
    return res.status(400).json({ error: 'Mật khẩu phải từ 6 đến 72 ký tự' });
  const name = typeof full_name === 'string' ? full_name.trim().slice(0, 100) : '';

  if (db.prepare('SELECT id FROM users WHERE username = ?').get(username))
    return res.status(409).json({ error: 'Tên đăng nhập đã tồn tại' });

  try {
    const user = await createUser(username, password, name, 'nguoidung');
    if (!user) return res.status(409).json({ error: 'Tên đăng nhập đã tồn tại' });
    startSession(req, res, user, 201);
  } catch (error) { next(error); }
});

app.post('/api/login', async (req, res, next) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string')
    return res.status(400).json({ error: 'Thiếu tên đăng nhập hoặc mật khẩu' });
  try {
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user || !await bcrypt.compare(password, user.password_hash))
      return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu' });
    startSession(req, res, user);
  } catch (error) { next(error); }
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.json({ ok: true });
  });
});

app.get('/api/me', (req, res) => res.json({ user: req.user || null }));

// ---------- API lịch sử nhận diện ----------
// Lưu 1 lần nhận diện (chỉ nhận JSON kết quả, không nhận ảnh)
app.post('/api/history', requireLogin, (req, res) => {
  const { source, image_name, threshold, inference_ms, results } = req.body || {};
  if (!['upload', 'camera'].includes(source)) return res.status(400).json({ error: 'source phải là upload hoặc camera' });
  if (!Array.isArray(results) || results.length > 100)
    return res.status(400).json({ error: 'results phải là mảng tối đa 100 đối tượng' });

  const items = [];
  for (const r of results) {
    const cls = r && typeof r.class === 'string' ? r.class.slice(0, 50) : '';
    const score = Number(r && r.score);
    const b = r && Array.isArray(r.bbox) ? r.bbox.map(Number) : [];
    if (!cls || !(score >= 0 && score <= 1) || b.length !== 4 || b.some(n => !Number.isFinite(n)))
      return res.status(400).json({ error: 'Dữ liệu đối tượng không hợp lệ' });
    const color = r.color;
    const human = /^(?:openworld:(?:an? )?)?(?:person|human|hand)$/i.test(cls.trim());
    const validColor = !human && color && typeof color.name === 'string' && color.name.trim() &&
      typeof color.hex === 'string' && /^#[0-9a-f]{6}$/i.test(color.hex);
    const person = /^(?:openworld:(?:an? )?)?(?:person|human)$/i.test(cls.trim());
    const gender = person && ['Nam', 'Nữ', 'Khác'].includes(r.gender) ? r.gender : null;
    items.push({ cls, score, b, colorName: validColor ? color.name.trim().slice(0, 32) : null,
      colorHex: validColor ? color.hex.toLowerCase() : null, gender });
  }

  const count = {};
  items.forEach(i => { count[i.cls] = (count[i.cls] || 0) + 1; });
  const summary = Object.entries(count).map(([k, v]) => `${k}: ${v}`).join(', ');

  const insertHistory = db.prepare(`INSERT INTO history
    (user_id, source, image_name, threshold, inference_ms, object_count, summary)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const insertItem = db.prepare(`INSERT INTO history_items
    (history_id, class_name, score, x, y, w, h, color_name, color_hex, gender) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  const save = db.transaction(() => {
    const info = insertHistory.run(
      req.user.id, source,
      typeof image_name === 'string' ? image_name.slice(0, 200) : null,
      Number.isFinite(Number(threshold)) ? Number(threshold) : null,
      Number.isFinite(Number(inference_ms)) ? Number(inference_ms) : null,
      items.length, summary
    );
    items.forEach(i => insertItem.run(info.lastInsertRowid, i.cls, i.score, i.b[0], i.b[1], i.b[2], i.b[3],
      i.colorName, i.colorHex, i.gender));
    return info.lastInsertRowid;
  });

  res.status(201).json({ id: save() });
});

// Danh sách lịch sử: người dùng chỉ thấy của mình; nhân viên/admin xem được tất cả (scope=all)
app.get('/api/history', requireLogin, (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 10));
  const all = canViewAll(req.user) && req.query.scope === 'all';
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const where = [], params = [];
  if (!all) { where.push('h.user_id = ?'); params.push(req.user.id); }
  if (q) { where.push('h.summary LIKE ?'); params.push('%' + q + '%'); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const total = db.prepare(`SELECT COUNT(*) AS n FROM history h ${w}`).get(...params).n;
  const rows = db.prepare(`
    SELECT h.id, h.source, h.image_name, h.threshold, h.inference_ms, h.object_count,
           h.summary, h.created_at, u.username
    FROM history h JOIN users u ON u.id = h.user_id
    ${w} ORDER BY h.id DESC LIMIT ? OFFSET ?`).all(...params, limit, (page - 1) * limit);

  res.json({ page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), rows });
});

// Chi tiết 1 lần nhận diện
app.get('/api/history/:id', requireLogin, (req, res) => {
  const h = db.prepare(`SELECT h.*, u.username FROM history h JOIN users u ON u.id = h.user_id WHERE h.id = ?`)
    .get(req.params.id);
  if (!h) return res.status(404).json({ error: 'Không tìm thấy bản ghi' });
  if (h.user_id !== req.user.id && !canViewAll(req.user)) return res.status(403).json({ error: 'Bạn không có quyền xem' });
  const items = db.prepare('SELECT class_name, score, x, y, w, h, color_name, color_hex, gender FROM history_items WHERE history_id = ? ORDER BY score DESC')
    .all(h.id);
  res.json({ ...h, items });
});

// Xóa: chủ sở hữu hoặc admin
app.delete('/api/history/:id', requireLogin, (req, res) => {
  const h = db.prepare('SELECT id, user_id FROM history WHERE id = ?').get(req.params.id);
  if (!h) return res.status(404).json({ error: 'Không tìm thấy bản ghi' });
  if (h.user_id !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ error: 'Bạn không có quyền xóa' });
  db.prepare('DELETE FROM history WHERE id = ?').run(h.id);
  res.json({ ok: true });
});

// Thống kê: tổng số lần, tổng đối tượng, thời gian suy luận TB, top loại đối tượng
app.get('/api/stats', requireLogin, (req, res) => {
  const all = canViewAll(req.user) && req.query.scope === 'all';
  const cond = all ? '' : 'WHERE h.user_id = ?';
  const p = all ? [] : [req.user.id];

  const totals = db.prepare(`
    SELECT COUNT(*) AS runs, COALESCE(SUM(h.object_count), 0) AS objects,
           ROUND(AVG(h.inference_ms), 1) AS avg_ms
    FROM history h ${cond}`).get(...p);
  const top = db.prepare(`
    SELECT i.class_name AS name, COUNT(*) AS count, ROUND(AVG(i.score) * 100, 1) AS avg_score
    FROM history_items i JOIN history h ON h.id = i.history_id
    ${cond} GROUP BY i.class_name ORDER BY count DESC LIMIT 8`).all(...p);
  res.json({ ...totals, top });
});

// ---------- Quản trị tài khoản (admin) ----------
app.get('/api/users', requireRole('admin'), (req, res) => {
  res.json(db.prepare(`
    SELECT u.id, u.username, u.full_name, u.role, u.created_at,
           (SELECT COUNT(*) FROM history h WHERE h.user_id = u.id) AS history_count
    FROM users u ORDER BY u.id`).all());
});

app.post('/api/users', requireRole('admin'), async (req, res, next) => {
  const body = req.body || {};
  const { password, full_name, role } = body;
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  if (!/^[a-zA-Z0-9_]{3,30}$/.test(username))
    return res.status(400).json({ error: 'Tên đăng nhập 3-30 ký tự: chữ, số hoặc dấu _' });
  if (typeof password !== 'string' || password.length < 6 || password.length > 72)
    return res.status(400).json({ error: 'Mật khẩu phải từ 6 đến 72 ký tự' });
  if (!ROLES.includes(role))
    return res.status(400).json({ error: 'Vai trò không hợp lệ' });
  if (db.prepare('SELECT id FROM users WHERE username = ?').get(username))
    return res.status(409).json({ error: 'Tên đăng nhập đã tồn tại' });

  const name = typeof full_name === 'string' ? full_name.trim().slice(0, 100) : '';
  try {
    const user = await createUser(username, password, name, role);
    if (!user) return res.status(409).json({ error: 'Tên đăng nhập đã tồn tại' });
    res.status(201).json({ user });
  } catch (error) { next(error); }
});

app.put('/api/users/:id/role', requireRole('admin'), (req, res) => {
  const { role } = req.body || {};
  if (!ROLES.includes(role)) return res.status(400).json({ error: 'Vai trò không hợp lệ' });
  if (Number(req.params.id) === req.user.id) return res.status(400).json({ error: 'Không thể đổi vai trò của chính mình' });
  const info = db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Không tìm thấy tài khoản' });
  res.json({ ok: true });
});

app.delete('/api/users/:id', requireRole('admin'), (req, res) => {
  if (Number(req.params.id) === req.user.id) return res.status(400).json({ error: 'Không thể xóa chính mình' });
  const info = db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Không tìm thấy tài khoản' });
  res.json({ ok: true });
});

// ---------- Xử lý lỗi ----------
app.use('/api', (req, res) => res.status(404).json({ error: 'API không tồn tại' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Lỗi máy chủ' });
});

app.listen(PORT, () => console.log(`Chạy tại http://localhost:${PORT}`));
