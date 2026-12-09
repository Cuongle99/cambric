# Design System – Homepage Nexora

> Tài liệu Design System cho storefront **Nexora** (`https://nexora-f4fpmviu.myshopify.com/`), tổng hợp từ mã nguồn theme (`templates/index.json`, `sections/*`, `snippets/*`, `blocks/*`, `assets/*`, `config/*`) và kiểm chứng thực tế trên desktop (`1440×900px`) & mobile (`390×844px`).

---

## 1. Tổng quan phong cách

- **Tone thương hiệu:** Thời trang ứng dụng tối giản theo tinh thần **LifeWear / Editorial Minimalism**, đề cao tính thực dụng, chất liệu (Cashmere, Merino Wool, HEATTECH, Fleece) và đường cắt hiện đại.
- **Cảm giác chung:** Nền trắng sạch (`#FFFFFF`) kết hợp sắc mực đen ấm/than chì (`#1B1B1B` / `#151413`), bề mặt xám trung tính (`#F4F4F4`) và điểm nhấn đỏ (`#E60012`) tạo tương phản cao. Bố cục luân phiên giữa banner tràn viền, carousel sản phẩm, lookbook 3D và tạp chí biên tập.
- **Typography & Hình khối:** `Space Grotesk` (tiêu đề, nav, CTA) + `Work Sans` (nội dung); bo góc tiết chế (`4px` cho nút/input/card chính, `0px` cho ảnh sản phẩm).
- **Đối tượng:** Người tiêu dùng đô thị (Nữ, Nam, Trẻ em, Em bé) tìm kiếm trang phục cơ bản chất lượng cao, dễ phối lớp hằng ngày.

---

## 2. Cấu trúc homepage

Homepage gồm **21 section** theo thứ tự từ trên xuống (`2` ở `sections/header-group.json`, `18` ở `templates/index.json`, `1` ở `sections/footer-group.json`):

| STT | Section | File | Mục đích |
|---:|---|---|---|
| 1 | Announcement Bar (`announcement-bar`) | `sections/announcement-bar.liquid` | Thanh thông báo cố định trên cùng (`"Everyday essentials. Effortless style."`), ẩn khi cuộn. |
| 2 | Header (`header`) | `sections/header.liquid` | Header sticky trong suốt trên Hero, chuyển nền trắng khi cuộn/hover; logo, mega-menu, search, account, bag. |
| 3 | Hero Banner (`hero`) | `sections/hero-banner.liquid` | Banner `100svh` dạng accordion 4 cột (`Women`, `Men`, `Kids`, `Baby`) mở rộng hiển thị mô tả, pills & CTA. |
| 4 | Text Marquee (`text_marquee`) | `sections/text-marquee.liquid` | Dải ticker chạy ngang 4 thông điệp (vận chuyển, bền vững, BST mới `New`, đổi trả 30 ngày). |
| 5 | Category Grid (`categories`) | `sections/category-grid.liquid` | Lưới 18 danh mục (`Search by category`) + nút `SEE ALL CATEGORIES` mở drawer menu. |
| 6 | Campaign – Outerwear (`campaign_outerwear`) | `sections/campaign-banner.liquid` | Banner BST Outerwear & SP nổi bật (`Seamless Down Parka`, `$149.90`). |
| 7 | Carousel – Outerwear (`outerwear_products`) | `sections/product-carousel.liquid` | Carousel collection `outerwear` (tối đa 8, thực tế 7 SP), swatch màu, quick add, progress bar. |
| 8 | Campaign – Winter (`campaign_winter`) | `sections/campaign-banner.liquid` | Banner phong cách mùa đông (`LifeWear Collection` / `Warm Winter Styles`). |
| 9 | Spatial Lookbook (`spatial_lookbook`) | `sections/spatial-lookbook.liquid` | Khối phối đồ 3D (`Try the Look.`) 6 look (`ring` desktop / `classic` mobile), pin tương tác & panel mua theo món/bộ. |
| 10 | Campaign – Holiday (`campaign_holiday`) | `sections/campaign-banner.liquid` | Banner video nền tự chạy (`holiday-desktop.mp4`) cho `Holiday Gift Guide is Here`. |
| 11 | Featured Product (`featured_product_qpAtih`) | `sections/featured-product.liquid` | Giới thiệu `Ultra Warm Down Long Coat` (gallery ngang, giảm `-28%`, màu/size, `Add to bag`, `Buy it now`). |
| 12 | Campaign – Knitwear (`campaign_knitwear`) | `sections/campaign-banner.liquid` | Banner BST đồ len (`Knitwear Collection`). |
| 13 | Carousel – Knitwear (`knitwear_products`) | `sections/product-carousel.liquid` | Carousel 6 SP đồ len chọn tay (`Knitwear Essentials`). |
| 14 | Campaign – HEATTECH (`campaign_heattech`) | `sections/campaign-banner.liquid` | Banner dòng giữ nhiệt (`HEATTECH Extra Warm Cashmere Blend`). |
| 15 | Carousel – Fleece (`fleece_products`) | `sections/product-carousel.liquid` | Carousel 6 SP nỉ & phối lớp chọn tay (`Fleece & Layering Essentials`). |
| 16 | Campaign – Sale (`campaign_sale`) | `sections/campaign-banner.liquid` | Banner ưu đãi (`Fluffy Cashmere Relaxed V-Neck Sweater`), `bottom_spacing: "none"`. |
| 17 | Store Benefits (`store_benefits`) | `sections/store-benefits.liquid` | Dải 4 thẻ lợi ích (ship `$99+`, thành viên, Klarna, hỗ trợ). |
| 18 | Testimonials (`testimonials_iXWAwi`) | `sections/testimonials.liquid` | Carousel 8 đánh giá (`What our clients say`): 6 quote gắn SP + 2 video review. |
| 19 | Campaign – Miami (`campaign_miami`) | `sections/campaign-banner.liquid` | Banner cửa hàng mới (`Coming Soon to Miami`), `bottom_spacing: "none"`. |
| 20 | Featured Blog (`featured_blog`) | `sections/featured-blog.liquid` | Danh sách 6 bài `LifeWear Magazine` dạng `list_reveal` có ảnh preview theo con trỏ trên desktop. |
| 21 | Footer (`footer`) | `sections/footer.liquid` | Newsletter, giới thiệu + 5 social, 3 cột link (`HELP`, `ABOUT`, `GROUP COMPANY`), chính sách & bản quyền. |

