// Hàm dùng chung: gọi API, thoát ký tự HTML, thanh điều hướng
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function api(url, opts = {}) {
  const o = { credentials: 'same-origin', ...opts };
  o.headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (o.body && typeof o.body !== 'string') o.body = JSON.stringify(o.body);
  const res = await fetch(url, o);
  let data = null;
  try { data = await res.json(); } catch (e) { /* không có JSON */ }
  if (!res.ok) throw new Error((data && data.error) || ('Lỗi ' + res.status));
  return data;
}

const ROLE_LABEL = { admin: 'Quản trị viên', nhanvien: 'Nhân viên', nguoidung: 'Người dùng' };
const COCO_LABELS_VI = {
  person: 'người', bicycle: 'xe đạp', car: 'ô tô', motorcycle: 'xe máy', airplane: 'máy bay',
  bus: 'xe buýt', train: 'tàu hỏa', truck: 'xe tải', boat: 'thuyền', 'traffic light': 'đèn giao thông',
  'fire hydrant': 'trụ cứu hỏa', 'stop sign': 'biển báo dừng', 'parking meter': 'máy tính phí đỗ xe',
  bench: 'ghế băng', bird: 'chim', cat: 'mèo', dog: 'chó', horse: 'ngựa', sheep: 'cừu', cow: 'bò',
  elephant: 'voi', bear: 'gấu', zebra: 'ngựa vằn', giraffe: 'hươu cao cổ', backpack: 'ba lô',
  umbrella: 'ô/dù', handbag: 'túi xách', tie: 'cà vạt', suitcase: 'va li', frisbee: 'đĩa ném',
  skis: 'ván trượt tuyết', snowboard: 'ván trượt tuyết', 'sports ball': 'bóng thể thao', kite: 'diều',
  'baseball bat': 'gậy bóng chày', 'baseball glove': 'găng bóng chày', skateboard: 'ván trượt',
  surfboard: 'ván lướt sóng', 'tennis racket': 'vợt tennis', bottle: 'chai', 'wine glass': 'ly uống rượu',
  cup: 'cốc', fork: 'nĩa', knife: 'dao', spoon: 'thìa', bowl: 'bát', banana: 'chuối', apple: 'táo',
  sandwich: 'bánh mì kẹp', orange: 'cam', broccoli: 'bông cải xanh', carrot: 'cà rốt',
  'hot dog': 'xúc xích', pizza: 'pizza', donut: 'bánh vòng', cake: 'bánh ngọt', chair: 'ghế',
  couch: 'ghế sofa', 'potted plant': 'cây trồng trong chậu', bed: 'giường', 'dining table': 'bàn ăn',
  toilet: 'bồn cầu', tv: 'ti vi', laptop: 'máy tính xách tay', mouse: 'chuột máy tính',
  remote: 'điều khiển từ xa', keyboard: 'bàn phím', 'cell phone': 'điện thoại', microwave: 'lò vi sóng',
  oven: 'lò nướng', toaster: 'máy nướng bánh', sink: 'bồn rửa', refrigerator: 'tủ lạnh', book: 'sách',
  clock: 'đồng hồ', vase: 'bình hoa', scissors: 'kéo', 'teddy bear': 'gấu bông',
  'hair drier': 'máy sấy tóc', toothbrush: 'bàn chải đánh răng'
};

