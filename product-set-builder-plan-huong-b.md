# Kế hoạch Product Set Builder: Hướng B (không giảm giá, slot tách thành theme block)

> **Mục tiêu:** Một section Shopify cho phép khách chọn nhiều sản phẩm theo từng slot (bước), xem tổng giá, rồi thêm cả bộ vào giỏ hàng trong một lần bấm.
>
> **Quyết định đã chốt:**
> - Hướng B: tự code trong theme (Liquid + JS + CSS), không dùng app và không dùng Shopify Function.
> - **Không có phần giảm giá** trong section. Nếu muốn khuyến mãi, chủ store tự cấu hình trong Shopify Admin, tách hoàn toàn khỏi section.
> - **Slot được tách thành theme block** nằm trong thư mục `/blocks`, thay cho block khai báo trong schema của section.

---

## 1. Phạm vi

| Có | Không |
|----|-------|
| Chọn sản phẩm và variant theo slot | Tính giảm giá hoặc hiển thị giá ưu đãi |
| Kiểm tra đủ điều kiện (tối thiểu, tối đa mỗi slot) | Áp mã giảm giá |
| Hiển thị tổng giá các món đã chọn | Xem trước discount |
| Thêm cả bộ vào giỏ trong một request | Gộp nhiều món thành một dòng trong giỏ |
| Cấu hình hoàn toàn trong theme editor | Bất kỳ app hay Function nào |

---

## 2. Cấu trúc file

```
sections/product-set-builder.liquid     Tiêu đề, bọc custom element, {% content_for 'blocks' %}, thanh tóm tắt
blocks/_product-set-slot.liquid         Một slot: tên, số lượng chọn, lưới sản phẩm
assets/product-set-builder.js           Logic chọn, tính tổng, thêm vào giỏ
assets/product-set-builder.css          Giao diện
snippets/product-set-card.liquid        (tùy chọn) Card sản phẩm, được block gọi bằng render
```

**Về tên file block:** tiền tố `_` biến nó thành *private block*. Block này không hiện trong danh sách block của các section khác, chỉ section nào khai báo đúng tên `_product-set-slot` mới dùng được. Đây là lựa chọn nên dùng vì slot chỉ có nghĩa bên trong Product Set Builder.

---

## 3. Cấu hình trong theme editor

### 3.1 Section (cài đặt chung)

| Nhóm | Ô cấu hình |
|------|-----------|
| Nội dung | Tiêu đề, mô tả ngắn, tên bộ (lưu trong thuộc tính ẩn của đơn hàng) |
| Bố cục | Số cột desktop, số cột mobile |
| Giao diện | Màu nhấn, màu chữ trên nút, nền và chữ thanh tóm tắt, bo góc, khoảng cách trên và dưới |
| Sau khi thêm vào giỏ | Chuyển sang trang giỏ hàng (mặc định), hoặc mở cart drawer (Dawn và theme tương tự) |

### 3.2 Block "Slot" (`blocks/_product-set-slot.liquid`)

| Ô | Ý nghĩa |
|---|---------|
| Tên slot | Ví dụ "Chọn áo" |
| Collection nguồn | Danh sách sản phẩm của slot |
| Chọn tối thiểu | Số món bắt buộc |
| Chọn tối đa | Số món được phép chọn |
| Số sản phẩm tối đa | Giới hạn số card hiển thị trong slot (chuyển từ cài đặt section xuống block) |

Hai kiểu bộ dùng chung một mô hình slot:
- **Các bước cố định:** mỗi slot có tối thiểu = tối đa = 1 (áo, quần, phụ kiện).
- **Chọn N món bất kỳ:** một slot duy nhất, tối thiểu = tối đa = N, collection nguồn chứa mọi món.

---

## 4. Luồng người dùng

