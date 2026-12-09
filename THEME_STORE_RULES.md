# Quy tắc code Shopify Theme Store

Nguồn: `../Checklist code Shopify Theme Store.md` (tra cứu ngày 11/11/2026). Mỗi dòng **BẮT BUỘC** là điều kiện phải đáp ứng trước khi nộp Theme Store. Tài liệu này là quy tắc triển khai cho bản fork; việc có tài liệu này không có nghĩa mã hiện tại đã đạt chuẩn. Các điều kiện về tài khoản, demo, listing và hỗ trợ phải được kiểm tra riêng.

## 1. Nền tảng code

- **BẮT BUỘC:** Xuất phát từ Skeleton Theme của Shopify hoặc code viết hoàn toàn mới. Không được dựa trên hoặc phái sinh từ Dawn hay Horizon.
- **BẮT BUỘC:** Kiến trúc tầng sâu (section, block, hệ thống layout) khác biệt, không chỉ khác về CSS.
- **BẮT BUỘC:** Không có credit nhà phát triển hay affiliate link trong file theme.
- **BẮT BUỘC:** Đã xin giấy phép cho mọi plugin, thư viện, ảnh bên thứ ba.
- **BẮT BUỘC:** Theme không phụ thuộc vào app nào để hoạt động.
- **BẮT BUỘC:** Không có tính năng giống app cần quyền API mới đầy đủ (ví dụ wishlist, đặt lịch hẹn, mã giảm giá cấp giỏ hàng, feed Instagram). Tính năng dở dang giống app sẽ không được chấp nhận.
- **BẮT BUỘC:** Không có JavaScript hoặc code can thiệp hay mở rộng tính năng gốc của Shopify trong theme editor hoặc Shopify admin.
- **BẮT BUỘC:** Không có dữ liệu hay tính năng gây hiểu nhầm (countdown giả, tồn kho giả, số người đang xem giả).

## 2. Cấu trúc file ZIP