const OPEN_LABELS_VI = {
  "openworld:an electric fan": "quạt điện",
  "openworld:a ceiling fan": "quạt trần",
  "openworld:a desk fan": "quạt để bàn",
  "openworld:a chair": "ghế",
  "openworld:an office chair": "ghế văn phòng",
  "openworld:a wooden chair": "ghế gỗ",
  "openworld:a table": "bàn",
  "openworld:a desk": "bàn làm việc",
  "openworld:a dining table": "bàn ăn",
  "openworld:a wooden table": "bàn gỗ",
  "openworld:a laptop": "máy tính xách tay",
  "openworld:a computer monitor": "màn hình máy tính",
  "openworld:a keyboard": "bàn phím",
  "openworld:a mouse": "chuột máy tính",
  "openworld:a television": "ti vi",
  "openworld:a broom": "chổi",
  "openworld:a wooden broom": "chổi gỗ",
  "openworld:a mop": "cây lau nhà",
  "openworld:a dustpan": "hót rác",
  "openworld:a bucket": "xô",
  "openworld:a clothes hanger": "móc treo quần áo",
  "openworld:a vacuum cleaner": "máy hút bụi",
  "openworld:a plant": "cây",
  "openworld:a potted plant": "cây trong chậu",
  "openworld:a flower": "hoa",
  "openworld:a flower pot": "chậu hoa",
  "openworld:a leaf": "lá cây",
  "openworld:a palm leaf": "lá cọ",
  "openworld:a wooden shelf": "kệ gỗ",
  "openworld:a cabinet": "tủ",
  "openworld:a drawer": "ngăn kéo",
  "openworld:a refrigerator": "tủ lạnh",
  "openworld:a microwave": "lò vi sóng",
  "openworld:an air conditioner": "máy điều hòa",
  "openworld:a lamp": "đèn",
  "openworld:a table lamp": "đèn bàn",
  "openworld:a ceiling lamp": "đèn trần",
  "openworld:a light fixture": "đèn",
  "openworld:a cat": "mèo",
  "openworld:a dog": "chó",
  "openworld:a bird": "chim",
  "openworld:a rabbit": "thỏ",
  "openworld:a squirrel": "sóc",
  "openworld:a person": "người",
  "openworld:a hand": "bàn tay",
  "openworld:a phone": "điện thoại",
  "openworld:a remote control": "điều khiển",
  "openworld:a cup": "cốc",
  "openworld:a bowl": "bát",
  "openworld:a plate": "đĩa",
  "openworld:a bottle": "chai",
  "openworld:a book": "quyển sách",
  "openworld:a paper": "tờ giấy",
  "openworld:a pillow": "gối",
  "openworld:a bed": "giường",
  "openworld:a sofa": "ghế sofa",
  "openworld:a window": "cửa sổ",
  "openworld:a door": "cửa",
  "openworld:a curtain": "rèm cửa",
  "openworld:a mirror": "gương",
  "openworld:a bicycle": "xe đạp",
  "openworld:a car": "ô tô",
  "openworld:a motorcycle": "xe máy"
};
Object.assign(OPEN_LABELS_VI, {
  'openworld:a fan': 'quạt',
  'openworld:a standing fan': 'quạt đứng',
  'openworld:a pedestal fan': 'quạt đứng',
  'openworld:a floor fan': 'quạt đứng',
  'openworld:a table fan': 'quạt để bàn'
});

function classNameVi(name) {
  return COCO_LABELS_VI[name] || OPEN_LABELS_VI[name] || (String(name).startsWith('openworld:') ? String(name).slice(10) : 'đối tượng khác');
}

function canDescribeColor(className) {
  return !/^(?:openworld:(?:an? )?)?(?:person|human|hand)$/i.test(String(className).trim());
}

const OBJECT_GROUP_NAMES = { person: 'Người', vehicle: 'Phương tiện giao thông', object: 'Đồ vật', fruit: 'Trái cây', animal: 'Động vật' };
const VEHICLE_CLASSES = new Set(['bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat']);
const ANIMAL_CLASSES = new Set(['bird', 'cat', 'dog', 'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra', 'giraffe', 'rabbit', 'squirrel', 'fish', 'goat', 'chicken', 'duck', 'pig', 'buffalo']);
const FRUIT_CLASSES = new Set(['apple', 'banana', 'orange', 'mango', 'pineapple', 'strawberry', 'grape', 'watermelon', 'pear', 'lemon', 'papaya', 'coconut', 'peach', 'durian']);

function isPersonClass(className) {
  return /^(?:openworld:(?:an? )?)?(?:person|human)$/i.test(String(className).trim());
}

function objectGroup(className) {
  const name = String(className).toLowerCase().replace(/^openworld:(?:an? )?/, '');
  if (isPersonClass(className) || name === 'hand') return 'person';
  if (VEHICLE_CLASSES.has(name)) return 'vehicle';
  if (FRUIT_CLASSES.has(name)) return 'fruit';
  if (ANIMAL_CLASSES.has(name)) return 'animal';
  return 'object';
}

