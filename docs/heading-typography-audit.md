# Store locator heading typography — 2026-12-08

## Scope

The requested font cleanup applies only to the Store locator section. The reference screenshot shows `.store-locator__name` overriding the shared `h3` typography from `assets/critical.css`.

## Changes

- Removed `font-size`, `font-weight`, `line-height`, and `letter-spacing` from `.store-locator__name` in `assets/section-store-locator.css`.
- Removed the list layout's separate `font-size` for `.store-locator__name`.
- Kept its margin and word wrapping so the card layout still handles long store names.
- Kept all other Store locator text styles, including region, labels, descriptions, addresses, and buttons.
- Restored local heading typography outside Store locator after the scope was narrowed. The two collection card title classes remain locally styled.

Most outside-section declarations were restored from a saved theme export or local file history. The older exact values for Editorial media duo, Editorial split, Editorial statement, FAQ group title, Map overlay heading, and Policy overview heading were unavailable; their removed declarations were reconstructed from the theme's heading tokens and nearby styles. Those six section styles need visual comparison against a pre-change screenshot or backup if exact pixel parity is required.

## Rules and verification

`THEME_STORE_RULES.md` sections 8, 12, and 15 require consistent RTE headings, visually distinct h1–h6, and fonts from the theme font picker. The Store locator name now inherits the shared h3 scale and heading font picker values.

`shopify theme check` passed with 137 files inspected and zero offenses. The Store locator has not been visually checked on a development store, mobile viewport, or theme editor. Long names may wrap differently because the shared h3 size is larger than the former local card size.