1. Khách chọn sản phẩm ở từng slot và có thể đổi variant.
2. Thanh tóm tắt cố định phía dưới hiển thị các món đã chọn, tổng giá và tiến độ (ví dụ "Còn thiếu 1 món để hoàn thành bộ").
3. Nút **Thêm bộ vào giỏ** chỉ bật khi mọi slot đủ số món tối thiểu.
4. Một request duy nhất thêm tất cả các món vào giỏ.
5. Hệ thống chuyển sang giỏ hàng hoặc mở cart drawer, theo cấu hình.

---

## 5. Thiết kế kỹ thuật

### 5.1 Section

- Bọc mọi thứ trong custom element `<product-set-builder>`.
- Render phần tiêu đề, rồi gọi `{% content_for 'blocks' %}` để các slot hiện ra, sau đó là thanh tóm tắt cố định.
- Đặt các biến CSS (màu, bo góc, số cột, khoảng cách) trên phần tử gốc của section. Các block nằm bên trong nên **kế thừa** được các biến này, không cần truyền tham số.
- Schema của section khai báo đích danh block được phép và các preset mặc định:

```json
{
  "name": "Product Set Builder",
  "blocks": [{ "type": "_product-set-slot" }],
  "presets": [
    {
      "name": "Product Set Builder",
      "blocks": [
        { "type": "_product-set-slot", "settings": { "title": "Chọn áo" } },
        { "type": "_product-set-slot", "settings": { "title": "Chọn quần" } },
        { "type": "_product-set-slot", "settings": { "title": "Chọn phụ kiện" } }
      ]
    }
  ]
}
```

### 5.2 Block slot

- Một phần tử gốc duy nhất `div.psb-slot`, mang `{{ block.shopify_attributes }}` để theme editor nhận diện, kèm `data-slot`, `data-title`, `data-min`, `data-max`.
- Bên trong: tên slot, bộ đếm "Đã chọn x/y", lưới card sản phẩm lấy từ `block.settings.collection.products`.
- Schema của block phải có `presets`, nếu không block sẽ không xuất hiện khi chủ store bấm "Thêm block":

```json
{
  "name": "Slot",
  "settings": [
    { "type": "text", "id": "title", "label": "Tên slot", "default": "Chọn sản phẩm" },
    { "type": "collection", "id": "collection", "label": "Collection nguồn" },
    { "type": "range", "id": "min_qty", "min": 0, "max": 10, "step": 1, "label": "Chọn tối thiểu", "default": 1 },
    { "type": "range", "id": "max_qty", "min": 1, "max": 10, "step": 1, "label": "Chọn tối đa", "default": 1 },
    { "type": "range", "id": "product_limit", "min": 4, "max": 24, "step": 4, "label": "Số sản phẩm tối đa", "default": 12 }
  ],
  "presets": [{ "name": "Slot" }]
}
```

### 5.3 Dữ liệu và hiển thị

- Variant được render thành `<select>`. Option hết hàng bị vô hiệu hóa. Sản phẩm chỉ có một variant dùng input ẩn.
- Giá được định dạng bằng `Intl.NumberFormat` theo tiền tệ và ngôn ngữ hiện tại. Giá trong Liquid ở dạng đơn vị nhỏ nhất nên chia cho 100 khi hiển thị.
- Nếu card sản phẩm dài, tách thành `snippets/product-set-card.liquid` rồi gọi bằng `{% render %}` từ block.

### 5.4 Logic JavaScript

- Custom element giữ state `slot → danh sách món đã chọn` và tìm các slot bằng `[data-slot]`. Vì block render bên trong custom element nên cách tìm này không đổi so với bản cũ.
- Slot có tối đa = 1: chọn món mới sẽ thay món cũ. Slot có tối đa > 1: bật tắt chọn, báo khi vượt giới hạn.
- Đổi variant của món đã chọn thì cập nhật lại giá và tổng.
- Tổng giá chỉ là tổng giá niêm yết của các món, không có giảm giá.

### 5.5 Thêm vào giỏ

Gọi `POST /cart/add.js` **một lần** với mảng `items`. Mỗi món mang cùng `_set_id` để nhóm lại:

```js
const setId = `set-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