function renderObjectColor(className, color) {
  if (!canDescribeColor(className)) return '<span class="object-color-empty" aria-label="Không áp dụng cho con người">—</span>';
  if (!color || typeof color.name !== 'string' || !color.name || !/^#[0-9a-f]{6}$/i.test(color.hex)) {
    return '<span class="object-color-empty">Chưa rõ</span>';
  }
  return `<span class="object-color"><span class="color-swatch" style="background-color:${color.hex}" aria-hidden="true"></span>${esc(color.name)}</span>`;
}

function renderSiteFooter() {
  const footer = document.getElementById('siteFooter');
  if (!footer) return;
  footer.innerHTML = `
    <footer class="site-footer">
      <div class="site-footer-top">
        <div class="site-footer-inner">
          <div class="footer-brand">
            <a class="footer-logo" href="/index.html"><span class="footer-logo-mark" aria-hidden="true">✦</span> AI Vision</a>
            <p>Nhận diện đối tượng và khám phá nội dung ảnh ngay trên trình duyệt.</p>
          </div>
          <nav class="footer-column" aria-label="Liên kết cuối trang">
            <h2>Khám phá</h2>
            <div class="footer-links">
              <a href="/index.html">Phân tích ảnh</a>
              <a href="/guide.html">Khám phá mô hình</a>
              <a href="/history.html">Lịch sử phân tích</a>
            </div>
          </nav>
          <section class="footer-column">
            <h2>Quyền riêng tư</h2>
            <p>Ảnh gốc được xử lý trên thiết bị. Kết quả chỉ được lưu khi bạn chọn Lưu kết quả.</p>
          </section>
        </div>
      </div>
      <div class="site-footer-bottom">
        <div class="site-footer-inner"><span>© ${new Date().getFullYear()} AI Vision · Đồ án chuyên ngành</span><a href="#nav">Về đầu trang ↑</a></div>
      </div>
    </footer>`;
}

renderSiteFooter();

// Vẽ thanh điều hướng, trả về user hiện tại (hoặc null)
async function initNav(active) {
  const { user } = await api('/api/me');
  const link = (href, text, key) =>
    `<li class="nav-item"><a class="nav-link ${active === key ? 'active' : ''}" href="${href}" ${active === key ? 'aria-current="page"' : ''}>${text}</a></li>`;

  let items = link('/index.html', 'Phân tích ảnh', 'home');
  items += link('/guide.html', 'Khám phá mô hình', 'guide');
  if (user) {
    items += link('/history.html', 'Lịch sử', 'history');
    if (user.role === 'admin') items += link('/admin.html', 'Quản trị', 'admin');
  }
  const right = user
    ? `<span class="nav-account"><span class="nav-avatar">${esc((user.full_name || user.username).slice(0, 1).toUpperCase())}</span>
         <span>${esc(user.full_name || user.username)}<small class="nav-role">${ROLE_LABEL[user.role] || 'Người dùng'}</small></span></span>
       <button id="btnLogout" class="btn btn-outline-secondary btn-sm">Đăng xuất</button>`
    : `<a class="btn btn-outline-secondary btn-sm" href="/login.html">Đăng nhập</a>
       <a class="btn btn-primary btn-sm" href="/register.html">Tạo tài khoản</a>`;

  document.getElementById('nav').innerHTML = `
  <nav class="navbar navbar-expand-lg app-navbar" aria-label="Điều hướng chính">
    <div class="container">
      <a class="navbar-brand" href="/index.html"><span class="brand-mark" aria-hidden="true">✦</span> AI Vision</a>
      <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navMenu" aria-controls="navMenu" aria-expanded="false" aria-label="Mở menu điều hướng">
        <span class="navbar-toggler-icon"></span></button>
      <div class="collapse navbar-collapse" id="navMenu">
        <ul class="navbar-nav me-auto">${items}</ul>
        <div class="nav-actions">${right}</div>
      </div>
    </div>
  </nav>`;

  const b = document.getElementById('btnLogout');
  if (b) b.onclick = async () => { await api('/api/logout', { method: 'POST' }); location.href = '/index.html'; };
  return user;
}
