# Kế hoạch xây dựng trang Store Locator

> **Theme mục tiêu:** `Cambric` (`skeleton-theme` — hệ thống thiết kế Nexora Editorial Minimalism)  
> **Phạm vi tài liệu:** Thiết kế kiến trúc, giao diện, hành vi tương tác, bản địa hóa, tuân thủ [THEME_STORE_RULES.md](../THEME_STORE_RULES.md) và kế hoạch kiểm thử cho trang **Store Locator**.

---

## 1. Mục tiêu & Yêu cầu đã thống nhất

Xây dựng trang **Store Locator** cho phép khách hàng xem danh sách cửa hàng theo dạng **Card Grid** hoặc **List**, xem đầy đủ thông tin chi tiết trên từng thẻ cửa hàng, mở vị trí cửa hàng trực tiếp trên **Google Maps ở tab mới**, và sử dụng cơ chế **giới hạn số lượng hiển thị ban đầu + nút Xem thêm (`Load more`)**.

### Yêu cầu chức năng chính
1. **Kiến trúc Online Store 2.0 tách biệt:**
   - Tạo section mới `sections/store-locator.liquid` (hỗ trợ tối đa 50 block `store_location`).
   - Tạo template mới `templates/page.store-locator.json` kết hợp `page-banner`, `main-page`, và `store-locator`.
2. **Hiển thị danh sách cửa hàng (Card Grid / List):**
   - Hỗ trợ chuyển đổi giữa `Card grid` (2–4 cột trên desktop, 2 cột trên tablet, 1 cột trên mobile) và `List` (card ngang trên desktop, xếp dọc trên mobile) trong Theme Editor.
   - Mỗi **Store Card** hiển thị đầy đủ thông tin (tự động ẩn từng trường nếu để trống):
     - **Ảnh cửa hàng** (hỗ trợ focal point `image.presentation.focal_point`, tỷ lệ ảnh cấu hình được `3:2` / `4:5` / `1:1`, fallback `apparel-placeholder`).
     - **Badge / Loại cửa hàng** (ví dụ: `Flagship`, `Showroom`, `Outlet`).
     - **Khu vực / Thành phố** (`region`, hiển thị dạng eyebrow).
     - **Tên cửa hàng** (`name`, heading `<h3>`).
     - **Địa chỉ đầy đủ** (`address`, thẻ `<address>`).
     - **Giờ mở cửa** (`hours`, hỗ trợ nhiều dòng).
     - **Số điện thoại** (`phone`, liên kết `tel:`) & **Email** (`email`, liên kết `mailto:`).
     - **Dịch vụ / Tiện ích** (`services`, phân tách dấu phẩy -> render dạng tag chips).
     - **Nút mở Google Maps ở tab mới** (`target="_blank" rel="noopener noreferrer"`): dùng `directions_url` nếu merchant nhập, hoặc tự động tạo link tìm kiếm Google Maps an toàn từ `address` (`https://www.google.com/maps/search/?api=1&query=...`) nếu `directions_url` để trống.
3. **Giới hạn hiển thị & Nút Xem thêm (`Load more`):**
   - Cấu hình số lượng cửa hàng hiển thị ban đầu (`initial_limit`, mặc định `6`) và số lượng tải thêm mỗi lần bấm (`load_more_step`, mặc định `6`).
   - Hiển thị bộ đếm trực quan (`Showing X of Y stores`) + thanh tiến trình mảnh + nút `Load more stores`.
   - Khi đã hiển thị hết danh sách, nút `Load more` tự động ẩn.
   - Hỗ trợ tùy chọn bật/tắt **ô tìm kiếm nhanh** (`show_search`) và **bộ lọc khu vực** (`show_region_filter`) trong Theme Editor để đồng bộ mượt mà với `Load more`.
