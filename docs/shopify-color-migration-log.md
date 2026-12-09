# Shopify Color option migration log

Store: `nexora-f4fpmviu.myshopify.com` (Cambric). Updated 2026-12-09. This file records Shopify Admin state for recovery; it is not theme configuration.

## Progress

| Product | Status | Notes |
|---|---|---|
| Classic Straight-Leg Jeans | Skipped | Color was already linked; untouched. |
| Cropped Fine-Knit Crewneck | Done; trial verified | Linked Color at option 1. 16 variants and 100 available before and after; all 16 variant records matched. |
| Gum-Sole Leather Sneakers | Done; trial verified | Linked Color at option 1. 5 variants and 25 available before and after; all 5 variant records matched. |
| Retro Low-Profile Sneakers | Done; batch 1 | Linked Color at option 1; 5 variants, 25 available; Category Color White → White/Cool Grey. |
| Fitted Smooth Cotton Crew Tee | Done; batch 1 | Linked Color at option 1; 16 variants, 100 available; Category Color Navy, White, Black → Navy, White, Black, Gray. All 16 bulk-editor records matched before and after. |
| High-Rise Straight Jeans | Done; batch 1 | Linked Color at option 1; 4 variants, 25 available; Category Color Gray → Dark Gray. All 4 bulk-editor records matched. |
| Suede-Toe Minimalist Sneakers | Done; batch 1 | Linked Color at option 1; 24 variants, 100 available; Category Color White, Beige → White & Light Grey, Off White & Sand, Black & Charcoal, White & Gum. All 24 bulk-editor records matched. |
| Cropped Lightweight Zip Bomber | Done; batch 1 | Linked Color at option 1; 16 variants, 100 available; Category Color Green, Black, Beige, White → Sage Green, Black, Beige, Off White. All 16 bulk-editor records matched. |
| High-Waist Wide Cotton Trousers | Done; batch 1 | Linked Color at option 1; 16 variants, 100 available; Category Color Warm Cream, Matte Black, Soft Khaki, Sage Olive → Warm Ecru, Matte Black, Soft Khaki, Sage Olive. All 16 bulk-editor records matched. |
| Remaining 18 custom-Color products | Pending | Paused at user's request after completing High-Waist Wide Cotton Trousers. |

## Color entries created

Image blank and Base pattern Solid for every entry.

| Label | Hex | Base color |
|---|---|---|
| Black & Charcoal | #292A2C | Multicolor |
| Classic Indigo | #283F64 | Navy |
| Cream/Gum | #E8DBC3 | Multicolor |
| Dark Brown | #4A3428 | Brown |
| Dark Gray | #4B4F52 | Gray |
| Dark Green | #355442 | Green |
| Deep Navy | #172B4D | Navy |
| Dusty Pink | #D4A5A5 | Pink |
| Dusty Rose | #C89596 | Pink |
| Ice | #DCE8ED | Blue |
| Light Blue | #AFCBE3 | Blue |
| Light Gray | #D2D4D4 | Gray |
| Mocha Taupe | #89786F | Brown |
| Natural | #E6DCCB | Beige |
| Natural Ecru | #E8DFCD | Beige |
| Oatmeal Cream | #DED2B8 | Beige |
| Off White & Sand | #E6DDCE | Multicolor |
| Olive | #737B4C | Green |
| Pure White | #F7F7F4 | White |
| Sage Green | #9AAE98 | Green |
| Vintage Light Blue | #A9BED0 | Blue |
| Warm Ivory | #EFE5D2 | Beige |
| Washed Charcoal | #595B5A | Gray |
| White & Gum | #EAE6DC | Multicolor |
| White & Light Grey | #EAEBE9 | Multicolor |
| White/Cool Grey | #E8EAEB | Multicolor |
| Wine | #6B2D43 | Red |

## Trial backup: Cropped Fine-Knit Crewneck

Product ID `16206436893041`. Category Sweaters in Clothing Tops. Custom Color was option 1, Size option 2. Color values: Soft Heather Gray, Matte Black, Warm Cream, Espresso Brown. Category Color before: Soft Heather Gray, Matte Black, Warm Cream, Espresso Brown. The initial inventory in chat showed only the first two because Shopify collapsed two chips; the complete values were confirmed before any saved product change. Category Color after: Soft Heather Gray, Matte Black, Warm Cream, Espresso Brown. Product Active. All variants: price $39.90, compare-at blank, barcode blank, weight 0.0 lb, published to All channels, Catalogs None. Inventory tracked at Shop location only. Each variant uses the image named `Cropped Fine-Knit Crewneck in <Color>, on-model front view`. Total available: 100 before and after. The direct conversion retained option 1, all four colors, all 16 variant IDs, and every recorded variant field.