---

## 3. Màu sắc

Định nghĩa trong `config/settings_schema.json`, `config/settings_data.json` và `snippets/css-variables.liquid`:

| Tên | HEX | Dùng cho | CSS variable |
|---|---|---|---|
| Pure White | `#FFFFFF` | Nền trang, chữ trên nền tối/ảnh, card Benefits, chữ primary button | `--color-background`, `--color-primary-button-text`, `--button-primary-text`, `--rw-c-stage`, `--rw-c-panel`, `--announcement-foreground`, `--header-bg` |
| Ink Charcoal | `#1B1B1B` | Chữ body mặc định, chữ nút tertiary, nền fallback campaign | `--color-foreground`, `--button-tertiary-text` |
| Editorial Black | `#151413` | Nền primary button, viền/chữ secondary, mực chính Lookbook/PDP/Benefits/Testimonials | `--color-primary-button-background`, `--button-primary-bg`, `--button-secondary-border`, `--button-secondary-text`, `--rw-c-text`, `--pdp-ink`, `--store-benefits-title-color` |
| Soft Surface Gray | `#F4F4F4` | Nền Store Benefits, thẻ Testimonials (`surface`), ô icon Benefits, Footer, search khi cuộn | `--color-surface`, `--button-tertiary-hover-bg`, `--store-benefits-bg`, `--store-benefits-icon-bg`, `--footer-bg` |
| Surface Ink | `#202020` | Chữ trên surface, text Product Carousel, viền swatch active | `--color-surface-foreground` |
| Brand Crimson Red | `#E60012` | Màu nhấn, hover nút primary/secondary, badge Sale (`-XX%`), giá ưu đãi/offer, hover menu, số blog hover, badge cart, highlight Lookbook | `--color-accent`, `--button-primary-hover-bg`, `--button-secondary-hover-bg`, `--button-accent-bg`, `--rw-c-accent` |
| Header Black | `#111111` | Chữ header đặc, tiêu đề Product Carousel (`#111113`), progress fill, tiêu đề Footer | `--header-text` |
| Announcement Charcoal | `#171717` | Nền cấu hình Announcement Bar (homepage transparent override thành `rgba(18,18,20,0.88)`) | `--announcement-background` |
| Hero Void Black | `#09090B` | Nền container Hero Banner | — |
| Muted Zinc | `#555555` | Chữ phụ Lookbook, mô tả Benefits, mô tả/link Footer, icon search | `--rw-c-muted`, `--store-benefits-text-color` |
| Product Muted / Excerpt | `#5C5C5C` / `#5C5F62` / `#555558` | Mô tả PDP (`#5C5C5C`), excerpt blog (`#5C5F62`), mô tả carousel/testimonial (`#555558`) | `--pdp-muted` |
| Meta Gray | `#767676` / `#666666` / `#6A6A70` / `#707072` / `#707074` | Placeholder/ngày/copyright (`#767676`), subtext/chính sách (`#666666`), eyebrow carousel (`#6A6A70`), giá gạch (`#707072`), eyebrow testimonial (`#707074`) | — |
| Hairline Border | `#E5E5E5` / `#E2E2E2` | Viền header, newsletter, footer (`#E5E5E5`); Lookbook, PDP, Benefits card (`#E2E2E2`) | `--header-border`, `--rw-c-line`, `--pdp-line`, `--store-benefits-card-border` |
| Swatch & Media Neutral | `#858585` / `#8A8A8A` / `#E8E9EB` / `#B9B9B9` | Viền swatch (`#858585`, `#8A8A8A`), nền khung ảnh Product Card (`#E8E9EB`), viền social Footer (`#B9B9B9`) | — |
| Dark Badge Ink | `#1C1C1C` | Nền nhãn `LIMITED OFFER`, `NEW`, `SOLD OUT` | — |
| Hero Soft Light | `#E4E4E7` | Mô tả mở rộng & chữ season pill Hero Banner | — |
| Verified / In-Stock Green | `#1B7340` / `#EDF7F0` / `#059669` / `#10B981` | `Verified Purchase` (`#1B7340` trên `#EDF7F0`), `In stock` (`#059669`, chấm `#10B981`), success quick-add (`#1A7F37`), success newsletter (`#007A3D`) | — |
| Rating Star Amber | `#D99726` / `#E2E2E4` | Sao 5/5 (`#D99726`), sao rỗng (`#E2E2E4`) | — |
| Out of Stock / Error Red | `#B91C1C` / `#EF4444` / `#B90010` | Hết hàng (`#B91C1C`, chấm `#EF4444`), lỗi cart/account/newsletter (`#B90010`) | — |
| Khai báo chưa kích hoạt | `#000000` / `#C3F53B` | `--marquee-custom-bg: #000000` (dùng `default` `#FFFFFF`); `--tm-bento-accent: #C3F53B` (dùng `carousel` + `surface`) | `--marquee-custom-bg`, `--tm-bento-accent` |

---

## 4. Typography

- **Body (`--font-primary--family`, `--font-body--family`):** `Work Sans` (`work_sans_n4`, fallback `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`).
- **Heading (`--font-heading--family`):** `Space Grotesk` (`space_grotesk_n4`, weight `300–700`).
- **Label (`--font-label--family`):** `Work Sans` (`work_sans_n5`, weight `500`).
- **Scale Heading responsive:** `clamp(mobile, calc(mobile + diff * (100vw - 375px) / 825), desktop)` từ `375px` đến `1200px`.