4. **Tuân thủ Shopify Theme Store (`THEME_STORE_RULES.md`):**
   - Không phụ thuộc app bên thứ ba, không cần Google Maps API key, không dùng thư viện JS ngoài.
   - Không chứa URL `shopify://`, dữ liệu demo store hay Lorem Ipsum trong JSON template và mặc định schema.
   - Đầy đủ bản dịch trong tất cả `locales/*.json` và `locales/en.default.schema.json` (sentence case, US English, không dùng `&`).
   - Tuân thủ accessibility WCAG (focus-visible, bàn phím, `aria-live`, vùng chạm `>= 44px`, cảnh báo mở tab mới cho screen reader, tôn trọng `prefers-reduced-motion`).
   - Không dùng `!important` (ngoài `prefers-reduced-motion`), không ghi đè style gốc trong `base.css` / `critical.css`.

---

## 2. Kiến trúc tổng thể & Luồng dữ liệu

```mermaid
flowchart TD
    T["templates/page.store-locator.json"] --> PB["sections/page-banner.liquid"]
    T --> MP["sections/main-page.liquid"]
    T --> SL["sections/store-locator.liquid"]

    SL --> CSS["assets/section-store-locator.css"]
    SL --> JS["assets/section-store-locator.js (<store-locator-section>)"]
    SL --> AP["snippets/apparel-placeholder.liquid"]

    SL --> B["Blocks: store_location (tối đa 50)"]
    B --> B1["Ảnh + Focal point + Badge"]
    B --> B2["Region + Tên + Địa chỉ + Giờ mở cửa"]
    B --> B3["Phone (tel:) + Email (mailto:) + Services"]
    B --> B4["CTA: View on Google Maps (target=_blank)"]

    JS --> LM["Load More State (initial_limit / load_more_step)"]
    JS --> FLT["Optional Search & Region Filter"]
    JS --> TE["Theme Editor Events (shopify:block:select)"]
```

---

## 3. Chi tiết các file cần tạo và chỉnh sửa

### 3.1. Cấu hình đóng gói Theme Store

#### [MODIFY] `.shopifyignore`
- Thêm dòng `docs/` để tài liệu kế hoạch trong `docs/` không bị đóng gói vào file ZIP khi chạy `shopify theme package`.

---

### 3.2. Template trang Store Locator

#### [NEW] `templates/page.store-locator.json`
- Khai báo 3 section theo đúng thứ tự:
  1. `banner` (`type: "page-banner"`): `show_breadcrumbs: true`, `show_description: true`, `text_alignment: "left"`, `content_position: "bottom"`, `height_desktop: 360`, `height_mobile: 240`. Không hardcode `custom_image` dạng `shopify://`.
  2. `main` (`type: "main-page"`): `show_breadcrumbs: false`, `show_title: false`, `content_width: "wide"`, cho phép merchant nhập nội dung giới thiệu trong Shopify Admin Page Editor (tự ẩn nếu nội dung trang trống).
  3. `store_locator` (`type: "store-locator"`): cấu hình mặc định sạch (`layout_style: "grid"`, `columns_desktop: 3`, `initial_limit: 6`, `load_more_step: 6`, `show_count_summary: true`, `color_scheme: "default"`), đi kèm các block `store_location` trung tính (`name: "Store location"`, không chứa `shopify://`, địa chỉ/SĐT/email giả hay nội dung demo store).

---

### 3.3. Section & Block Schema (`sections/store-locator.liquid`)

#### [NEW] `sections/store-locator.liquid`
- Tag gốc: `<store-locator-section>` với các `data-*` attributes phục vụ JS và bản địa hóa:
  - `data-section-id="{{ section.id }}"`
  - `data-initial-limit="{{ section.settings.initial_limit }}"`
  - `data-load-step="{{ section.settings.load_more_step }}"`
  - `data-count-template="{{ 'store_locator.showing_count' | t: shown: '__SHOWN__', total: '__TOTAL__' | escape }}"`
  - `data-filter-all="all"`
