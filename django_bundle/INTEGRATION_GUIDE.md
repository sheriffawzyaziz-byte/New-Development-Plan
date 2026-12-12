# TallyBox — Django + Bootstrap 5 Integration Guide

حزمة ملفات التصميم والقوالب الجاهزة للدمج المباشر في مستودع **`sheriffawzyaziz-byte/TallyBox-APP`** (Django + PostgreSQL + Bootstrap 5.3).

## 1. Folder Placement / أماكن وضع الملفات

```text
TallyBox-APP/
├── static/
│   ├── css/
│   │   ├── tallybox-tokens.css       # Dual-theme tokens (Light/Dark) + BS 5.3 variables
│   │   └── tallybox-bootstrap5.css   # App shell, POS grid, KDS cards, 80mm thermal print
│   └── js/
│       └── tallybox-shell.js         # Theme toggle, sidebar collapse, CSRF JSON helper
└── templates/
    ├── base.html                     # Master layout (auto LTR/RTL Bootstrap CSS switch)
    ├── partials/
    │   ├── _sidebar.html             # Collapsible sidebar + Mobile Offcanvas drawer
    │   └── _topbar.html              # Single-row operational bar (branch, lang, theme, POS CTA)
    ├── dashboard/index.html          # KPI cards, date-range filter, CSV export, recent sales
    ├── pos/terminal.html             # Split POS catalog + sticky ticket summary
    ├── orders/kds_board.html         # Station-filtered KDS tickets & bump buttons
    ├── finance/till_reports.html     # 3-tab Till Drawer + Returns/Voids + Discounts audit
    └── receipts/thermal_80mm.html    # 80mm print-ready receipt & proforma check
```

## 2. Django `settings.py` Requirements

1. Confirm `django.middleware.locale.LocaleMiddleware` is enabled so `{% get_current_language_bidi %}` swaps `bootstrap.min.css` and `bootstrap.rtl.min.css` automatically for Arabic (`ar`).
2. Confirm `path("i18n/", include("django.conf.urls.i18n"))` is mounted in your root `urls.py` for the `set_language` form in `_topbar.html`.
3. Provide a lightweight **context processor** (e.g. `core/context_processors.py`) returning:
   - `branches` & `active_branch`
   - `open_orders_count`
   - `low_stock_count`
   - `active_nav` (one of: `'dashboard'`, `'pos'`, `'tables'`, `'orders'`, `'menu'`, `'finance'`, `'inventory'`)

## 3. URL Name Mapping

Update `{% url '...' %}` in `_sidebar.html`, `_topbar.html`, and module templates if your `TallyBox-APP` `urls.py` uses app namespaces (for example `pos:terminal` or `finance:till_reports`).

## 4. Verification Checklist After Merging

- Switch between Dark and Light mode via topbar button (persists in `localStorage['store-theme']`).
- Switch language between `EN` and `عربي` and verify RTL sidebar alignment and `tabular-nums` alignment.
- Test 80mm thermal receipt printing via `templates/receipts/thermal_80mm.html`.