| Thành phần | Font | Size (Desktop `>=1200` / Mobile `375–390`) | Weight | Line-height | Letter-spacing | Transform |
|---|---|---|---|---|---|---|
| **H1** (`.panel-heading`, `.h1`) | `Space Grotesk` | `56px` / `34px` (`34.4px` @390) | `400` | `1.1` | `-0.025em` | `none` |
| **H2** (Section headings, `.h2`) | `Space Grotesk` | `44px` / `28px` (`28.29px` @390) | `400` | `1.15` | `-0.02em` | `none` |
| **H3** (`.h3`, Lookbook `"In this look"`) | `Space Grotesk` | `34px` / `24px` (`24.18px` @390) | `400` | `1.2` | `-0.015em` | `none` |
| **H3** (`.product-carousel-card__title`) | `Work Sans` | `16px` / `16px` | `500` | `1.35` | `normal` | `none` |
| **H3** (`.store-benefits__title`) | `Space Grotesk` | `15px` / `15px` | `600` | `1.35` | `-0.01em` | `none` |
| **H3** (`.footer-column__heading`) | `Space Grotesk` | `18px` / `15px` (`15.05px` @390) | `700` | `1.3` | `0.06em` | `uppercase` |
| **H4** (`.featured-blog__reveal-title`) | `Space Grotesk` | `28px` / `20px` (`20.15px` @390) | `500` | `1.25` | `-0.01em` | `none` |
| **H5** (`.testimonial-card__title`) | `Space Grotesk` | `22px` / `17px` (`17.09px` @390) | `600` | `1.3` | `-0.01em` | `none` |
| **Body** (`body`, mô tả) | `Work Sans` | `16px` / `16px` | `400` | `1.5` | `normal` | `none` |
| **Caption / Eyebrow** | `Work Sans` | `12px` (`0.75rem`) | `600` | `normal` | `0.12em–0.14em` | `uppercase` |
| **Caption (Announcement / Footer)** | `Work Sans` | `12px` (`11px` `<=680px`) / `13px` | `500` / `400` | `1.5–1.65` | `0.025em` / `normal` | `none` |
| **Button** (`.button`, `.outline-button`, `.cta-explore`) | `Space Grotesk` | `13px` (md) / `12px` (sm) / `14px` (lg) | `500` | `1.25` | `0.02em` | `none` (`.product-carousel-card__add-btn`, `.pdp__add-button`, `.rw__cta`, `.rw__confirm`: `uppercase`) |
| **Link (Nav Desktop)** | `Space Grotesk` | `14px` | `700` | `1` | `0.05em` | `uppercase` |
| **Link (Nav Mobile Subnav)** | `Work Sans` | `13px` | `700` | `normal` | `0.04em` | `uppercase` |
| **Link (Body / View all / Footer)** | `Work Sans` | `16px` / `14px` / `13px` / `12px` (policies) | `400` (`500` `View all`) | `1.5` (`2.1` footer) | `normal` | `none` |

*(Store live có nạp thêm `@font-face` `GTStandard-M` `450/500/600` từ nguồn ngoài nhưng biến theme không tham chiếu.)*

---

## 5. Spacing & Layout

### Container & Breakpoints
- **Gốc (`settings_schema.json`):** `--page-width: 90rem` (`1440px`), `--page-margin: 20px`.
- **Container chuẩn** (`.section-inner`, `.product-carousel__inner`, `.store-benefits__inner`, `.testimonials__inner`, `.featured-blog--fullwidth .featured-blog__header`, `.featured-blog__list-reveal`): `width: min(100% - 48px, 1440px)` desktop; `min(100% - 32px, 1440px)` mobile (`<=749px`).
- **Header & Footer inner:** `max-width: 1488px; padding: 0 24px` (nội dung `1440px`), mobile `0 16px`.
- **Announcement bar inner:** `max-width: 1440px; padding: 6px 24px` (`16px` `<=680px`), nội dung `1392px`.
- **Full-bleed (`100%`):** Hero Banner, Text Marquee, Campaign Banners, Spatial Lookbook (`--rw-max: none`), Featured Product (`max-width: none; padding: 8px clamp(24px, 3.5vw, 64px) 88px 0` desktop).
- **Breakpoints chính:**
  - `374px / 390px`: `category-grid` 3 -> 2 cột (`<=390px`).
  - `680px / 681px`: Mobile header top row `56px` -> `52px`; `category-grid` 3 cột (`<=680px`).
  - `749px / 750px`: Tách Mobile & Tablet/Desktop (carousel, lookbook, blog, benefits, campaign, PDP).
  - `768px / 769px`: Footer 1 cột accordion (`<=768px`) / 2 cột tablet (`769–1099px`).
  - `899px / 900px`: PDP chuyển 1 cột (`<=900px`); Testimonials 2 cột (`<=899px`).
  - `989px / 990px`: Featured Blog thu gọn grid (`<=989px`).
  - `1023px / 1024px`: Header chuyển mobile drawer + subnav (`<=1023px`); Hero chuyển 4 hàng dọc (`<=1023px`).
  - `1099px / 1100px`: Desktop lớn (`category-grid` 6 cột, `footer` 4 cột, `store-benefits` 4 cột, `campaign` cao `calc(100vh - 80px)`).
  - `1199px / 1200px`: Testimonials 3 thẻ (`<=1199px`) vs 4 thẻ (`>=1200px`); scale typography đạt ngưỡng desktop.

### Padding / Margin section
- `hero-banner`: `0` (`height: 100svh`).
- `text-marquee`: `padding: 16px 0`.
- `category-grid` & `product-carousel`: `padding: clamp(48px, 6vw, 96px) 0` (`86.4px` @1440, `48px` mobile).
- `campaign-banner`: `margin-bottom: 16px` ở 5 campaign đầu; `0px` ở `campaign_sale` và `campaign_miami` (`bottom_spacing: "none"`).
- `spatial-lookbook`: `0` padding, `height: 100svh` (`900px` desktop, `109svh` mobile).
- `featured-product`: `padding-top: clamp(48px, 6vw, 96px)`, `.pdp__layout` `padding-bottom: 88px` desktop (`56px` mobile).
- `store-benefits`: `padding: 48px 0` (`33.6px` `<=749px`).
- `testimonials`: `padding: 80px 0` (`48px` `<=749px`).
- `featured-blog`: `padding: 64px 0` (`48px` `<=749px`).
- `footer`: Newsletter `34px 0` (`30px 0` mobile); Main `56px 0 48px` (`36px 0 24px` mobile); Bottom `28px 0 20px` (`20px 0` mobile).

