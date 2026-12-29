# Công Cụ Tính Thừa / Thiếu Giao Nhận Xăng Dầu (Xe Xitec)

Bản mẫu công khai (xác rỗng) tối ưu cho cả **điện thoại** (thẻ gọn từng ngăn không cuộn ngang, thanh tóm tắt ghim đáy, hỗ trợ cài icon PWA) và **máy tính** (bố cục 2 cột với bảng kết quả ghim bên phải), tách riêng hoàn toàn kết quả **NHÓM XĂNG** và **NHÓM DẦU**.

## Tính năng chính
- **3 Tab độc lập:**
  - **Tab 1 – Hệ số K (LTT):** Nhập theo từng thẻ ngăn (Nhiệt độ, Hao hụt vận chuyển ĐMHH theo km, Chiều cao cổ téc × Barem dung tích cổ téc), có ngăn mở rộng sửa tay `K / HH`.
  - **Tab 2 – Tỷ trọng (L15):** Đo Xitec + Tỷ trọng kế theo chuẩn **ASTM D1250 / Bảng 53B, 54B**, tự quy đổi `Dt -> D15`, `VCF`, chốt thừa/thiếu theo `L15` (kèm quy đổi tương đương LTT) và cảnh báo lệch tỷ trọng `|ΔD15| > 0.0020 kg/L`.
  - **Tab 3 – Tính tay:** Hướng dẫn từng bước bấm máy tính bỏ túi cho cả 2 cách (kèm bảng hằng số, công thức, ví dụ mẫu khớp Tab 1 & Tab 2, dải tỷ trọng tham khảo và nút in A4).
- **3 mặt hàng chuẩn:** `E10 RON 95-III` (`K=0.0013`, `HH=0.0006`), `DO 0.05S-II` và `DO 0.001S-V` (`K=0.0009`, `HH=0.00035`) — cho phép sửa tay hệ số và thêm/xóa số ngăn tùy ý.
- **Tách riêng Xăng / Dầu & chia sẻ nhanh:** Kết luận riêng từng nhóm (`THỪA HÀNG` / `THIẾU HÀNG` / `ĐỦ HÀNG`), sao chép báo cáo Zalo, xuất CSV mở Excel (UTF-8 BOM), và in phiếu A4.
- **Sẵn sàng kết nối Google Sheets riêng:** Để mặc định `SHEET_WEBHOOK_URL = ""` (không lưu dữ liệu đi đâu khi chưa cấu hình).

## Hướng dẫn tự dùng & gắn Google Sheets cá nhân (3 bước)

1. **Mở dùng ngay hoặc đưa lên GitHub Pages của bạn:**
   - Mở trực tiếp file `index.html` trên máy tính, hoặc tải repo này về đẩy lên nhánh `main` và bật **Settings -> Pages** trên GitHub của riêng bạn.
2. **Tạo Google Sheets nhận lịch sử (tùy chọn):**
   - Tạo 1 file Google Sheets mới trên Google Drive của bạn -> **Tiện ích mở rộng (Extensions) -> Apps Script**.
   - Xóa code mặc định, dán toàn bộ nội dung file `google_apps_script.gs` vào và Lưu (`Ctrl+S`).
   - Bấm **Triển khai (Deploy) -> Tạo bản triển khai mới -> Ứng dụng web**: chọn *Thực thi với tư cách: Tôi*, *Ai có quyền truy cập: Bất kỳ ai* -> sao chép đường link Web App (`/exec`).
3. **Gắn link vào phần mềm:**
   - Mở `index.html`, tìm dòng `const SHEET_WEBHOOK_URL = "";` và dán link Web App của bạn vào giữa cặp dấu nháy kép, sau đó lưu lại.

## Kiểm thử công thức cục bộ

```bash
node test_calculator.mjs
```
