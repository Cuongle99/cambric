# Quy tắc phát triển theme cho Shopify Theme Store

Repo này bắt đầu từ [Shopify Skeleton Theme](https://github.com/Shopify/skeleton-theme), nhưng mục tiêu của bản fork là đáp ứng **toàn bộ** [THEME_STORE_RULES.md](THEME_STORE_RULES.md), được chuyển từ `../Checklist code Shopify Theme Store.md`. Đọc file quy tắc trước khi sửa code, schema, asset hoặc template. Mỗi dòng **BẮT BUỘC** là tiêu chí chấp nhận, không phải gợi ý. Không được tuyên bố theme đạt chuẩn Theme Store chỉ vì `shopify theme check` chạy thành công.

## Thứ tự ưu tiên

1. Yêu cầu trực tiếp của người dùng trong phiên làm việc.
2. `THEME_STORE_RULES.md` và yêu cầu chính thức hiện hành của Shopify Theme Store. Nếu hai nguồn có vẻ khác nhau, xác minh trên Shopify.dev, cập nhật tài liệu và nêu rõ thay đổi.
3. Quy ước triển khai trong file này.
4. README và code gốc của Skeleton chỉ là tài liệu tham khảo cho trạng thái ban đầu.

## Chuyển kiến trúc Skeleton sang kiến trúc Theme Store

- **Phải** có `sections/` và JSON templates cho mọi trang hỗ trợ section, gồm các template bắt buộc trong mục 3 của quy tắc. `gift_card.liquid` là ngoại lệ đã nêu. Tạo `page.contact.json`.
- **Phải** dùng section groups cho header và footer. Section sản phẩm chính và featured product phải hỗ trợ `@app` block và Custom Liquid block; có section Custom Liquid dùng được trên mọi template hỗ trợ section.
- **Không áp dụng** quy ước upstream “không sections”, “không JSON templates”, “không schema presets”, hay “chỉ gọi block trong layout/template” khi chúng cản trở các yêu cầu trên. Khi di chuyển một trang, bỏ đường render Liquid cũ tương ứng để tránh hai nguồn giao diện trái nhau.
- Giữ những quy ước upstream còn phù hợp: dùng `routes.*` cho URL storefront, dịch mọi chuỗi giao diện, đặt CSS/JavaScript trong `assets/`, và chạy `.theme-check.yml` không miễn trừ lỗi bằng cách tắt rule.
- **Hạn chế override CSS**: Không viết rule CSS ghi đè lên style gốc của `critical.css`, `base.css` (nút `.button`, typography `h1`–`h6`, focus ring) hoặc CSS của section/component khác; tránh dùng `!important` (ngoài `@media (prefers-reduced-motion: reduce)`) và selector tăng specificity để sửa đè. Khi cần biến thể cục bộ, ưu tiên CSS custom properties (tokens) hoặc BEM modifier class riêng; nếu là thay đổi chung toàn theme, sửa trực tiếp ở file CSS nguồn.
- Tránh tính năng phụ thuộc vào cờ thử nghiệm hoặc app để storefront hoạt động. Kiểm tra thực tế trên store trước khi dựa vào tag/API mới.

## Quy trình cho mỗi thay đổi

1. Xác định các dòng liên quan trong `THEME_STORE_RULES.md`; triển khai tất cả yêu cầu bị ảnh hưởng trên cả desktop, mobile và theme editor.
2. Kiểm tra template, section, block, schema, bản dịch, trạng thái trống/lỗi và khả năng truy cập. Không đưa dữ liệu của demo store vào JSON hay mặc định schema.
3. Chạy `shopify theme check` và sửa toàn bộ lỗi. Chạy kiểm tra chức năng trên dev store với dữ liệu thật cho trang bị thay đổi; kiểm tra thêm các trường hợp ở mục 17 trước khi nộp.
4. Trước khi nộp Theme Store, hoàn tất **mọi** dòng bắt buộc, kiểm tra trình duyệt/webview, Lighthouse, editor, đóng gói bằng `shopify theme package` và xác nhận ZIP validator. Ghi phiên bản và release notes.
5. Nếu một yêu cầu chưa thể kiểm chứng hoặc chưa đạt, ghi rõ là **chưa đạt/chưa kiểm chứng** trong báo cáo; không đánh dấu hoàn thành bằng suy đoán.

## Trạng thái ban đầu cần xử lý

Skeleton hiện chưa có `sections/`, JSON templates, `page.contact.json` và section groups. Trang chủ vẫn là ví dụ “Hello World”; block `liquid-tips` dùng tag `partial` cần điều kiện storefront đặc biệt. Vì vậy repo hiện **chưa đạt** các mục 2–5 và chưa thể coi là theme sẵn sàng nộp Theme Store. Các mục khác chưa được kiểm toán đầy đủ. Tài liệu quy tắc này định hướng các lần sửa tiếp theo; nó không tự biến mã hiện tại thành mã đạt chuẩn.