### Grid & Căn lề
- **Hero:** `4` cột flex (`gap: 0`, `margin-inline-start: -1px`) -> `4` hàng `<=1023px`.
- **Category Grid:** `6` cột (`>=1100`, `24px / 27px`) -> `4` (`681–1099`, `24px / 22px`) -> `3` (`391–680`, `20px 10px`) -> `2` (`<=390`).
- **Product Carousels:** `4` card (`gap: clamp(12px, 1.8vw, 24px)`) -> `1.3` card mobile (`gap: 12px`).
- **Spatial Lookbook:** `2` cột (`minmax(0, 1fr) 380px`) -> `1` cột `<=749px`.
- **Featured Product:** `2` cột (`minmax(0, 1.8fr) minmax(380px, 500px)`, `gap: clamp(28px, 3.5vw, 64px)`) -> `1` cột `<=900px`.
- **Store Benefits:** `4` cột (`>=1100`, `gap: 20px`) -> `2` (`<=1099`, `gap: 16px`) -> cuộn ngang (`<=749`, `gap: 12px`).
- **Testimonials:** `4` thẻ (`>=1200`, `gap: clamp(14px, 1.8vw, 24px)`) -> `3` (`<=1199`) -> `2` (`<=899`) -> `peek 82%` (`<=749`, `gap: 12px`).
- **Featured Blog:** `80px 1.4fr 1.6fr 60px` (`gap: 24px`) -> `50px 1.5fr 1fr 44px` (`<=989`, `16px`) -> `36px 1fr 44px` (`<=749`, `12px`).
- **Footer:** `1.5fr repeat(3, 1fr)` (`56px / 40px`) -> `2` cột (`769–1099`, `40px 32px`) -> `1` cột accordion (`<=768`).
- **Căn lề:** Section headers căn trái (`margin-bottom: clamp(28px, 4vw, 44px)`, `24px` mobile); Campaign `bottom-left`; Category & CTA căn giữa; Product/Benefits/Testimonial cards căn trái; Announcement & Marquee căn giữa.

---

## 6. Chi tiết từng section trên homepage

### (1) Announcement Bar (`sections/announcement-bar.liquid`)
- Fixed `top: 0; height: 40px; z-index: 95`, 1 dòng căn giữa; khi `body.scrolled` trượt ẩn `translateY(-100%)`, `opacity: 0`.
- Nền cấu hình `#171717`, trên homepage override `rgba(18,18,20,0.88)` + `blur(8px)`, chữ `#FFFFFF`.
- `Work Sans` `12px` (`11px` `<=680px`), `500`, `padding: 6px 24px` (`16px` `<=680px`), 1 block.

### (2) Header (`sections/header.liquid`)
- **Desktop (`>=1024px`):** Fixed `top: 40px` (`0` khi `.scrolled`), cao `64px` (`z-index: 90`); logo + menu Shopify cấu hình trong header, pill search, Account & Bag. Menu có cấp con mở panel toàn chiều ngang trên nền trung tính ấm, nhóm link có phân cấp và tối đa 2 thẻ promo. Các link cấp 3 trùng URL với nhóm hoặc mục cấp 1 không lặp lại trong panel. Promo chưa có ảnh dùng `lifestyle-1`/`lifestyle-2` placeholder SVG của Shopify.
- **Mobile (`<=1023px`, `<=680px`):** Top row `52px` (Hamburger, logo, Search, Account, Bag `36×36px`). Drawer dùng accordion 3 cấp, link xem tất cả và promo cuộn ngang.
- **Trạng thái:** Đầu trang trong suốt gradient đen + `blur(2px)`, chữ `#FFFFFF`, `logo-light.svg` (`200px`/`160px`, `height: 36px`), search `rgba(255,255,255,0.22)` viền `rgba(255,255,255,0.42)`. Cuộn/hover/mở drawer/focus search: nền `#FFFFFF`, viền `#E5E5E5`, bóng `0 2px 14px rgba(0,0,0,0.08)`, chữ `#111111`, search `#F4F4F4`, `logo.svg`. Hover link `#E60012` + gạch chân `3px`.

### (3) Hero Banner (`sections/hero-banner.liquid`)
- `100svh` (`900px` desktop, `844px` @390), 4 panel (`Women`, `Men`, `Kids`, `Baby`). Desktop hover mở rộng `active_flex: 12`, panel thu hẹp hiện chữ dọc `-90deg` (`22px`, `600`, `uppercase`, `0.28em`). Mobile (`<=1023px`) 4 hàng dọc, panel active `flex-grow: 5.5` (mặc định `Women`).
- Nền `#09090B`, phủ `.panel-gradient` tối dần xuống đáy (`0.94`), panel inactive phủ `rgba(9,9,11,0.45)`. Ảnh `object-fit: cover; object-position: center top; border-radius: 0`.
- Padding `.panel-main-content`: `85px 2rem 2.25rem` desktop; `1.25rem 1.5rem` mobile (panel đầu `padding-top: calc(var(--hero-mobile-header-height) + 16px)`).
- `.panel-heading` H1 (`56px -> 34.4px`), `.panel-tagline` `14px` `#F4F4F5` (90%), `.expanded-desc` `14px` `#E4E4E7`, `.sub-pill` (`9999px`, `6px 14px`, `12px`, `rgba(255,255,255,0.1)` + `blur(8px)`).
- CTA `.cta-explore`: `min-height: 52px; padding: 14px 28px; border-radius: 4px`, nền `#151413`, chữ `#FFFFFF`, viền `rgba(255,255,255,0.4)`, hover `#E60012` + `translateY(-2px)`.

### (4) Text Marquee (`sections/text-marquee.liquid`)
- 2 track nhân bản chạy `rtl`, `50s`, `gap: 48px`, `pause_on_hover: true`, ngăn bởi `✦` (4 `text_item` × 3 lần/track).
- `color_scheme: "default"`: nền `#FFFFFF`, chữ `#1B1B1B`, viền `1px solid rgba(0,0,0,0.08)`; badge `"New"` nền `#E60012`, chữ `#FFFFFF`, `9999px`.
- `Space Grotesk` `clamp(0.9375rem, 0.85rem + 0.5vw, 1.25rem)` (`15–20px`), `500`, `uppercase`, `1px`; `padding: 16px 0`.

