# Họ Online

Web tiếng Việt để các thành viên cùng theo dõi một dây họ trên điện thoại và PC.

| Mẫu dây họ | Phần họ mỗi tháng | Trần bỏ lãi năm |
| --- | ---: | ---: |
| Họ Gia Đình Thân Thiết | 1.000.000 ₫ | 9% |
| Họ Đồng Nghiệp Văn Phòng | 2.000.000 ₫ | 18% |

Hai tỷ lệ trong bảng là mặc định của mẫu. Chủ họ có thể đặt mức riêng khi tạo sổ hoặc chọn **Cài đặt trần bỏ lãi của dây họ** để đổi cho các kỳ chưa mở. Mức của từng kỳ được giữ nguyên sau khi mở. Ứng dụng nhận từ 0 đến 20%/năm với tối đa hai chữ số thập phân.

Chủ họ tạo sổ, gửi đường mời, duyệt thành viên rồi khóa danh sách. Mỗi thành viên chưa lĩnh nộp một phiếu mỗi kỳ và có thể sửa trước khi chốt. Sau khi đủ phiếu, chủ họ chốt kết quả. Chủ họ xác nhận từng khoản góp và người lĩnh xác nhận đã nhận đủ để mở kỳ sau.

Trần VND mỗi phần được làm tròn xuống từ mệnh giá × tỷ lệ năm × số kỳ còn lại ÷ 12 cho dây hàng tháng. Có thể nhập 0, số nguyên như 90000 hoặc số có phân nhóm như 90.000. Kỳ cuối có trần 0 ₫.

## Chạy trên máy

Dùng Node.js 22.13 trở lên. Chạy `npm ci`, `npm test` và `npm run dev`. Máy chủ phát triển lưu sổ chung trong SQLite tại `.data/`. Mở cùng một địa chỉ máy chủ khi thử nhiều thiết bị. `npm run build` tạo giao diện trong `dist/`.

## Triển khai Vercel

Import kho GitHub bằng preset Vite, kết nối một **private Vercel Blob store** cho môi trường Production rồi deploy. API `/api/so` chạy phía máy chủ và dùng điều kiện ETag khi cập nhật để bảo toàn các lượt ghi đồng thời. Chỉ đồng bộ sổ chung qua API. Trang sổ mẫu lưu dữ liệu trong trình duyệt.

Mã cá nhân dùng để mở lại đúng vai trò trên thiết bị khác. Người dùng giữ riêng mã này và chỉ gửi **đường mời** cho người muốn tham gia.
