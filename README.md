# AI Vision Web – Nhận diện và phân tích hình ảnh trực tiếp trên trình duyệt

Công nghệ: HTML5, CSS3, JavaScript, Bootstrap 5, HTML Canvas, TensorFlow.js + COCO-SSD MobileNet V2 và bộ phân loại MobileNet/ImageNet (chạy ngay trong trình duyệt),
Node.js + Express + SQLite (đăng nhập, phân quyền, lưu lịch sử).

## Quy trình sử dụng và hiệu năng (bản giao diện be)
- Chọn ảnh JPG/PNG/WEBP (tối đa 10 MB) hoặc mở camera và chụp ảnh. Ảnh chỉ được xem trước, không tự nhận diện.
- Kéo trên ảnh để khoanh vùng cần phân tích. Nút **Toàn ảnh** chọn cả ảnh; **Xóa vùng** cho phép chọn lại.
- Bấm **Phân tích ảnh** để chạy nhận diện trên vùng chọn. Tọa độ kết quả được quy đổi về ảnh gốc. Tải ảnh PNG xuất ảnh gốc kèm khung kết quả; đường khoanh vùng chỉ là chỉ dẫn giao diện.
- Mặc định **Nhanh**, COCO-SSD MobileNet V2, ngưỡng 35%. Cạnh dài của vùng xử lý được giới hạn 960 px (Nhanh) hoặc 1280 px (Cân bằng/Tối đa); ảnh gốc không bị sửa đổi.
- Bật quét chi tiết và chọn **Cân bằng** (tối đa 4 vùng) hoặc **Tối đa** (tối đa 9 vùng chồng lấn) để tìm thêm vật nhỏ. Chế độ Nhanh không quét bổ sung. Thay đổi chế độ hoặc mô hình yêu cầu bấm phân tích lại; đổi ngưỡng chỉ lọc kết quả đã có.
- **COCO-SSD** chỉ nhận diện các lớp đã học, nên có thể bỏ sót đồ vật như quạt. Nếu không tìm thấy vật thể đủ ngưỡng, hệ thống tự tải OWL-ViT để thử nhận diện quạt; có thể bật **Nhận diện mở rộng (OWL-ViT)** để tìm thêm nhiều nhãn ngoài COCO. OWL-ViT cần Internet và lần đầu có thể tải lâu. **Gợi ý nội dung vùng ảnh (MobileNet)** vẫn mặc định tắt; gợi ý phân loại không phải số lượng vật thể.
- Mô hình AI chỉ tải khi người dùng yêu cầu phân tích; tái sử dụng trong cùng trang. Trình duyệt có thể dùng bộ nhớ đệm HTTP/mô hình qua các lần mở trang; không đảm bảo giữ mô hình trong RAM khi chuyển trang.
- Bootstrap 5.3.6 được lưu cục bộ trong public/vendor. Việc mở trang tài khoản không phải tải các thư viện AI.
- Thời gian xử lý trên giao diện đo bước suy luận sau khi tải mô hình; lần bấm đầu tiên có thể phải chờ tải mô hình trước khi bắt đầu đo. Tốc độ và độ chính xác thực tế phụ thuộc thiết bị, vùng ảnh và mạng; ảnh thu nhỏ/chế độ Nhanh có thể bỏ sót vật thể nhỏ.
- Hệ thống giữ tối đa 100 kết quả đã hợp nhất để phù hợp giới hạn API lưu lịch sử. Không gửi ảnh gốc đến máy chủ.

## Cách chạy
1. Cài Node.js 22 (phù hợp phiên bản better-sqlite3 trong package-lock.json): https://nodejs.org
2. Mở terminal trong thư mục dự án:
   ```
   npm ci
   npm start
   ```
3. Mở Chrome hoặc Edge tại http://localhost:3000. Camera cần localhost hoặc HTTPS; nhận diện cần Internet để tải mô hình khi chưa có bộ nhớ đệm.

Tài khoản mặc định để kiểm tra cục bộ: `admin` / `admin123` tại http://localhost:3000/login.html. Không dùng mật khẩu mặc định khi triển khai công khai. Đăng ký mới sẽ có vai trò "người dùng"; admin có thể tạo thêm tài khoản và gán vai trò trong trang Quản trị.tài khoản nhân viên `nhanvien01` / `123456`

## Phân quyền
| Vai trò | Quyền |
|---|---|
| Khách chưa đăng nhập | Nhận diện và tải ảnh kết quả, không lưu lịch sử |
| Người dùng | Nhận diện, lưu và xem/xóa lịch sử của mình |
| Nhân viên | Như người dùng + xem lịch sử và thống kê của tất cả |
| Admin | Như nhân viên + xóa bản ghi bất kỳ + quản lý tài khoản (tạo, đổi vai trò, xóa) |

## API
| Method | Đường dẫn | Mô tả | Quyền |
|---|---|---|---|
| POST | /api/register | Đăng ký | Công khai |
| POST | /api/login | Đăng nhập | Công khai |
| POST | /api/logout | Đăng xuất | Đã đăng nhập |
| GET | /api/me | Thông tin người dùng hiện tại | Công khai |
| POST | /api/history | Lưu 1 lần nhận diện (JSON) | Đã đăng nhập |
| GET | /api/history?page=&limit=&q=&scope=me\|all | Danh sách lịch sử | Đã đăng nhập (scope=all: nhân viên/admin) |
| GET | /api/history/:id | Chi tiết 1 lần nhận diện | Chủ sở hữu, nhân viên, admin |
| DELETE | /api/history/:id | Xóa bản ghi | Chủ sở hữu, admin |
| GET | /api/stats?scope=me\|all | Thống kê, top loại đối tượng | Đã đăng nhập |
| GET | /api/users | Danh sách tài khoản | Admin |
| POST | /api/users | Tạo tài khoản và gán vai trò | Admin |
| PUT | /api/users/:id/role | Đổi vai trò | Admin |
| DELETE | /api/users/:id | Xóa tài khoản | Admin |

Ví dụ body của `POST /api/history`:
```json
{
  "source": "upload",
  "image_name": "anh1.jpg",
  "threshold": 0.5,
  "inference_ms": 85,
  "results": [
    { "class": "person", "score": 0.93, "bbox": [10, 20, 120, 300] }
  ]
}
```

## Cơ sở dữ liệu (SQLite, file database.sqlite tự tạo)
- `users(id, username, password_hash, full_name, role, created_at)`
- `history(id, user_id, source, image_name, threshold, inference_ms, object_count, summary, created_at)`
- `history_items(id, history_id, class_name, score, x, y, w, h)`

Ảnh được xử lý hoàn toàn trên trình duyệt; server chỉ nhận kết quả dạng JSON.

## Cấu trúc
```
server.js        API + đăng nhập + phân quyền
db.js            tạo bảng SQLite, tài khoản admin mặc định
public/
  index.html     trang nhận diện (ảnh + camera)
  guide.html     hướng dẫn sử dụng các tính năng nhận diện
  login.html     đăng nhập
  register.html  tạo tài khoản người dùng
  history.html   lịch sử + thống kê
  admin.html     quản lý tài khoản
  css/style.css
  js/common.js, detect.js, history.js, admin.js
```