### (5) Category Grid (`sections/category-grid.liquid`)
- H2 `"Search by category"` (`margin-bottom: 28px`), 18 danh mục, nền `#FFFFFF`, placeholder `#F4F4F4`, `padding: clamp(48px, 6vw, 96px) 0`.
- Icon `72×72px` (`70×70px` `<=680px`), `object-fit: contain; border-radius: 0`, nhãn `13px` (`12px` `<=680px`), gap `9px`.
- Nút `.outline-button` (`"SEE ALL CATEGORIES"`): `margin-top: 34px`, rộng `575px` (`min(425px, 100%)` tablet/mobile), `min-height: 56px; padding: 14px 28px; border: 1px solid #151413; border-radius: 4px`, nền `#FFFFFF`, chữ `#151413`; hover `#E60012`, chữ `#FFFFFF`, `translateY(-2px)`.

### (6, 8, 10, 12, 14, 16, 19) Campaign Banners (`sections/campaign-banner.liquid`)
- 7 banner đều dùng `content_position: "bottom-left"`, `margin-bottom: 16px` (trừ `campaign_sale`, `campaign_miami`: `0px`).
- Cao: `calc(100vh - 80px)` (`min-height: 560px`) `>=1100px`; `min(64vw, 720px)` (`min-height: 520px`) tablet; `clamp(440px, 85vw, 580px)` `<=749px`. Toàn banner là `.campaign-link`.
- `<picture>` đổi ảnh tại `1099px` (`object-fit: cover; border-radius: 0`); `campaign_holiday` dùng `holiday-desktop.mp4`. Overlay `::before`: `linear-gradient(90deg, rgba(0,0,0,0.33), transparent 65%)`.
- Copy vị trí `bottom: clamp(44px, 5.2vw, 72px); left: clamp(32px, 4.5vw, 72px)` (`24–36px / 16–24px` mobile), `max-width: 520px`, `text-shadow: 0 1px 4px rgba(0,0,0,0.7)`: eyebrow `14px`, H2 `44px / 28.29px`, desc `16px / 14px`, featured title `15px`, `.price` `30px / 26px` `#E60012`, `.offer` `700` `#E60012`.
- 7 banner: `campaign_outerwear` (`Seamless Down Parka` — `$149.90` — `Limited-Time Offer until 11/11`), `campaign_winter` (`Warm Winter Styles`), `campaign_holiday` (`Holiday Gift Guide is Here` + video), `campaign_knitwear` (`Knitwear Collection`), `campaign_heattech` (`HEATTECH Extra Warm Cashmere Blend`), `campaign_sale` (`Fluffy Cashmere Relaxed V-Neck Sweater`, `.price` hiện `".90"`), `campaign_miami` (`Coming Soon to Miami`).

### (7, 13, 15) Product Carousels & Card (`sections/product-carousel.liquid`, `snippets/product-carousel-card.liquid`)
- 3 section: `outerwear_products` (collection `outerwear`, 7 SP), `knitwear_products` (6 SP), `fleece_products` (6 SP). Nền `#FFFFFF`, `padding: clamp(48px, 6vw, 96px) 0`.
- Header căn trái, track `scroll-snap-type: x mandatory` (4 cột desktop, `1.3` cột mobile), footer có counter, progress `2px`, 2 nút tròn `44×44px` (hover `#1B1B1B`/`#111111`, chữ `#FFFFFF`, `scale(1.05)`).
- **Card:** Ảnh `aspect-ratio: 3 / 4`, nền `#E8E9EB`, `border-radius: 0`, hover zoom `scale(1.035)`. Nhãn góc trên trái `10px` (`8px` mobile), `2px`, `11px` (`10px` mobile) `uppercase`: Sale `#E60012`, Limited/New/Sold Out `#1C1C1C`.
- Gallery trong card: nút `36×48px` + dots `rgba(0,0,0,0.28)` `blur(4px)` (hover desktop, luôn hiện mobile). Quick Add: `min-height: 42px; padding: 10px 16px; border-radius: 4px`, nền `rgba(21,20,19,0.92)` `blur(8px)`, chữ `#FFFFFF` `13px` `uppercase`, hover `#E60012`.
- Swatch `24×24px` (vòng `16×16px` `50%`, viền `#858585`, active `#202020`); tiêu đề H3 `Work Sans` `16px` `500`; giá `Space Grotesk` `18px` `600` (sale `#E60012`, compare `#707072`).

### (9) Spatial Lookbook (`sections/spatial-lookbook.liquid`)
- Cao `100svh` (`900px` desktop, `109svh` mobile), 2 cột `minmax(0, 1fr) 380px` (6 looks × 3 SP).
- Trái: `"Try the Look."`, sân khấu 3D (`ring` desktop / `classic` mobile, `autoplay: 5s`), cursor `84×84px`, tick `01–06`, play/pause, zoom hiện pin `1–3` (`44×44px` target, dot `24×24px` `rgba(255,255,255,0.86)` `blur(6px)` + pulse).
- Phải (`.rw__panel`, viền `#E2E2E2`): `"In this look"`, 3 SP (thumb `92px` `4/5` desktop, `62px` mobile, nút `+` `44×44px`), `"Complete the look"` + `.rw__cta` (`min-height: 56px; border-radius: 4px`, `#151413`, hover `#E60012`), `.rw__confirm` `50px` (`54px` mobile). Mobile `<=749px` list 3 món cuộn ngang dưới sân khấu.

### (11) Featured Product (`sections/featured-product.liquid`)
- `ultra-warm-down-long-coat` (3 ảnh). Desktop `>900px`: 2 cột (`minmax(0, 1.8fr) minmax(380px, 500px)`, sticky info), `.pdp__layout` `padding: 8px clamp(24px, 3.5vw, 64px) 88px 0` (`0 0 56px` `<=900px`).
- Gallery `nike_grid`: item `65%`, `3/4` (`gap: 1px`), `object-fit: contain` trên `#F4F4F4`, nút `36×36px` + capsule dots `rgba(255,255,255,0.52)` `blur(16px)`. `<=900px`: `100%` (`1/1`, `4/5` `<=749px`).
- H2 (`44px -> 28.29px`), giá `24px` `Space Grotesk` `600`, badge `SALE -28%` (`#E60012`, `2px`), kho `#059669`, swatch `34×34px` (`44×44px` target), chip size `46×40px` (`4px`), stepper `54px` (`4px`), `Add to bag` & `Buy it now` (`min-height: 54px; border-radius: 4px`, `#151413` hover `#E60012`).