- **Section Settings:**
  - **Header:** `eyebrow` (`text`), `heading` (`text`, mặc định trung tính `"Our stores"`), `description` (`textarea`, mặc định hướng dẫn cách dùng hoặc trống).
  - **Layout:**
    - `layout_style` (`select`: `grid` | `list`, mặc định `grid`).
    - `columns_desktop` (`range`: `2`–`4`, step `1`, mặc định `3`).
    - `image_ratio` (`select`: `landscape` [3:2] | `portrait` [4:5] | `square` [1:1], mặc định `landscape`).
    - `show_image` (`checkbox`, mặc định `true`).
  - **Pagination (`Load more`):**
    - `initial_limit` (`range`: `2`–`24`, step `1`, mặc định `6`).
    - `load_more_step` (`range`: `2`–`24`, step `1`, mặc định `6`).
    - `load_more_label` (`text`, bỏ trống sẽ fallback về locale `store_locator.load_more`).
    - `show_count_summary` (`checkbox`, mặc định `true`).
  - **Filtering (tùy chọn):**
    - `show_search` (`checkbox`, mặc định `false`).
    - `show_region_filter` (`checkbox`, mặc định `false`).
  - **Actions & Appearance:**
    - `directions_button_label` (`text`, bỏ trống sẽ fallback về locale `store_locator.view_on_map`).
    - `show_top_divider` (`checkbox`, mặc định `false`).
    - `color_scheme` (`select`: `default` | `surface`, mặc định `default`).
    - `padding_top` (`range`: `0`–`120`, step `4`, unit `px`, mặc định `48`).
    - `padding_bottom` (`range`: `0`–`120`, step `4`, unit `px`, mặc định `80`).
- **Block `store_location` (`limit: 50`):**
  - `image` (`image_picker`, info: `"3:2 aspect ratio recommended"`).
  - `badge` (`text`, mặc định trống `""`).
  - `region` (`text`, mặc định trống `""`).
  - `name` (`text`, mặc định trống `""` trong schema block; preset dùng `"Store location"`).
  - `address` (`textarea`, mặc định trống `""`).
  - `hours` (`textarea`, mặc định trống `""`).
  - `phone` (`text`, mặc định trống `""`).
  - `email` (`text`, mặc định trống `""`).
  - `services` (`text`, mặc định trống `""`).
  - `directions_url` (`url`, mặc định trống `""`; nếu trống nhưng merchant có nhập `address` thật thì tự tạo link tìm kiếm Google Maps từ `address`).
  - `button_label` (`text`, mặc định trống `""`).
- **Quy tắc dữ liệu mặc định trung tính (Shopify Theme Store Compliance):**
  - **Tuyệt đối không dùng** tên thương hiệu riêng, địa chỉ thật/giả (`123 Main St`, `546 Broadway`, v.v.), số điện thoại giả (`555-...`), email giả, dịch vụ giả định, link mạng xã hội điền sẵn, Lorem Ipsum, hay URL `shopify://` trong `presets`, schema `default`, và `templates/page.store-locator.json`.
  - **Preset mặc định (`presets` & `templates/page.store-locator.json`):**
    - `heading`: `"Our stores"`
    - `description`: `"Add store locations, opening hours, and map links to help customers visit your stores."` (hoặc để trống và hiển thị hướng dẫn trong `request.design_mode` khi chưa có địa chỉ).
    - 3 block `store_location` trung tính chỉ có `name: "Store location"`; mọi trường dữ liệu cá nhân/cửa hàng (`address`, `hours`, `phone`, `email`, `badge`, `region`, `services`, `directions_url`, `image`) đều để trống `""`.
    - Khi `image` trống và `show_image` bật: render placeholder SVG chuẩn của Shopify thông qua `snippets/apparel-placeholder.liquid` (không gắn ảnh demo store).
    - Khi `address` và `directions_url` trống: không render nút Google Maps trỏ sai hướng; trong `request.design_mode` hiển thị dòng gợi ý nhỏ ngay trên card (`store_locator.editor_card_hint`: `"Add an address, opening hours, and map link in block settings."`).
    - Khi `address` được merchant điền (và `directions_url` để trống): tự động tạo URL an toàn `https://www.google.com/maps/search/?api=1&query={{ address_single_line | url_encode }}` để nút `"View on Google Maps"` hoạt động ngay lập tức.
  - **Ngôn ngữ & văn phong Schema:** Sentence case, tiếng Anh Mỹ (`color`, `center`, `customize`, `gray`, `catalog`), không dùng `&`, mọi nút bắt đầu bằng động từ (`View on Google Maps`, `Load more stores`, `Reset filters`), không lặp tên section trong nhãn setting.