- **BẮT BUỘC:** Có đủ thư mục: assets, blocks, config, layout, locales, sections, snippets, templates.
- **BẮT BUỘC:** Nhiều preset: thêm thư mục listings/\<tên-preset>/templates/*.json cho mỗi preset, và tuỳ chọn listings/\<tên-preset>/sections/*.json. Mỗi preset có bộ template riêng, giống demo store tương ứng.
- **BẮT BUỘC:** Một preset duy nhất: không cần thư mục listings.
- **BẮT BUỘC:** Không đính kèm config/markets.json.
- **BẮT BUỘC:** Không có template robots.txt.liquid.
- **BẮT BUỘC:** JSON của theme không chứa tài nguyên riêng của demo store (metafield tùy biến, URL bắt đầu bằng shopify://).
- **BẮT BUỘC:** Ghi đúng theme\_name trong settings\_schema.json (có mục theme\_info). Đúng tên theme và preset ngay từ đầu vì không đổi được sau khi tải lên.
- **BẮT BUỘC:** Đóng gói bằng shopify theme package và qua bước kiểm tra của ZIP validator.
- **BẮT BUỘC:** Có số phiên bản theme và release notes mỗi lần nộp.

## 3. Templates và cấu hình bắt buộc

- **BẮT BUỘC:** Layout: theme.liquid.
- **BẮT BUỘC:** Template: 404.json, article.json, blog.json, cart.json, collection.json, index.json, list-collections.json, page.json, page.contact.json, password.json, product.json, search.json, gift\_card.liquid.
- **BẮT BUỘC:** Config: settings\_data.json, settings\_schema.json.
- **BẮT BUỘC:** Mọi template hỗ trợ section (JSON template), trừ trang tài khoản khách, gift card, checkout.
- **BẮT BUỘC:** Có template thay thế cho form liên hệ (page.contact).

## 4. Section, block và app block

- **BẮT BUỘC:** Có section Custom Liquid với setting kiểu liquid, dùng được trên mọi template hỗ trợ section.
- **BẮT BUỘC:** Header và footer render bằng section groups.
- **BẮT BUỘC:** Section chính của trang sản phẩm hỗ trợ block cho hầu hết thành phần (giá, nhà cung cấp, mô tả là các block riêng).
- **BẮT BUỘC:** Hỗ trợ app block (block kiểu @app) trong section sản phẩm chính và section sản phẩm nổi bật.
- **BẮT BUỘC:** Có block Custom Liquid ở những nơi có thể đặt app block, với setting kiểu liquid.
- **BẮT BUỘC:** Thay đổi trong theme editor phản ánh đúng vào phần xem trước (dùng request.design\_mode để gỡ lỗi).

## 5. Tính năng bắt buộc

- **BẮT BUỘC:** Sections Everywhere (tương thích Online Store 2.0).
- **BẮT BUỘC:** Hiển thị giảm giá cho từng món và cả đơn trong giỏ hàng, thanh toán, đơn hàng. Giỏ hàng hỗ trợ mã giảm giá tự động.
- **BẮT BUỘC:** Nút thanh toán nhanh (accelerated checkout) trên trang sản phẩm và giỏ hàng, bật mặc định, không đổi màu nút thương hiệu.
- **BẮT BUỘC:** Lọc theo facet trên trang collection và trang tìm kiếm (tình trạng còn hàng, giá, loại, nhà cung cấp, tùy chọn biến thể).
- **BẮT BUỘC:** Template gift card.
- **BẮT BUỘC:** Hỗ trợ focal point của ảnh.
- **BẮT BUỘC:** Dùng đối tượng page\_image cho ảnh chia sẻ mạng xã hội.
- **BẮT BUỘC:** Bộ chọn quốc gia/tiền tệ và bộ chọn ngôn ngữ khi merchant bán đa thị trường, theo UX guidelines của Shopify.
- **BẮT BUỘC:** Menu nhiều cấp (nested menu).
- **BẮT BUỘC:** Form đăng ký nhận bản tin.
- **BẮT BUỘC:** Hiển thị pickup availability trên trang sản phẩm.
- **BẮT BUỘC:** Sản phẩm liên quan (related) và sản phẩm bổ trợ (complementary) trên trang sản phẩm.
- **BẮT BUỘC:** Media sản phẩm phong phú (3D, video nhúng, YouTube, Vimeo) trong template sản phẩm, section sản phẩm nổi bật và quick view.
- **BẮT BUỘC:** Ô tìm kiếm hoặc link đến tìm kiếm, có template search và predictive search.
- **BẮT BUỘC:** Selling plans (subscription) hiển thị đúng trong giỏ hàng.
- **BẮT BUỘC:** Banner Shop Pay Installments trên trang sản phẩm.
- **BẮT BUỘC:** Unit pricing trên trang collection, sản phẩm, giỏ hàng.
- **BẮT BUỘC:** Ảnh theo biến thể (variant images).
- **BẮT BUỘC:** Nút Follow on Shop (dùng filter login\_button), không đổi màu nút thương hiệu.
- **BẮT BUỘC:** Component \<shopify-account> trong header, hiển thị cả desktop và mobile (kèm menu mặc định `customer-account-main-menu` theo tài liệu Shopify.dev).

## 6. Hiệu năng và khả năng truy cập (Lighthouse)

- **BẮT BUỘC:** Điểm Lighthouse performance trung bình tối thiểu 60 trên trang chủ, collection và sản phẩm, cả desktop và mobile.
- **BẮT BUỘC:** Điểm Lighthouse accessibility trung bình tối thiểu 90 trên các trang và thiết bị trên.
- **BẮT BUỘC:** Test trên bộ dữ liệu benchmark của Shopify, section phải có ảnh và nội dung thật, không để trống.
- **BẮT BUỘC:** Ảnh responsive và chỉ tải khi cần (lazy loading). Icon nhỏ được miễn.

## 7. Yêu cầu theo từng trang

### Layout (theme.liquid)

- **BẮT BUỘC:** Logo thanh toán dùng enabled\_payment\_types và payment\_type\_img\_url hoặc payment\_type\_svg\_tag, đủ màu.
- **BẮT BUỘC:** Thẻ html có lang, ví dụ request.locale.iso\_code.
- **BẮT BUỘC:** Dùng đối tượng routes để tạo URL (ví dụ routes.root\_url), không hard-code href="/".
- **BẮT BUỘC:** Không sửa hoặc phân tích content\_for\_header.

### Trang sản phẩm

- **BẮT BUỘC:** Hiển thị: product.title (không cắt), variant.price, variant.unit\_price, compare-at price, product.description, tên và giá trị option.
- **BẮT BUỘC:** Mọi ảnh sản phẩm xem được, tỉ lệ ảnh khác nhau không vỡ layout. Ảnh biến thể hiện khi chọn biến thể.
- **BẮT BUỘC:** Dùng cart.taxes\_included để báo giá đã gồm thuế khi cửa hàng dùng giá gồm thuế.
- **BẮT BUỘC:** Biến thể tách thành từng option để chọn, có chọn số lượng, nút Add to cart (vô hiệu hoặc đổi khi biến thể hết hàng).
- **BẮT BUỘC:** Có hàm callback cập nhật giá, compare-at price, thông báo hết hàng theo biến thể đang chọn. Tải sẵn biến thể khả dụng đầu tiên.
- **BẮT BUỘC:** Hỗ trợ: gợi ý sản phẩm, media phong phú, nút thanh toán nhanh (bật mặc định), pickup availability, Shop Pay Installments.
- **BẮT BUỘC:** Sản phẩm gift card có tùy chọn gửi cho người nhận, dùng form.email, form.name, form.message và gift\_card.send\_on.
- **BẮT BUỘC:** Swatch cho option: dùng swatch.color và swatch.image.

### Trang collection

- **BẮT BUỘC:** Xuất collection.title (không cắt), collection.description, collection.image.
- **BẮT BUỘC:** Danh sách dạng lưới hay list, mỗi sản phẩm có title (không cắt, link tới product.url), price, images, unit\_price, ít nhất một media. Lưới không vỡ khi tỉ lệ ảnh khác nhau.
- **BẮT BUỘC:** Hiện nhãn Sale hoặc compare\_at\_price\_max khi phù hợp.
- **BẮT BUỘC:** Có sắp xếp sản phẩm, thông báo khi collection trống.
- **BẮT BUỘC:** Nếu biến thể khác giá: dùng product.price\_varies và hiển thị khoảng price\_min đến price\_max.
- **BẮT BUỘC:** Dùng phân trang hoặc lazy loading.

### Trang danh sách collection

- **BẮT BUỘC:** Xuất collection.title (không cắt), dùng collection.featured\_image, có phân trang hoặc lazy loading.

### Giỏ hàng

- **BẮT BUỘC:** Hiển thị mỗi line item: title, unit\_price, image, final\_price, quantity, options\_with\_values.
- **BẮT BUỘC:** Hiển thị cart.total\_price, có cart.taxes\_included.
- **BẮT BUỘC:** Có nút checkout submit form giỏ hàng, đổi số lượng từng dòng và làm mới toàn bộ dòng để tổng đúng.
- **BẮT BUỘC:** Thông báo khi giỏ trống.
- **BẮT BUỘC:** Hỗ trợ ghi chú giỏ hàng, selling plans, mã giảm giá tự động, nút thanh toán nhanh (bật mặc định).

### Trang thường (page)

- **BẮT BUỘC:** Xuất page.title và page.content, có template phụ cho form liên hệ.

### Blog và bài viết

- **BẮT BUỘC:** Blog: xuất blog.title; mỗi bài có article.title (không cắt, link article.url), article.image, article.excerpt\_or\_content (không dùng article.content); có phân trang hoặc lazy loading.
- **BẮT BUỘC:** Bài viết: article.title (không cắt), article.comments, article.published\_at (không dùng created\_at). Bình luận có phân trang, quy trình bình luận chạy không cần kiểm duyệt, thông báo thành công và lỗi hiển thị đúng.

### Tìm kiếm

- **BẮT BUỘC:** Thông báo khi không có kết quả.
- **BẮT BUỘC:** Trả nhiều loại đối tượng (sản phẩm, blog, trang), dùng object\_type.
- **BẮT BUỘC:** Phân trang hoặc lazy loading.

### Trang 404

- **BẮT BUỘC:** Thông báo rõ không tìm thấy trang, có ô tìm kiếm hoặc link về trang chủ.

### Gift card

- **BẮT BUỘC:** Hỗ trợ Apple Wallet, hiển thị mã thẻ và QR code tối thiểu 120 x 120px, có logo hoặc shop.name.

### Trang mật khẩu

- **BẮT BUỘC:** Có logo hoặc shop.name, shop.password\_message, và ô nhập mật khẩu cửa hàng.

## 8. Tính nhất quán và chức năng

- **BẮT BUỘC:** Nội dung từ trình soạn thảo (RTE: h1 đến h6, blockquote, ul, ol) hiển thị nhất quán trên mọi template, khớp style bài viết, mô tả sản phẩm, mô tả collection.
- **BẮT BUỘC:** Script trong theme được host trên server Shopify, trừ thư viện bên thứ ba được phê duyệt.
- **BẮT BUỘC:** Mọi link trỏ tới tên miền của Shopify có rel="nofollow".
- **BẮT BUỘC:** Liên kết assets bằng URL protocol-relative, không hard-code http hay https.

## 9. Trình duyệt và webview

- **BẮT BUỘC:** Desktop: Safari 2 bản mới nhất (Mac), Chrome 3 bản mới nhất (Mac, PC), Firefox 3 bản mới nhất (Mac, PC), Edge 2 bản mới nhất (PC).
- **BẮT BUỘC:** Mobile: Mobile Safari 2 bản mới nhất (iOS), Chrome Mobile 3 bản mới nhất (Android, iOS), Samsung Internet 2 bản mới nhất (Android).
- **BẮT BUỘC:** Layout responsive, duyệt và mua hàng được trong webview Instagram, Facebook, Pinterest (bản mới nhất trên Android và iOS).

## 10. Assets

- **BẮT BUỘC:** Không dùng Sass, không có file .scss hay .scss.liquid. Chỉ CSS thuần (.css hoặc .css.liquid).
- **BẮT BUỘC:** Không đính kèm file .css hay .js đã minify (trừ ES6 và thư viện bên thứ ba). Shopify tự minify CSS và JS ES5 trở xuống.

## 11. SEO

- **BẮT BUỘC:** Có đoạn mã theme SEO metadata (title, meta description, canonical URL).
- **BẮT BUỘC:** Có structured data cho rich product snippets của Google, đã test.
- **BẮT BUỘC:** Không có template robots.txt.liquid.

## 12. Khả năng truy cập (accessibility)

- **BẮT BUỘC:** Toàn bộ trang dùng được bằng bàn phím, kể cả menu thả xuống.
- **BẮT BUỘC:** Phần tử focus được có trạng thái focus nhìn thấy; thứ tự focus khớp DOM (trên xuống dưới, trái sang phải).
- **BẮT BUỘC:** Mọi ảnh có thuộc tính alt; ảnh sản phẩm dùng image.alt hoặc image\_url | image\_tag: alt.
- **BẮT BUỘC:** Input có ID duy nhất, label có for trùng với ID.
- **BẮT BUỘC:** HTML hợp lệ.
- **BẮT BUỘC:** Độ tương phản màu chữ 4,5:1 cho nội dung chính; 3:1 cho chữ lớn hơn 18pt và thành phần không phải chữ (viền, icon).
- **BẮT BUỘC:** Vùng chạm tối thiểu 24 x 24 CSS px (trừ chữ inline và các ngoại lệ theo WCAG 2.2).
- **BẮT BUỘC:** Các heading h1 đến h6 khác nhau rõ về mặt hình ảnh.

## 13. Mạng xã hội

- **BẮT BUỘC:** Có bộ icon mạng xã hội để chọn.
- **BẮT BUỘC:** Có thẻ Open Graph và Twitter card.
- **BẮT BUỘC:** Ô social media để trống (không điền sẵn).

## 14. Settings (settings\_schema, schema của section, block)

### Cơ bản

- **BẮT BUỘC:** Mọi setting có label. Nhãn và thông tin hướng dẫn đúng ngữ pháp, chính tả.
- **BẮT BUỘC:** Giá trị mặc định hướng dẫn cách dùng, không dùng Lorem Ipsum hay nội dung demo.
- **BẮT BUỘC:** Có setting favicon; logo tải lên hoạt động với nhiều tỉ lệ ảnh.
- **BẮT BUỘC:** Setting link\_list trong header hoặc footer có mặc định là `main-menu` (header) hoặc `footer` (footer) tùy vị trí; component `<shopify-account>` gắn trực tiếp `menu="customer-account-main-menu"` trong Liquid thay vì dùng setting `link_list` riêng.
- **BẮT BUỘC:** Giá trị mặc định của setting tài nguyên (ví dụ product) phải trỏ đến tài nguyên tồn tại trên mọi cửa hàng.
- **BẮT BUỘC:** Setting metaobject và metaobject\_list chỉ dùng standard definition, không dùng custom hoặc do app sở hữu.
- **BẮT BUỘC:** Không lồng block quá sâu, không cấu hình rời rạc khó tìm.

### Văn phong

- **BẮT BUỘC:** Tên section, preset, danh mục viết theo sentence case (chỉ viết hoa từ đầu và danh từ riêng).
- **BẮT BUỘC:** Đặt tên mô tả, không đánh số (trừ màu và bảng màu). Ví dụ dùng "Top left" thay vì "Position 1".
- **BẮT BUỘC:** Dùng tiếng Anh Mỹ (color, center, customize, gray, organize, catalog, canceled, dialog).
- **BẮT BUỘC:** Không dùng dấu &, dùng câu khẳng định thay câu hỏi, dùng thể chủ động, mọi nút và hành động bắt đầu bằng động từ.
- **BẮT BUỘC:** Chủ đề của section chỉ nêu một lần ở tiêu đề, tránh lặp ("slideshow", "slideshow color", "slideshow image").
- **BẮT BUỘC:** Quy cách kích thước: "64 x 64px required", "3:2 aspect ratio recommended", "1200 x 300px .jpg recommended", "32 words max".
- **BẮT BUỘC:** Dùng thuật ngữ chuẩn: home page, top bar, bottom bar, slideshow, heading, subheading, body text, signup, favicon, sidebar, button label, social media icons, main menu, secondary menu, footer menu, cart type (drawer, page, modal), .png. Dùng "use" cho tùy chọn có bước tiếp, "show" cho ẩn hiện, "enable" cho app, plugin hoặc thay đổi lớn.
- **BẮT BUỘC:** Tên section theo chức năng (Header, Featured products, Slideshow, Image gallery, Newsletter, Footer...). Placeholder preset dùng icon ảnh, icon logo, ảnh lifestyle, video YouTube mặc định theo bảng của Shopify.

## 15. Font picker

- **BẮT BUỘC:** Mọi font dùng setting kiểu font\_picker, có font mặc định (ví dụ work\_sans\_n6).
- **BẮT BUỘC:** Font trong mặc định và preset phải nằm trong danh sách font có sẵn.
- **BẮT BUỘC:** CSS tải biến thể bold, italic, bold-italic cho từng font bằng filter font\_modify.
- **BẮT BUỘC:** Không chấp nhận font tự tạo.

## 16. Hệ thống màu

- **BẮT BUỘC:** Tối thiểu 4 màu.
- **BẮT BUỘC:** Mỗi setting màu nền có setting màu chữ tương ứng.
- **BẮT BUỘC:** Setting màu dùng type color.

## 17. Kiểm tra cuối trước khi nộp

- **BẮT BUỘC:** Chạy shopify theme check và sửa toàn bộ lỗi. (Yêu cầu không nằm trong trang requirements tôi đã đọc, nhưng đây là thói quen nên có.)
- **BẮT BUỘC:** Test trên dev store với dữ liệu thật, đủ trường hợp: hết hàng, nhiều biến thể, giảm giá, gift card, thuế gồm trong giá, đa tiền tệ, đa ngôn ngữ, giỏ trống, collection trống, không có kết quả tìm kiếm.
- **BẮT BUỘC:** Chạy Lighthouse trên bộ benchmark của Shopify để xác nhận đạt điểm tối thiểu.
- **BẮT BUỘC:** Test trên mọi trình duyệt, thiết bị và webview ghi ở mục 9.
- **BẮT BUỘC:** Test trong theme editor: mọi thay đổi phản ánh đúng, thêm, xóa, sắp xếp lại section và block không lỗi.

## Nguồn

- shopify.dev/docs/storefronts/themes/store/requirements
- shopify.dev/docs/storefronts/themes/store/review-process/submit-theme
- shopify.dev/docs/storefronts/themes/store/review-process/listings