### (17) Store Benefits (`sections/store-benefits.liquid`)
- 4 thẻ: `4` cột (`20px`) -> `2` (`16px`) -> cuộn ngang (`80vw - 20px`, `240–320px`).
- Nền `#F4F4F4`, viền `rgba(0,0,0,0.06)`, `padding: 48px 0` (`33.6px 0` mobile). Thẻ `#FFFFFF`, viền `#E2E2E2`, `4px`, `padding: 22px 20px` (`18px 16px` mobile). Icon box `44×44px` `#F4F4F4` (`4px`), icon `22×22px` `#151413`. H3 `Space Grotesk` `15px` `600`; mô tả `13px` `#555555`. Hover nâng `-2px`, viền `#151413`, icon `scale(1.06)`.

### (18) Testimonials (`sections/testimonials.liquid`)
- 8 block (6 text + 2 video), carousel `4` cột (`peek 82%` mobile), `padding: 80px 0` (`48px 0` mobile), nền `#FFFFFF`.
- Thẻ `surface`: `#F4F4F4`, `4px`, `min-height: 420px` (`380px` mobile), `padding: clamp(22px, 2.5vw, 28px)`.
- Text card: 5 sao `#D99726`, `Verified Purchase` (`#1B7340` / `#EDF7F0`), H3 (`22px -> 17.09px`, `600`), quote `15px` `#4A4A4E`, avatar `36×36px`, SP đính kèm `#FFFFFF` (ảnh `44×44px` `4px`). Video card: `#111111`, nút Play `56×56px` `rgba(255,255,255,0.95)` `blur(8px)`.

### (20) Featured Blog (`sections/featured-blog.liquid`, `snippets/featured-blog-reveal.liquid`)
- `list_reveal`, `full_width: true`, 6 bài, `padding: 64px 0` (`48px 0` mobile), nền `#FFFFFF`.
- Hàng ngăn bởi `1px solid rgba(0,0,0,0.09)`, `padding: clamp(24px, 3.2vw, 36px) 16px` (`18px 0` mobile): số `01–06` (`opacity: 0.35`, hover `#E60012`), meta `0.775rem` `#767676`, tiêu đề `28px -> 20.15px` `500` (hover `#E60012`), excerpt 2 dòng `14px` `#5C5F62`, nút mũi tên `44×44px`.
- Desktop hover hiện `.featured-blog__floating-preview` (`340×230px`, `8px`, bóng `0 24px 50px rgba(0,0,0,0.28)` + pill `rgba(255,255,255,0.92)` `blur(8px)`). Mobile `<=749px` hiện thumbnail `16:9` (`max-height: 180px`, `4px`).

### (21) Footer (`sections/footer.liquid`, `snippets/footer-newsletter.liquid`, `snippets/footer-brand-social.liquid`)
- Nền `--footer-bg: #F4F4F4`, `.footer-main` `56px 0 48px` (`36px 0 24px` mobile).
- **Newsletter:** `minmax(0, 1fr) minmax(320px, 480px)`, `34px 0` (`30px 0` mobile), viền `#E5E5E5`. Tiêu đề `18–23px` `700` `uppercase`, subtext `14px` `#666666`, input `48px` `#FFFFFF` viền `#767676` (`4px 0 0 4px`) + nút `Subscribe →` `48px` `#151413` (`0 4px 4px 0`, hover `#E60012`).
- **Brand & Social:** Logo `200px`, mô tả `13px` `#555555`, 5 nút social `38×38px` viền `#B9B9B9`.
- **Links:** `HELP` (5), `ABOUT` (4), `GROUP COMPANY` (3); H3 `18px -> 15px` `700` `uppercase`, link `13px` `#555555` (`line-height: 2.1`); `<=768px` dùng `<details>` accordion.
- **Bottom:** Viền `#E5E5E5`, `28px 0 20px` (`20px 0` mobile), 6 link pháp lý (`12px` `#666666`) + copyright (`12px` `#767676`), không payment icons.

### (22) Quick View Modal (`sections/quick-view.liquid`, `snippets/quick-add-modal.liquid`, `assets/quick-add-modal.css`)
- **Shell & Render:** Dùng native `<dialog>` toàn trang, tải nội dung từ Section Rendering API (`?section_id=quick-view`) và cập nhật option theo `option_values` (hỗ trợ >250 biến thể).
- **Desktop (`>=750px`):** Rộng tối đa `1040px` (lề viewport `>=24px`), cao tối đa `90dvh`, 2 cột cân đối với padding `24px`: gallery media đầy đủ (ảnh giữ tỉ lệ & focal point, video, YouTube/Vimeo, 3D + thumbnails) bên trái; thông tin mua hàng bên phải.
- **Mobile (`<750px`):** Bottom sheet rộng `100vw`, cao tối đa `92dvh`, padding ngang `16px` + safe area, header đóng và vùng hành động nằm ngoài vùng cuộn (tự cuộn chung khi viewport thấp).
- **Mua hàng & Thương hiệu:** Stepper tuân thủ `quantity_rule` (`min`/`max`/`increment`), CTA `Add to bag` cao tối thiểu `52px`, accelerated checkout gốc Shopify (`form | payment_button`) giữ nguyên màu thương hiệu, Size Guide mở lớp `<dialog>` top-layer phía trên. Sản phẩm một biến thể thêm trực tiếp; gift card và sản phẩm bắt buộc subscription dẫn đến trang sản phẩm trên mọi card.

---

## 7. Hiệu ứng & Tương tác

