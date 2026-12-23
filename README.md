# AI Vision Web – Nhận diện và phân tích hình ảnh trong trình duyệt

Ứng dụng dùng HTML, Bootstrap, Canvas và TensorFlow.js/Transformers.js để xử lý ảnh trên thiết bị. Node.js, Express và SQLite phụ trách tài khoản, phân quyền và lưu kết quả dạng JSON.

## Cách chạy

Cài Node.js 22 hoặc 24, sau đó chạy trong thư mục dự án:

```sh
npm ci
npm start
```

Mở [http://localhost:3000](http://localhost:3000). Camera hoạt động trên localhost hoặc HTTPS. Lần đầu chạy từng mô hình cần Internet để tải thư viện và trọng số công khai.

Khi SQLite chưa có tài khoản quản trị, ứng dụng tạo tài khoản `admin` từ biến môi trường `ADMIN_PASSWORD` hoặc sinh mật khẩu ngẫu nhiên và in một lần trong terminal cục bộ. `ADMIN_PASSWORD` phải có ít nhất 12 ký tự và tối đa 72 byte UTF-8. Tài khoản có sẵn tiếp tục dùng mật khẩu đã đặt. Có thể đặt `SESSION_SECRET` qua môi trường, hoặc dùng khóa ngẫu nhiên theo tiến trình khi chạy cục bộ.

Tệp SQLite và các giá trị cấu hình cục bộ có thể chứa dữ liệu riêng. `.gitignore` bỏ qua các tệp mới thuộc các nhóm này. Tệp SQLite đã được Git theo dõi cần được xử lý riêng trước khi công bố kho mã.

## Sử dụng trang phân tích

1. Bấm **Duyệt ảnh** hoặc **Dùng camera** cạnh tiêu đề chọn ảnh, hoặc kéo thả ảnh JPG, PNG, WEBP tối đa 10 MB vào khung xem trước.
2. Kéo để khoanh một hoặc nhiều vùng trên ảnh. Các vùng được đánh số và có thể xóa riêng. **Toàn ảnh** chọn cả ảnh. **Xóa tất cả** cho phép khoanh lại.
3. Mở **Tùy chỉnh nhận diện** phía trên ảnh nếu muốn đổi mức quét hoặc mô hình. Bấm **Phân tích ảnh** ở bên trái thanh công cụ để chạy trên tất cả các vùng đã chọn.

| Mức quét | Cách xử lý của COCO-SSD |
|---|---|
| Cân bằng | Mức mặc định. Quét vùng đã chọn và tối đa 4 ô bổ sung nếu vùng đủ lớn. |
| Vật thể nhỏ | Quét vùng đã chọn và tối đa 9 ô phóng to để tìm thêm chi tiết. |

Ứng dụng tự lọc kết quả với ngưỡng tin cậy 35%. Sau khi đổi mức quét hoặc tùy chọn mô hình, bấm **Phân tích ảnh** để chạy lại. Công tắc **Hiện % trên ảnh** bật hoặc ẩn độ tin cậy trên khung ảnh ngay lập tức. Bảng kết quả luôn hiển thị phần trăm.

**Nhận diện mở rộng (OWL-ViT)** có thể bật ở cả hai mức quét. COCO-SSD chạy trước trên các vùng đã chọn, hợp nhất kết quả trùng nhau và che các khung đã nhận diện đạt 35% trước khi OWL-ViT tìm vật thể bổ sung. Các kết quả OWL-ViT trùng hoặc chồng lấn đáng kể với vật thể đã nhận diện được loại bỏ. Khi tắt tùy chọn này và COCO-SSD chưa có vật thể đạt ngưỡng trong một vùng, ứng dụng thử nhóm nhãn về quạt. **Gợi ý nội dung và bối cảnh vùng ảnh (MobileNet)** được bật mặc định và hiển thị trong tab **Phân tích**. Số đếm và sơ đồ tư duy dựa trên kết quả phát hiện từ các vùng.

Đăng nhập để lưu kết quả vào lịch sử. Nút **Tải ảnh** xuất PNG với các khung nhận diện đang hiển thị và tùy chọn phần trăm hiện tại. Tọa độ khung được quy đổi về ảnh gốc.

Cột **Màu sắc** hiển thị màu chủ đạo ước tính từ vùng chứa vật thể. Với phương tiện giao thông, thuật toán ưu tiên các vùng thân/vỏ xe có màu tương đồng trong không gian Oklab. Đối với xe máy, ưu tiên vùng bình xăng và dàn áo, giảm ảnh hưởng của động cơ, kính, bánh xe, chi tiết tương phản và nền ảnh. Kết quả phụ thuộc vào ánh sáng và phần thân xe nhìn thấy được. Nhận diện con người sử dụng dấu gạch trong cột này. Đối tượng được chia thành các nhóm Người, Phương tiện giao thông, Đồ vật, Trái cây và Động vật. Nhóm Phương tiện giao thông bao gồm xe máy, xe đạp, ô tô, xe tải, xe buýt, tàu hỏa, máy bay và thuyền. Bộ lọc nhóm chỉ liệt kê những nhóm có đối tượng trong kết quả. Bộ lọc hỗ trợ tìm theo tên, nhóm, màu sắc và giới tính đã xác nhận. Cột **Giới tính** chỉ xuất hiện khi có người trong kết quả và cho phép người dùng tự xác nhận Nam, Nữ hoặc Khác; mặc định Chưa xác nhận. Lịch sử lưu toàn bộ kết quả đạt ngưỡng, màu sắc và thông tin giới tính.

## Mô hình và hiệu năng

- **COCO-SSD MobileNet V2** dùng gói **2.2.3** qua TensorFlow.js **4.22.0**. Ứng dụng ưu tiên WebGL và sử dụng phương thức `model.detect` của COCO-SSD. Kết quả từ toàn vùng và các ô phóng to được đối chiếu để hợp nhất khung trùng, khung bị cắt, nhãn mâu thuẫn trên cùng vật thể và khung yếu ôm nhiều vật thể. Mỗi lần phân tích có thể xác minh thêm tối đa ba vật thể nhỏ chưa đủ chắc chắn bằng vùng ảnh gốc được phóng gần. Nhãn chỉ được sửa khi lượt xác minh cho kết quả đáng tin cậy hơn trên cùng khung vật thể.
- **OWL-ViT** dùng [Xenova/owlvit-base-patch32](https://huggingface.co/Xenova/owlvit-base-patch32) bản q8 qua Transformers.js **3.7.6**, với 68 nhãn ban đầu và 8 nhãn dự phòng về quạt. Lần đầu chạy cần tải trọng số của mô hình.
- **MobileNet V2** dùng gói **2.1.1**, chỉ tải nếu bật tùy chọn gợi ý khi phân tích. Điểm phân loại thuộc mô hình ImageNet.
- Mô hình được tái sử dụng trong cùng trang. Cạnh dài vùng suy luận tối đa 960 px ở Cân bằng và 1.280 px ở Vật thể nhỏ. Chỉ số **Thời gian xử lý** đo suy luận và các lượt quét bổ sung, tách khỏi thời gian tải mô hình.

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
    { "class": "person", "score": 0.93, "bbox": [10, 20, 120, 300], "gender": "Nam" }
  ]
}
```

## Cơ sở dữ liệu (SQLite, file database.sqlite tự tạo)
- `users(id, username, password_hash, full_name, role, created_at)`
- `history(id, user_id, source, image_name, threshold, inference_ms, object_count, summary, created_at)`
- `history_items(id, history_id, class_name, score, x, y, w, h, color_name, color_hex, gender)`

Ảnh được xử lý hoàn toàn trên trình duyệt; server chỉ nhận kết quả dạng JSON.

## Cấu trúc

```text
server.js                 API, xác thực và phân quyền
db.js                     Khởi tạo cơ sở dữ liệu SQLite
public/
  index.html              Phân tích ảnh, tải ảnh và camera
  guide.html              Khám phá mô hình
  login.html, register.html
  history.html, admin.html
  css/                    Giao diện xanh dương và trắng, bố cục responsive
  js/common.js            Hàm dùng chung và bản dịch nhãn gốc
  js/detect.js            Nhận diện, hợp nhất khung và điều khiển giao diện phân tích
```