- **Xử lý an toàn & Trạng thái trống:**
  - Validate block hợp lệ: chỉ render block có ít nhất `name`, `address`, `hours`, `phone`, `email`, hoặc `directions_url` (trên storefront thực, block rỗng hoàn toàn hoặc section chưa có block nào sẽ tự ẩn; trong `request.design_mode`, hiển thị notice hướng dẫn khi chưa có store nào).
  - Validate URL (`directions_url`): chặn `javascript:`, `data:`, `<`, `>`, `"`, `'` tương tự `sections/map.liquid`.
  - Bảo vệ XSS: mọi text từ merchant đều đi qua `| escape` (và `newline_to_br` sau khi `escape` cho `address` và `hours`).
  - Với ảnh dùng `loading: 'lazy'`, `widths: '375, 550, 750, 1100'`, `sizes` responsive theo số cột / layout, và `object-position: {{ focal_point }}`.

---

### 3.4. Giao diện & CSS (`assets/section-store-locator.css`)

#### [NEW] `assets/section-store-locator.css`
- Tuân theo hệ thống **Nexora Editorial Minimalism**:
  - Biến cục bộ `--sl-*` kế thừa tokens từ `snippets/css-variables.liquid`:
    - `--sl-bg: var(--color-background, #ffffff)`
    - `--sl-fg: var(--color-foreground, #1b1b1b)`
    - `--sl-ink: var(--button-primary-bg, #151413)`
    - `--sl-surface: var(--color-surface, #f4f4f4)`
    - `--sl-line: #e2e2e2`
    - `--sl-muted: #555555`
    - `--sl-meta: #6a6a70`
    - `--sl-accent: var(--color-accent, #e60012)`
    - `--sl-radius: var(--style-border-radius-inputs, 4px)`
  - Container: `width: min(100% - 48px, 1440px); margin-inline: auto;` (`min(100% - 32px, 1440px)` dưới `749px`).
  - **Layout Grid (`.store-locator--layout-grid`):**
    - Desktop `>= 1100px`: `grid-template-columns: repeat(var(--sl-columns, 3), minmax(0, 1fr))`
    - Tablet `750px–1099px`: 2 cột
    - Mobile `<= 749px`: 1 cột
    - Card sử dụng `display: flex; flex-direction: column; height: 100%; border: 1px solid var(--sl-line);` để các nút CTA luôn thẳng hàng ở đáy card.
  - **Layout List (`.store-locator--layout-list`):**
    - Desktop `>= 900px`: card dạng 2 cột ngang (`minmax(260px, 340px) minmax(0, 1fr)`), ảnh bên trái cao đầy đủ hoặc giữ tỷ lệ gọn, nội dung thông tin chi tiết + cột/khối CTA bên phải.
    - Dưới `899px`: xếp dọc thành 1 cột như card tiêu chuẩn.
  - **Chi tiết Store Card:**
    - Badge trên ảnh: nền `#1c1c1c`, chữ `#ffffff`, font `11px` uppercase tracking `0.08em`.
    - Danh sách metadata (`dl.store-locator__details`): icon Lucide 16px (`map-pin`, `clock`, `phone`, `mail`), căn top để không lệch khi địa chỉ/giờ nhiều dòng.
    - Danh sách giờ mở cửa (`ul.store-locator__hours`): phân tách dòng rõ ràng, dễ quét.
    - Chips dịch vụ (`ul.store-locator__services`): nền `--sl-surface`, viền hairline `--sl-line`, padding `4px 10px`, chữ `12px`.
    - Nút Google Maps: sử dụng class chuẩn `.button.button--secondary.store-locator__map-btn` của `base.css` (không ghi đè style gốc `.button`, chỉ căn chỉnh `width: 100%` hoặc `margin-top: auto` qua class `.store-locator__actions`).
  - **Khu vực Load More (`.store-locator__footer`):**
    - Hiển thị text đếm (`Showing 6 of 12 stores`), thanh progress mỏng (`2px`, nền `--sl-line`, phần đạt `--sl-ink`), và nút `Load more stores` dùng `.button.button--primary`.
    - Card bị ẩn dùng `[hidden] { display: none; }` (bắt buộc tôn trọng `[hidden]`).
    - Animation nhẹ khi mở batch mới (`@keyframes slCardReveal`), tắt hoàn toàn trong `@media (prefers-reduced-motion: reduce)`.