### Motion Tokens (`css-variables.liquid` & `critical.css`)
- **Easing:** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`, `--ease-spring: cubic-bezier(0.175, 0.885, 0.32, 1.275)`.
- **Duration:** `--duration-fast: 160ms`, `--duration-normal: 240ms`, `--duration-slow: 320ms`.

### Scroll Effects & GSAP (`theme-animations.js` & `theme-animations.css`)
- **Fade-up (`[data-animate="fade-up"]`):** `opacity: 0->1`, `y: 36px->0`, `0.85s` `power2.out`, `top 88%` (`once: true`).
- **Stagger-up (`[data-animate="stagger-up"]`):** Category `0.04s`, product `0.06s`, testimonial `0.08s` — `y: 30px->0`, `0.8s` `power2.out`.
- **Magnetic (`[data-magnetic]`):** `gsap.quickTo` (`strength: 0.3`, `0.35s` `power2.out`), hồi tâm `0.5s` `elastic.out(1, 0.4)`.
- **Drawer & Modal:** Trượt `xPercent: 100->0` (`0.45s` `power3.out`, đóng `0.3s` `power3.in`); overlay `0.3s`/`0.25s`.

### Transition & Hover từng thành phần
- **Buttons:** `160ms var(--ease-out)` transform, `160ms ease` màu/viền/bóng; hover `translateY(-2px)`, `#E60012`, `box-shadow: 0 6px 18px rgba(230,0,18,0.25)`, mũi tên `+4px`; active `scale(0.97–0.98)`.
- **Header & Announcement:** `scrollY > 15` ẩn bar (`250ms`), header chuyển trắng (`280ms`); gạch chân nav `scaleX(0->1)` (`220ms cubic-bezier(0.25,1,0.5,1)`); mega-menu `200ms`.
- **Hero:** `flex-grow` `0.95s cubic-bezier(0.4,0,0.2,1)` (intent `45ms`, leave `90ms`); ảnh `scale(1.05)` `1.2s`; nội dung `grid-template-rows` `0.75s` (delay `0.15s`, stagger `0.22/0.30/0.38s`); entrance `hero-image-drift` `1600ms`, `hero-title-reveal` `900ms`, `hero-content-reveal` `800ms`.
- **Text Marquee:** `50s linear infinite`, pause on hover/focus.
- **Category & Benefits:** Category `translateY(-4px)` (`350ms`), icon `scale(1.08)` (`400ms`). Benefits `translateY(-2px)` (`300ms`), icon `scale(1.06)` (`250ms`).
- **Product & Testimonials:** Product `scale(1.035)` (`240ms`), gallery `280ms`, Quick Add `240ms`. Testimonial `translateY(-3px)` (`160ms`), media `scale(1.05)` (`400ms`).
- **Spatial Lookbook:** Autoplay `5s`, morph `900ms`, pin `rw-ring` `2.6s`, shine `1.1s`, cursor `0.6s`.
- **Featured Blog:** `IntersectionObserver` (`0.75s`), hover `translateX(12px)` (`280ms`), mũi tên xoay `45deg` + `scale(1.12)`, ảnh nổi `rAF` (`lerp 0.15`, nghiêng `±3–5deg`).
- **Accessibility:** `@media (prefers-reduced-motion: reduce)` đưa animation/transition về `0.01ms` và tắt GSAP ScrollTrigger.

---

## 8. Quy tắc áp dụng (Do / Don't)

1. **DO – Dùng biến màu & Typography gốc:** Dùng `--color-background`, `--color-surface`, `--color-foreground`, `--color-accent`, `--font-heading--family` (`Space Grotesk`), `--font-primary--family` (`Work Sans`) thay vì hardcode.
2. **DO – Canh khung `1440px`:** Section chuẩn đặt trong `min(100% - 48px, 1440px)` desktop / `min(100% - 32px, 1440px)` mobile (`<=749px`), trừ banner/lookbook full-bleed.
3. **DO – Giữ nhịp padding dọc:** Dùng `clamp(48px, 6vw, 96px)` (hoặc `64px`/`80px` cho biên tập) ở các section nền sáng.
4. **DO – Thống nhất hệ thống nút:** `border-radius: 4px`, `min-height: 52px`, `#151413`, hover `#E60012` + `translateY(-2px)` (`160ms var(--ease-out)`).
5. **DO – Tỉ lệ ảnh `3:4` cho Product Card:** `aspect-ratio: 3 / 4`, `object-fit: cover`, nền `#E8E9EB`, `border-radius: 0`.
6. **DO – Tích hợp `data-animate` & `reduced-motion`:** Dùng `data-animate="fade-up"` / `"stagger-up"` và giữ fallback `opacity: 1`.
7. **DON'T – Không để Hero đè mobile header:** Tránh đặt chữ đầu trang vào vùng an toàn `136px` của header + subnav cố định trên mobile.
8. **DON'T – Không để `margin-bottom` thừa sau Campaign:** Đặt `bottom_spacing: "none"` khi campaign đứng trước section nền trắng có padding.
9. **DON'T – Hạn chế override CSS:** Không viết CSS ghi đè style chuẩn của `base.css` / `critical.css` (`.button`, heading scale, focus ring) hoặc CSS của section khác; tránh lạm dụng `!important` (ngoài `prefers-reduced-motion`) và selector tăng độ ưu tiên. Ưu tiên dùng CSS custom properties hoặc BEM modifier class riêng, hoặc chỉnh trực tiếp ở file nguồn nếu là thay đổi chung toàn theme.

---

## 9. Section lệch style trên homepage

| Section | Thuộc tính | Hiện tại | Chuẩn | Mức độ |
|---|---|---|---|---|
| `hero` (`sections/hero-banner.liquid`) | Mobile height & top clearance (`<=1023px`, @`390×844`) | `100svh` chia 4 hàng (`~211px`/panel); `padding-top: 152px` khiến chữ `"Women"` & tagline bị header + subnav (`136px`) che | Nội dung panel đầu nằm trọn dưới header cố định | **Cao** |
| `campaign_sale` (`templates/index.json`) | `.campaign-copy .price` | `".90"` (thiếu ký hiệu tiền tệ & phần nguyên) | Chuỗi giá đầy đủ như `"$149.90"` | **Cao** |
| 5 campaign đầu (`outerwear`..`heattech`) | `margin-bottom` trước section tiếp | `16px` khe trắng do selector `:has(...)` trong `storefront-home.css` sai target | `0px` khi liền kề section có padding-top riêng | **TB** |
| `featured_product_qpAtih` (`main-product.css`, `product-buy-buttons.liquid`) | Căn lề & kích thước nút | `.pdp__layout` sát mép trái (`padding-left: 0`, `max-width: none`); nút cao `54px` | Căn giữa `min(100% - 48px, 1440px)`; nút chính `52px` theo bảng màu `#151413` / `#FFFFFF` / `#E60012`; nút accelerated checkout có thương hiệu giữ nguyên màu gốc do Shopify cung cấp | **TB** |
| `spatial_lookbook` (`sections/spatial-lookbook.liquid`) | `--rw-add-radius` & `.rw__cta` | Nút thêm món bo `20px`; `.rw__cta` cao `56px` | `border-radius: 4px`; `min-height: 52px` | **Thấp** |
| `store_benefits` (`section-store-benefits.css`) | `.store-benefits__title` (`<h3>`) | `15px`, `600` (nhỏ hơn body `16px`) | Tối thiểu `16px` trở lên để giữ phân cấp | **Thấp** |
| `announcement-bar` (`announcement-bar.css`) | `.announcement-bar__inner` | `max-width: 1440px` gồm `48px` padding (nội dung `1392px`) | `max-width: 1488px` (nội dung `1440px` như header/footer) | **Thấp** |