| Color | Size | Variant ID | SKU | Shop location available |
|---|---|---:|---|---:|
| Soft Heather Gray | S | 69074736644465 | CFKC-SHG-S | 7 |
| Soft Heather Gray | M | 69074736677233 | CFKC-SHG-M | 6 |
| Soft Heather Gray | L | 69074736710001 | CFKC-SHG-L | 6 |
| Soft Heather Gray | XL | 69074736742769 | CFKC-SHG-XL | 6 |
| Matte Black | S | 69074736775537 | CFKC-MBK-S | 7 |
| Matte Black | M | 69074736808305 | CFKC-MBK-M | 6 |
| Matte Black | L | 69074736841073 | CFKC-MBK-L | 6 |
| Matte Black | XL | 69074736873841 | CFKC-MBK-XL | 6 |
| Warm Cream | S | 69074736906609 | CFKC-WCR-S | 7 |
| Warm Cream | M | 69074736939377 | CFKC-WCR-M | 6 |
| Warm Cream | L | 69074736972145 | CFKC-WCR-L | 6 |
| Warm Cream | XL | 69074737004913 | CFKC-WCR-XL | 6 |
| Espresso Brown | S | 69074737037681 | CFKC-EBR-S | 7 |
| Espresso Brown | M | 69074737070449 | CFKC-EBR-M | 6 |
| Espresso Brown | L | 69074737103217 | CFKC-EBR-L | 6 |
| Espresso Brown | XL | 69074737135985 | CFKC-EBR-XL | 6 |

## Trial backup: Gum-Sole Leather Sneakers

Product ID `16205071384945`. Category Sneakers in Shoes. Custom Color was option 1, Size option 2. Color value: Cream/Gum. Category Color before: Beige. Category Color after: Cream/Gum. Product Active. All variants: price $59.90, compare-at blank, barcode blank, weight 0.0 lb, published to All channels, Catalogs None. Inventory tracked at Shop location only. Each variant uses `Pair view of Gum-Sole Leather Sneakers in Cream/Gum`. Total available: 25 before and after. The direct conversion retained option 1, all five variant IDs, and every recorded variant field.

| Color | Size | Variant ID | SKU | Shop location available |
|---|---|---:|---|---:|
| Cream/Gum | EU 36 | 69069810041201 | GSLS-CRG-36 | 5 |
| Cream/Gum | EU 37 | 69069810073969 | GSLS-CRG-37 | 5 |
| Cream/Gum | EU 38 | 69069810106737 | GSLS-CRG-38 | 5 |
| Cream/Gum | EU 39 | 69069810139505 | GSLS-CRG-39 | 5 |
| Cream/Gum | EU 40 | 69069810172273 | GSLS-CRG-40 | 5 |

## Batch 1 backup: Retro Low-Profile Sneakers

Product ID `16204956172657`. Category Sneakers in Shoes. Custom Color was option 1, Size option 2. Color White/Cool Grey, EU 36–40. Category Color before: White; after: White/Cool Grey. Product Active. Each of the five variants: price $59.90, compare-at blank, barcode blank, weight 0.0 lb, image `Pair view of Retro Low-Profile Sneakers in White/Cool Grey`, Shop location available/on hand 5, My Custom Location and Snow City Warehouse not stocked, sales channels Online Store, Point of Sale, Shop. Total available 25 before and after. Direct conversion retained all five variant IDs. Shopify showed Pure White as a suggestion during editing; after save and reload only White/Cool Grey remained in Category Color.

| Size | Variant ID | SKU | Available |
|---|---:|---|---:|
| EU 36 | 69069397885297 | RLPS-WCG-36 | 5 |
| EU 37 | 69069397918065 | RLPS-WCG-37 | 5 |
| EU 38 | 69069397950833 | RLPS-WCG-38 | 5 |
| EU 39 | 69069397983601 | RLPS-WCG-39 | 5 |
| EU 40 | 69069398016369 | RLPS-WCG-40 | 5 |

## Batch 1 backup: Fitted Smooth Cotton Crew Tee

Product ID `16204929040753`. Category T-Shirts in Clothing Tops. Custom Color was option 1, Size option 2. Colors Navy, White, Black, Gray; sizes S–XL. Category Color before: Navy, White, Black; after: Navy, White, Black, Gray. Product Active. Each of the 16 variants: price $24.90, compare-at blank, barcode blank, weight 0.0 lb, My Custom Location and Snow City Warehouse not stocked, Shop location available/on hand as below, sales channels Online Store, Point of Sale, Shop. Each color group retained its `Fitted Smooth Cotton Crew Tee in <Color>, on-model view` image. Total available 100 before and after. Direct conversion retained variant fields; the pre/post bulk editor snapshots matched for all 16 rows and every displayed field.