await fetch(`${root}cart/add.js`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify({
    items: picks.map((p) => ({
      id: p.variantId,
      quantity: 1,
      properties: { _set_id: setId, _set_name: setName }
    }))
  })
});
```

- Thuộc tính bắt đầu bằng `_` bị ẩn với khách ở giỏ hàng và checkout. Bạn kiểm tra khi test xem chúng có hiện trong đơn hàng ở Admin không.
- Chế độ cart drawer chạy tốt nhất với Dawn: thêm `sections` và `sections_url` vào request rồi gọi `renderContents` của drawer. Nếu không tìm thấy drawer thì tự chuyển sang trang giỏ hàng.

---

## 6. Lưu ý riêng của theme blocks

- **Không trộn block cục bộ và theme block trong cùng một section.** Vì vậy toàn bộ phần khai báo `blocks` kiểu cũ trong schema của section phải được thay bằng khai báo theme block (mục 5.1).
- **Block không nhận biến từ code cha.** Block chỉ truy cập được đối tượng `section` và các đối tượng toàn cục. Do đó mọi thứ slot cần phải nằm trong cài đặt của chính block, hoặc là biến CSS kế thừa từ section.
- **Phải có `presets`** thì block mới hiện trong danh sách "Thêm block".
- **Giới hạn của theme:** tối đa 300 file trong `/blocks`. Dự án này chỉ dùng 1 file.
- **Theme cần có thư mục `/blocks` ở thư mục gốc.** Nếu chưa có thì tạo mới.
- **Cần kiểm tra khi code:** cách hiển thị thông báo "chưa có slot nào" (không nên phụ thuộc vào `section.blocks.size`), và cách giới hạn số slot tối đa khi dùng theme block.

---

## 7. Lộ trình

| Giai đoạn | Nội dung | Kết quả |
|-----------|----------|---------|
| **1. Tái cấu trúc** | Gỡ phần giảm giá, tách slot ra `blocks/_product-set-slot.liquid`, sửa schema section sang theme block | Cấu trúc mới chạy đúng phạm vi |
| **2. Hoàn thiện** | Test theme editor (thêm, xóa, sắp xếp slot), mobile, cart drawer, hết hàng, thông báo lỗi, accessibility, dịch nhãn | Sẵn sàng chạy thật |
| **3. Tùy chọn** | Tách card thành snippet, số lượng mỗi món, nút "Xóa lựa chọn", nhớ lựa chọn khi tải lại trang, analytics | Trải nghiệm tốt hơn |

---

## 8. Việc cần làm với code đã có

**Gỡ phần giảm giá**

`product-set-builder.liquid`
- [ ] Xóa 5 ô trong schema: `discount_type`, `discount_value`, `discount_label`, `discount_note`, `discount_code`, cùng header "Giảm giá".
- [ ] Xóa các thuộc tính `data-discount-*` trên `<product-set-builder>`.
- [ ] Xóa dòng ghi chú giảm giá, phần tử "giá cũ" (`data-old`) và "tiết kiệm" (`data-save`) trong thanh tóm tắt.

`product-set-builder.js`
- [ ] Xóa các biến cấu hình discount trong `cfg`.
- [ ] Xóa phần tính giảm giá trong `render()` và các phần tử `data-old`, `data-save`.
- [ ] Xóa việc chuyển hướng qua `/discount/CODE` trong `addToCart()`.

`product-set-builder.css`
- [ ] Xóa kiểu của `.psb-total__old`, `.psb-save`, `.psb-note`.

**Tách slot thành theme block**

- [ ] Tạo `blocks/_product-set-slot.liquid`: chuyển vào đó vòng lặp `{%- for block in section.blocks -%}` (chỉ giữ phần thân của một slot) và phần markup lưới sản phẩm.
- [ ] Chuyển schema `blocks` của section sang schema của block (mục 5.2), thêm `presets`.
- [ ] Chuyển cài đặt `product_limit` từ section xuống block.
- [ ] Trong section, thay vòng lặp bằng `{% content_for 'blocks' %}` và đổi `blocks` trong schema thành `[{ "type": "_product-set-slot" }]`.
- [ ] Chuyển `block.shopify_attributes` thành thuộc tính của phần tử gốc trong block, giữ nguyên các `data-*` để JS không phải đổi.

---

## 9. Trường hợp cần chú ý

- [ ] **Variant hết hàng hoặc không đủ tồn kho:** vô hiệu hóa và báo rõ.
- [ ] **Một món lỗi khi thêm:** cả request thất bại, cần thông báo lỗi rõ ràng và không làm mất lựa chọn của khách.
- [ ] **Cùng một sản phẩm ở hai slot:** cho phép, hai lựa chọn độc lập.
- [ ] **Nhiều bộ trong một giỏ:** mỗi lần thêm có `_set_id` riêng.
- [ ] **Selling plan hoặc subscription:** loại khỏi bộ ở bản đầu.
- [ ] **Đa tiền tệ và Markets:** định dạng giá bằng `Intl.NumberFormat` theo tiền tệ hiện tại.
- [ ] **Accessibility:** thao tác được bằng bàn phím, `aria-pressed` cho nút chọn, vùng thông báo `aria-live`, focus nhìn thấy được.
- [ ] **Hiệu năng:** lazy-load ảnh, giới hạn số sản phẩm mỗi slot.
- [ ] **Slot trống hoặc chưa chọn collection:** hiển thị thông báo thay vì để trống.

---

## 10. Checklist kiểm thử

- [ ] Theme editor: thêm, xóa, kéo thả sắp xếp slot, các thay đổi hiện đúng trong bản xem trước
- [ ] Block "Slot" chỉ hiện trong section Product Set Builder, không hiện ở section khác
- [ ] Preset mặc định tạo sẵn 3 slot
- [ ] Chọn thiếu thì nút bị khóa, đủ thì nút bật
- [ ] Đổi variant của món đã chọn, tổng giá cập nhật đúng
- [ ] Slot tối đa 1: chọn món khác thì thay thế món cũ
- [ ] Slot tối đa > 1: báo khi vượt giới hạn
- [ ] Sản phẩm và variant hết hàng
- [ ] Thêm hai bộ liên tiếp vào cùng một giỏ
- [ ] Chế độ chuyển sang giỏ hàng và chế độ cart drawer
- [ ] Mobile thật (iOS Safari, Android Chrome)
- [ ] Checkout với khách vãng lai và khách đã đăng nhập
- [ ] Đổi ngôn ngữ và tiền tệ (nếu dùng Markets)

---

## 11. Câu hỏi còn mở

1. Bộ của bạn là **các bước cố định** (mỗi bước chọn 1 món) hay **chọn N món bất kỳ** từ một collection?
2. Tên theme đang dùng (Dawn, Horizon hay theme khác) để khớp phần cart drawer và kiểm tra thư mục `/blocks`.
3. Có cần ghi nhận số lượng mỗi món (quantity > 1) ngay từ bản đầu không?

---

## 12. Ghi chú về khuyến mãi

Section không liên quan đến giảm giá. Nếu sau này chủ store muốn khuyến mãi cho bộ, có thể tạo discount trong Shopify Admin. Lưu ý Admin chỉ kiểm tra số lượng và collection, không kiểm tra "mỗi slot một món" và không biết món nào đến từ section. Nếu cần chặn chặt hơn thì phải nâng lên hướng dùng Shopify Function.

---

## Tham khảo

- Shopify Dev: Theme blocks overview: https://shopify.dev/docs/storefronts/themes/architecture/blocks
- Shopify Dev: Theme block targeting (khai báo block đích danh, private block): https://shopify.dev/docs/storefronts/themes/architecture/blocks/theme-blocks/targeting
- Shopify Dev: Theme blocks quick start: https://shopify.dev/docs/storefronts/themes/architecture/blocks/theme-blocks/quick-start
- Shopify reference theme (ví dụ theme blocks): https://github.com/Shopify/reference-theme