---

## 10. Kiểm tra Input Focus toàn theme

Kiểm tra `:focus`, `:focus-visible`, `:focus-within` cho `<input>`, `<textarea>`, `<select>` trên `assets/*.css`, `sections/*.liquid`, `snippets/*.liquid`, `templates/*.liquid`.

### Quy chuẩn nền toàn cục
- **Global `:focus-visible` (`assets/storefront-home.css:35-38`):** `outline: 2px solid currentColor; outline-offset: 2px;` cho link, button và control không có viền hộp riêng.
- **Single-Ring Editorial Focus (chuẩn từ `.footer-newsletter__input`):** Tránh `outline-offset` bên ngoài gây viền đôi (double-box) trên ô có `border`:
  - **Input độc lập:** `outline: 2px solid transparent; outline-offset: 0; border-color: <ink>; box-shadow: inset 0 0 0 1px <ink>` (viền đặc `2px`, tương thích Windows High Contrast).
  - **Wrapper (`:focus-within`):** Input con `outline: none`; wrapper đổi `border-color` + `box-shadow: inset 0 0 0 1px <ink>`.
- **Button inputs (`assets/base.css:325-332`):** `input[type="submit"|"button"]:focus-visible` dùng `outline: var(--button-focus-ring, 2px solid #151413); outline-offset: var(--button-focus-offset, 2px);`.
- **Chống auto-zoom iOS (`assets/critical.css:266-272`):** `@media (pointer: coarse)` ép `font-size: 16px` khi focus.

### Chi tiết theo khu vực (tất cả đều đạt chuẩn)

| Khu vực / File | Selector | Trạng thái Focus (Single-Ring / Ghi chú) |
|---|---|---|
| **Header Desktop Search** (`header-navigation.css`) | `.header-search__input` | Single-Ring `#111111`, nền `#ffffff` (gồm trạng thái trong suốt `:focus-within`). |
| **Header Drawer Search** (`header-navigation.css`) | `.drawer-search-input` | Single-Ring `#111111`, nền `#ffffff`. |
| **Search Modal** (`search-modal.css`) | `.search-modal__input`, `.search-modal__form` | Input `outline: none`; form `:focus-within` Single-Ring `#151413`, nền `#ffffff`. |
| **Footer Newsletter** (`section-footer.css`) | `.footer-newsletter__input` | Single-Ring `#1b1b1b`, `z-index: 2`, `caret-color: #e60012`, hỗ trợ autofill, lỗi `#b90010`, ok `#007a3d`. |
| **Cart Drawer Note** (`cart-drawer.css`) | `.cart-drawer__note textarea` | Single-Ring `#151413` (đã bỏ `outline` ngoài). |
| **Main Cart Page** (`section-main-cart.css`) | `.cart-page__qty-input`, `.cart-page__note-input`, `.cart-page__discount-input` | Note/Discount Single-Ring `var(--cart-fg)`; `.cart-page__stepper:focus-within` Single-Ring `var(--cart-fg)`. |
| **Product / Featured Product** (`main-product.css`) | `.pdp__qty-input`, `.pdp__option-input`, `.pdp__recipient-fields` | Stepper `:focus-within` & recipient fields dùng Single-Ring `var(--pdp-ink)`; radio option dùng `outline: 2px solid #151413; offset: 3px`. |
| **Quick View Modal** (`quick-add-modal.css`) | `.quick-view__qty-input`, `.quick-view__option-input` | Stepper `:focus-within` Single-Ring `var(--qv-button-ink)`, input `outline: none`; radio option dùng `outline: 2px solid var(--qv-button-ink); offset: 2px`. |
| **Spatial Lookbook** (`spatial-lookbook.css`) | `.rw__pill input`, `.rw__pill--swatch input` | `:focus-visible + .rw__pill-label` dùng `outline: 2px solid #151413` (`offset: 2px` pill / `4px` swatch). |
| **Collection Sort & Facets** (`section-main-collection.css`) | `.collection-sort-select`, `.facets-checkbox__input`, `.facets-price__input` | Sort & price `:focus-within` Single-Ring `#151413`; checkbox/swatch `outline: 2px solid #151413; offset: 2px`. |
| **Main Search Page** (`main-search.css`) | `.main-search-input`, `.search-filter-price-field input`, `.main-search-sort-select` | Group `:focus-within` & select dùng Single-Ring `#151413`. |
| **Size Guide & Localization** (`size-guide.css`, `localization-modal.css`) | `.sg-finder__input`, `.localization-modal__select` | `.sg-finder__input` Single-Ring `var(--sg-fg)`; `.localization-modal__select:focus-visible` dùng `border-color: #1b1b1b` + `box-shadow: 0 0 0 2px color-mix(...)`. |
| **Article Comment Form** (`section-main-article.css`) | `.main-article__input`, `.main-article__textarea` | Single-Ring `var(--color-foreground)` (`#1b1b1b`), `caret-color: #e60012`, lỗi `#b90010`. |
| **Password** (`password.liquid`) | `<input>` | Kế thừa global `:focus-visible` (`2px solid currentColor; offset: 2px`). |

### Tóm tắt đã khắc phục
1. Gỡ hoàn toàn lỗi viền đôi (`outline-offset: 2px/3px` trên input đã có viền) ở Cart Page, Cart Drawer, PDP, Quick Add, Size Guide và các search/filter inputs.
2. Đồng bộ toàn theme theo pattern Single-Ring (`inset 0 0 0 1px` + `border-color`) của Footer Newsletter, giữ `outline: 2px solid transparent` cho Windows High Contrast Mode.