| Color | SKU prefix | S | M | L | XL |
|---|---|---:|---:|---:|---:|
| Navy | FSCC-NVY | 7 | 6 | 6 | 6 |
| White | FSCC-WHT | 7 | 6 | 6 | 6 |
| Black | FSCC-BLK | 7 | 6 | 6 | 6 |
| Gray | FSCC-GRY | 7 | 6 | 6 | 6 |

## Batch 1 backup: High-Rise Straight Jeans

Product ID `16204879298929`. Category Jeans in Pants. Custom Color option 1, Size option 2. Dark Gray / S, M, L, XL. Category Color before Gray; after Dark Gray. Active. Each variant price $49.90, compare-at and barcode blank, weight 0.0 lb, image `High-Rise Straight Jeans in Dark Gray, on-model view`, My Custom Location and Snow City Warehouse not stocked, Shop location available/on hand 7, 6, 6, 6 respectively, published to Online Store, Point of Sale, Shop. SKUs `HRSJ-DGY-S`, `HRSJ-DGY-M`, `HRSJ-DGY-L`, `HRSJ-DGY-XL`. Four bulk-editor rows matched before and after; total available 25.

## Batch 1 backup: Suede-Toe Minimalist Sneakers

Product ID `16204852101489`. Category Sneakers in Shoes. Custom Color option 1, Size option 2. Colors White & Light Grey, Off White & Sand, Black & Charcoal, White & Gum; EU 36–41. Category Color before White, Beige; after exactly the four option colors. Active. Each variant price $59.90, compare-at and barcode blank, weight 0.0 lb, group image `Suede-Toe Minimalist Sneakers in <Color>, pair hero`, My Custom Location and Snow City Warehouse not stocked, Shop location available/on hand as below, published to Online Store, Point of Sale, Shop. SKU prefixes `STMS-WLG`, `STMS-OWS`, `STMS-BCC`, `STMS-WGM` in color order, then `-36` through `-41`. All 24 bulk-editor rows matched before and after, including every location and channel; total available 100.

| Color | EU 36 | EU 37 | EU 38 | EU 39 | EU 40 | EU 41 |
|---|---:|---:|---:|---:|---:|---:|
| White & Light Grey | 4 | 4 | 5 | 4 | 4 | 4 |
| Off White & Sand | 4 | 4 | 5 | 4 | 4 | 4 |
| Black & Charcoal | 4 | 4 | 5 | 4 | 4 | 4 |
| White & Gum | 4 | 4 | 5 | 4 | 4 | 4 |

## Batch 1 backup: Cropped Lightweight Zip Bomber

Product ID `16204827558257`. Category Bomber Jackets in Coats & Jackets. Custom Color option 1, Size option 2. Colors Sage Green, Black, Beige, Off White; sizes S–XL. Category Color before Green, Black, Beige, White; after exactly the four option colors. Active. Each variant price $59.90, compare-at and barcode blank, weight 0.0 lb, image `Cropped Lightweight Zip Bomber in <Color>, on-model view`, My Custom Location and Snow City Warehouse not stocked, Shop location available/on hand as below, published to Online Store, Point of Sale, Shop. SKU prefixes `CLZB-SGR`, `CLZB-BLK`, `CLZB-BEI`, `CLZB-OFW` in color order, then size suffix. All 16 bulk-editor rows matched before and after; total available 100.

| Color | S | M | L | XL |
|---|---:|---:|---:|---:|
| Sage Green | 7 | 6 | 6 | 6 |
| Black | 7 | 6 | 6 | 6 |
| Beige | 7 | 6 | 6 | 6 |
| Off White | 7 | 6 | 6 | 6 |

## Batch 1 backup: High-Waist Wide Cotton Trousers

Product ID `16204807864689`. Category Trousers in Pants. Custom Color option 1, Size option 2. Colors Warm Ecru, Matte Black, Soft Khaki, Sage Olive; sizes S–XL. Category Color before Warm Cream, Matte Black, Soft Khaki, Sage Olive; after exactly the four option colors. Active. Each variant price $49.90, compare-at and barcode blank, weight 0.0 lb, image `High-Waist Wide Cotton Trousers in <Color>, on-model view`, My Custom Location and Snow City Warehouse not stocked, Shop location available/on hand as below, published to Online Store, Point of Sale, Shop. SKU prefixes `HWWCT-WEC`, `HWWCT-MBK`, `HWWCT-SKH`, `HWWCT-SOL` in color order, then size suffix. All 16 bulk-editor rows matched before and after, including every location and channel; total available 100.

| Color | S | M | L | XL |
|---|---:|---:|---:|---:|
| Warm Ecru | 7 | 6 | 6 | 6 |
| Matte Black | 7 | 6 | 6 | 6 |
| Soft Khaki | 7 | 6 | 6 | 6 |
| Sage Olive | 7 | 6 | 6 | 6 |
