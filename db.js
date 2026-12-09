// Khởi tạo SQLite, tạo bảng và tài khoản admin mặc định
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');

const db = new Database(path.join(__dirname, 'database.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name     TEXT,
  role          TEXT NOT NULL DEFAULT 'nguoidung'
                CHECK (role IN ('admin','nhanvien','nguoidung')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- Mỗi lần lưu kết quả nhận diện = 1 dòng trong history
CREATE TABLE IF NOT EXISTS history (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source       TEXT NOT NULL CHECK (source IN ('upload','camera')),
  image_name   TEXT,
  threshold    REAL,
  inference_ms REAL,
  object_count INTEGER NOT NULL DEFAULT 0,
  summary      TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- Từng đối tượng được phát hiện trong một lần nhận diện
CREATE TABLE IF NOT EXISTS history_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  history_id INTEGER NOT NULL REFERENCES history(id) ON DELETE CASCADE,
  class_name TEXT NOT NULL,
  score      REAL NOT NULL,
  x REAL NOT NULL, y REAL NOT NULL, w REAL NOT NULL, h REAL NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_history_user ON history(user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_items_history ON history_items(history_id);
CREATE INDEX IF NOT EXISTS idx_items_class ON history_items(class_name);
`);

// Tài khoản mặc định (đổi mật khẩu sau khi chạy lần đầu)
const adminExists = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
if (!adminExists) {
  db.prepare('INSERT INTO users (username, password_hash, full_name, role) VALUES (?, ?, ?, ?)')
    .run('admin', bcrypt.hashSync('admin123', 10), 'Quản trị viên', 'admin');
  console.log('Đã tạo tài khoản mặc định: admin / admin123');
}

module.exports = db;