---

### 3.5. Tương tác JavaScript (`assets/section-store-locator.js`)

#### [NEW] `assets/section-store-locator.js`
- Định nghĩa Custom Element `StoreLocatorSection` (`customElements.define('store-locator-section', StoreLocatorSection)`):
  - **Quản lý trạng thái & `Load more`:**
    - Đọc danh sách `.store-locator__card[data-store-card]` trong DOM.
    - Khởi tạo `visibleLimit = initialLimit`.
    - Hàm `applyVisibility()`:
      1. Lọc danh sách card theo `searchQuery` (chuẩn hóa bỏ dấu bằng `normalize('NFD')` giống `section-faq.js`) và `activeRegion`.
      2. Duyệt từng card: chỉ hiện các card khớp điều kiện và có thứ tự `< visibleLimit`, đặt `card.hidden = false`; các card còn lại đặt `card.hidden = true`.
      3. Cập nhật bộ đếm (`Showing X of Y stores`), chiều rộng thanh progress, và ẩn/hiện nút `Load more` (`remaining > 0`).
      4. Ẩn/hiện `emptyState` khi không có kết quả khớp bộ lọc.
    - Khi người dùng click `Load more`:
      1. Lưu index của card đầu tiên trong batch mới (`prevShownCount`).
      2. Tăng `visibleLimit += loadStep`, gọi `applyVisibility()`.
      3. Cập nhật vùng `aria-live="polite"` thông báo số lượng mới đang hiển thị.
      4. Di chuyển focus nhẹ nhàng tới tiêu đề của card đầu tiên trong batch mới (đặt `tabindex="-1"` tạm thời nếu cần và `focus({ preventScroll: true })`) để hỗ trợ người dùng bàn phím & trình đọc màn hình.
  - **Tích hợp Theme Editor:**
    - Lắng nghe `shopify:block:select`: nếu merchant click vào một block `store_location` đang bị ẩn sau giới hạn `initialLimit`, tự động tăng `visibleLimit` đến hết vị trí block đó, render lại và `scrollIntoView({ block: 'nearest' })` để preview phản ánh ngay lập tức.
    - Dọn dẹp `AbortController` trong `disconnectedCallback()`.

---

### 3.6. Bản địa hóa (`locales/*.json` & `locales/en.default.schema.json`)

#### [MODIFY] `locales/en.default.json`, `locales/de.json`, `locales/es.json`, `locales/fr.json`, `locales/it.json`, `locales/ja.json`
- Thêm namespace `"store_locator"` với các chuỗi UI:
  - `section_label`: `"Store locator"`
  - `search_label`: `"Search stores"`
  - `search_placeholder`: `"Search by store name, city, or address"`
  - `clear_search`: `"Clear search"`
  - `region_filter_label`: `"Filter by region"`
  - `all_regions`: `"All locations"`
  - `address`: `"Address"`
  - `hours`: `"Opening hours"`
  - `phone`: `"Phone"`
  - `email`: `"Email"`
  - `services`: `"Services"`
  - `view_on_map`: `"View on Google Maps"`
  - `opens_in_new_tab`: `"opens in a new tab"`
  - `load_more`: `"Load more stores"`
  - `showing_count`: `"Showing {{ shown }} of {{ total }} stores"`
  - `empty_title`: `"No matching stores found"`
  - `empty_description`: `"Try another search term or reset your location filter."`
  - `reset_filters`: `"Reset filters"`
  - `editor_empty_notice`: `"Add Store location blocks with a store name or address to display your store directory."`
  - `editor_card_hint`: `"Add an address, opening hours, and map link in block settings."`

#### [MODIFY] `locales/en.default.schema.json`
- Thêm đầy đủ schema keys theo đúng quy tắc văn phong Theme Store (sentence case, US English, không dùng `&`):
  - `general.store_locator`: `"Store locator"`
  - `general.store_location`: `"Store location"`
  - `labels`: `layout_style`, `initial_stores`, `stores_per_load`, `load_more_label`, `show_count_summary`, `show_store_search`, `show_region_filter`, `show_store_image`, `directions_button_label`, `store_badge`, `store_region`, `store_name`, `store_services`, `store_phone`, `store_email`, `google_maps_url`, `override_button_label`
  - `options.store_locator_layout`: `{ "grid": "Card grid", "list": "List" }`
  - `options.store_locator_ratio`: `{ "landscape": "Landscape (3:2)", "portrait": "Portrait (4:5)", "square": "Square (1:1)" }`
  - `info`: các ghi chú kích thước & hướng dẫn cách nhập (`"3:2 aspect ratio recommended"`, `"Separate multiple services with commas"`, `"Optional custom link. Leave blank to open the store address on Google Maps automatically."`)

---

## 4. Kế hoạch kiểm tra & xác minh (Verification Plan)

### 4.1. Kiểm tra tự động
1. Chạy `shopify theme check` (qua `cmd /c shopify theme check` nếu PowerShell chặn execution policy) để đảm bảo **0 error / 0 warning** về schema, JSON, missing translation keys, asset tags, và Liquid syntax.
2. Kiểm tra cấu trúc JSON hợp lệ cho `templates/page.store-locator.json` và toàn bộ 7 file `locales/*.json`, đồng thời rà soát bảo đảm **không có** `shopify://`, brand name, Lorem Ipsum, SĐT/email giả hay dữ liệu demo store trong JSON/preset/schema.
3. Chạy thử `shopify theme package` để xác nhận `docs/store-locator-plan.md` đã bị loại trừ nhờ `.shopifyignore` và gói ZIP hợp lệ.

### 4.2. Kiểm tra thủ công (Desktop, Mobile & Theme Editor)
1. **Storefront & Responsive:**
   - Mở trang Store Locator trên Desktop (`1440px`), Tablet (`900px`), Mobile (`390px`) ở cả 2 chế độ **Card grid** và **List**.
   - Kiểm tra card có dữ liệu đầy đủ vs card thiếu vài trường (không ảnh, không phone, không email, không services) -> layout không vỡ, không dư khoảng trống.
   - Kiểm tra ảnh tỷ lệ khác nhau + focal point hoạt động đúng (`object-fit: cover`).
2. **Tương tác Load More & Links:**
   - Tạo 10+ block `store_location`, đặt `initial_limit = 6`, `load_more_step = 4`.
   - Xác nhận ban đầu chỉ render/hiển thị 6 card, counter ghi `"Showing 6 of 10 stores"`.
   - Bấm `"Load more stores"` -> hiện thêm 4 card (tổng 10), counter cập nhật `"Showing 10 of 10 stores"`, nút Load more biến mất.
   - Bấm nút `"View on Google Maps"` -> mở đúng địa chỉ / URL Google Maps trong tab mới (`rel="noopener noreferrer"`).
   - Bấm link `tel:` và `mailto:` hoạt động đúng.
3. **Accessibility & Theme Editor:**
   - Điều hướng toàn bộ trang chỉ bằng phím `Tab` / `Enter` / `Space`: kiểm tra focus ring rõ ràng, các card đang `hidden` không nhận focus.
   - Kiểm tra độ tương phản màu chữ/badge/nút (`>= 4.5:1`), kích thước chạm nút/link (`>= 24x24px`).
   - Trong Shopify Theme Editor: thêm/xóa/sắp xếp lại block `store_location`, chuyển đổi `grid`/`list`, thay đổi `initial_limit`, chọn block thứ 8 (đang ẩn sau Load More) -> preview tự động cuộn và hiển thị block đó không lỗi.
4. **Lighthouse & Trình duyệt:**
   - Kiểm tra Performance (`>= 60`, mục tiêu `>= 90` do không nhúng iframe nặng) và Accessibility (`>= 90`).
