export type DjangoBundleGroup = 'static' | 'layout' | 'pages' | 'docs';

export interface DjangoBundleFile {
  id: string;
  path: string;
  group: DjangoBundleGroup;
  language: 'css' | 'js' | 'html' | 'markdown';
  title: string;
  titleAr: string;
  summary: string;
  summaryAr: string;
  content: string;
}

const TOKENS_CSS = `/* ==========================================================================
   TallyBox — Design Tokens & Bootstrap 5.3 Theme Bridge
   Drop into: static/css/tallybox-tokens.css
   Supports: Light Mode (:root), Dark Mode ([data-bs-theme="dark"]), EN/AR RTL
   ========================================================================== */

:root,
[data-bs-theme="light"] {
  color-scheme: light;
  --tb-bg: #F5F7F6;
  --tb-s1: #FFFFFF;
  --tb-s2: #EBF0ED;
  --tb-ln: #D8E2DC;
  --tb-tx: #0E1715;
  --tb-mu: #52635D;
  --tb-ac: #059669;
  --tb-ac-hover: #047857;
  --tb-ac-contrast: #FFFFFF;
  --tb-pos: #059669;
  --tb-wn: #D97706;
  --tb-ng: #DC2626;
  --tb-font-sans: "Plus Jakarta Sans", "Cairo", system-ui, -apple-system, sans-serif;
  --tb-font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;

  /* Bootstrap 5.3 variable mappings */
  --bs-body-bg: var(--tb-bg);
  --bs-body-color: var(--tb-tx);
  --bs-body-font-family: var(--tb-font-sans);
  --bs-secondary-color: var(--tb-mu);
  --bs-tertiary-bg: var(--tb-s2);
  --bs-border-color: var(--tb-ln);
  --bs-border-color-translucent: rgba(14, 23, 21, 0.1);
  --bs-primary: #059669;
  --bs-primary-rgb: 5, 150, 105;
  --bs-success: #059669;
  --bs-warning: #D97706;
  --bs-danger: #DC2626;
  --bs-card-bg: var(--tb-s1);
  --bs-card-border-color: var(--tb-ln);
  --bs-modal-bg: var(--tb-s1);
  --bs-dropdown-bg: var(--tb-s1);
  --bs-table-bg: transparent;
  --bs-table-color: var(--tb-tx);
  --bs-table-border-color: var(--tb-ln);
  --bs-focus-ring-color: rgba(5, 150, 105, 0.25);
}

.dark,
[data-bs-theme="dark"] {
  color-scheme: dark;
  --tb-bg: #0B1215;
  --tb-s1: #111A1E;
  --tb-s2: #172328;
  --tb-ln: #23333A;
  --tb-tx: #EEF4F2;
  --tb-mu: #8EA19B;
  --tb-ac: #10B981;
  --bs-primary: #10B981;
  --bs-primary-rgb: 16, 185, 129;
  --tb-ac-hover: #34D399;
  --tb-ac-contrast: #062118;
  --tb-pos: #34D399;
  --tb-wn: #FBBF24;
  --tb-ng: #FB7185;

  --bs-body-bg: var(--tb-bg);
  --bs-body-color: var(--tb-tx);
  --bs-secondary-color: var(--tb-mu);
  --bs-tertiary-bg: var(--tb-s2);
  --bs-border-color: var(--tb-ln);
  --bs-border-color-translucent: rgba(238, 244, 242, 0.12);
  --bs-card-bg: var(--tb-s1);
  --bs-card-border-color: var(--tb-ln);
  --bs-modal-bg: var(--tb-s1);
  --bs-dropdown-bg: var(--tb-s1);
  --bs-table-bg: transparent;
  --bs-table-color: var(--tb-tx);
  --bs-table-border-color: var(--tb-ln);
}

html,
body {
  background-color: var(--tb-bg);
  color: var(--tb-tx);
  font-family: var(--tb-font-sans);
  -webkit-font-smoothing: antialiased;
}

h1, h2, h3, h4 {
  text-wrap: balance;
  letter-spacing: -0.015em;
}

.tabular-nums,
.font-mono-num {
  font-variant-numeric: tabular-nums;
}

.font-mono-num {
  font-family: var(--tb-font-mono);
}

:focus-visible {
  outline: 2px solid var(--tb-ac);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
`;

const BOOTSTRAP5_LAYOUT_CSS = `/* ==========================================================================
   TallyBox — Bootstrap 5 Hospitality App Shell & Modules
   Drop into: static/css/tallybox-bootstrap5.css
   Uses CSS logical properties so LTR (EN) & RTL (AR) mirror automatically.
   ========================================================================== */

.tb-app-shell {
  display: flex;
  min-height: 100vh;
  background-color: var(--tb-bg);
  color: var(--tb-tx);
}

/* ---------- Collapsible Sidebar (248px -> 74px) ---------- */
.tb-sidebar {
  width: 248px;
  flex-shrink: 0;
  background-color: var(--tb-s1);
  border-inline-end: 1px solid var(--tb-ln);
  display: flex;
  flex-direction: column;
  transition: width 180ms cubic-bezier(0.16, 1, 0.3, 1);
}

.tb-sidebar.is-collapsed {
  width: 74px;
}

.tb-sidebar.is-collapsed .tb-nav-label,
.tb-sidebar.is-collapsed .tb-nav-group-title,
.tb-sidebar.is-collapsed .tb-brand-wordmark,
.tb-sidebar.is-collapsed .tb-cashier-meta,
.tb-sidebar.is-collapsed .tb-nav-count {
  display: none !important;
}

.tb-sidebar-header {
  height: 60px;
  padding-inline: 1rem;
  border-bottom: 1px solid var(--tb-ln);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tb-brand-mark {
  width: 36px;
  height: 36px;
  border-radius: 0.75rem;
  background-color: var(--tb-ac);
  color: var(--tb-ac-contrast);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  flex-shrink: 0;
}

.tb-nav-group-title {
  font-size: 0.6875rem;
  font-weight: 600;
  color: var(--tb-mu);
  padding: 0 0.75rem 0.35rem;
}

.tb-nav-link {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 44px;
  padding: 0.5rem 0.75rem;
  border-radius: 0.75rem;
  color: var(--tb-mu);
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  transition: background-color 150ms ease, color 150ms ease;
}

.tb-nav-link:hover {
  background-color: var(--tb-s2);
  color: var(--tb-tx);
}

.tb-nav-link.active {
  background-color: color-mix(in srgb, var(--tb-ac) 14%, transparent);
  color: var(--tb-ac);
  font-weight: 600;
}

/* ---------- Sticky Top Operational Bar ---------- */
.tb-topbar {
  position: sticky;
  top: 0;
  z-index: 1020;
  height: 60px;
  background-color: color-mix(in srgb, var(--tb-s1) 94%, transparent);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--tb-ln);
  padding-inline: 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.tb-btn-primary {
  background-color: var(--tb-ac);
  border-color: var(--tb-ac);
  color: var(--tb-ac-contrast);
  font-weight: 600;
  min-height: 38px;
  white-space: nowrap;
}

.tb-btn-primary:hover,
.tb-btn-primary:focus-visible {
  background-color: var(--tb-ac-hover);
  border-color: var(--tb-ac-hover);
  color: var(--tb-ac-contrast);
}

/* ---------- Hairline Single-Elevation Surfaces ---------- */
.tb-surface {
  background-color: var(--tb-s1);
  border: 1px solid var(--tb-ln);
  border-radius: 1rem;
}

.tb-surface-muted {
  background-color: var(--tb-s2);
  border: 1px solid var(--tb-ln);
  border-radius: 0.75rem;
}

.tb-kpi-value {
  font-family: var(--tb-font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.2;
}

/* ---------- POS Split Workspace ---------- */
.tb-pos-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 390px;
  gap: 1.25rem;
  align-items: start;
}

.tb-pos-item-card {
  background-color: var(--tb-s1);
  border: 1px solid var(--tb-ln);
  border-radius: 0.875rem;
  padding: 0.875rem;
  cursor: pointer;
  transition: border-color 150ms ease, transform 150ms ease;
}

.tb-pos-item-card:hover {
  border-color: var(--tb-ac);
  transform: translateY(-1px);
}

/* ---------- KDS Kitchen Display Board ---------- */
.tb-kds-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 1rem;
}

.tb-kds-ticket {
  background-color: var(--tb-s1);
  border: 1px solid var(--tb-ln);
  border-radius: 1rem;
  display: flex;
  flex-direction: column;
}

.tb-kds-ticket-urgent {
  border-color: var(--tb-wn);
}

/* ---------- Mobile Bottom Nav (<= 15% height) ---------- */
.tb-mobile-nav {
  height: 64px;
  background-color: color-mix(in srgb, var(--tb-s1) 96%, transparent);
  backdrop-filter: blur(10px);
  border-top: 1px solid var(--tb-ln);
  z-index: 1030;
}

@media (max-width: 991.98px) {
  .tb-pos-grid {
    grid-template-columns: 1fr;
  }
  .tb-main-canvas {
    padding-bottom: 5.5rem !important;
  }
}

/* ---------- 80mm Thermal Receipt Print Media ---------- */
.tb-thermal-paper {
  width: 302px;
  max-width: 100%;
  margin-inline: auto;
  background: #ffffff;
  color: #111827;
  font-family: var(--tb-font-mono);
  font-size: 12px;
  padding: 14px;
  border: 1px dashed #cbd5e1;
}

@media print {
  body * {
    visibility: hidden !important;
  }
  .tb-thermal-paper,
  .tb-thermal-paper * {
    visibility: visible !important;
  }
  .tb-thermal-paper {
    position: fixed;
    inset-inline-start: 0;
    top: 0;
    width: 80mm;
    border: none;
    padding: 4mm;
  }
}
`;

const SHELL_JS = `/* ==========================================================================
   TallyBox — Client Shell Helpers for Django + Bootstrap 5
   Drop into: static/js/tallybox-shell.js
   ========================================================================== */
(() => {
  const THEME_KEY = 'store-theme';
  const SIDEBAR_KEY = 'tallybox-sidebar-collapsed';

  function applyTheme(theme) {
    const resolved = theme === 'light' ? 'light' : 'dark';
    const root = document.documentElement;
    root.setAttribute('data-bs-theme', resolved);
    root.classList.toggle('dark', resolved === 'dark');
    try {
      localStorage.setItem(THEME_KEY, resolved);
    } catch (_) {}
  }

  function initThemeToggle() {
    const saved = (() => {
      try { return localStorage.getItem(THEME_KEY); } catch (_) { return null; }
    })();
    applyTheme(saved || 'dark');

    document.querySelectorAll('[data-tb-toggle-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-bs-theme') || 'dark';
        applyTheme(current === 'dark' ? 'light' : 'dark');
      });
    });
  }

  function initSidebarCollapse() {
    const sidebar = document.getElementById('tb-desktop-sidebar');
    if (!sidebar) return;
    try {
      if (localStorage.getItem(SIDEBAR_KEY) === '1') {
        sidebar.classList.add('is-collapsed');
      }
    } catch (_) {}

    document.querySelectorAll('[data-tb-toggle-sidebar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const collapsed = sidebar.classList.toggle('is-collapsed');
        try {
          localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0');
        } catch (_) {}
      });
    });
  }

  function getCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    if (meta && meta.content) return meta.content;
    const match = document.cookie.match(/(?:^|;\\s*)csrftoken=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
  }

  window.TallyBox = {
    getCsrfToken,
    async postJson(url, payload) {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': getCsrfToken(),
        },
        body: JSON.stringify(payload || {}),
      });
      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || 'Request failed');
      }
      return res.json();
    },
    printReceipt() {
      window.print();
    },
  };

  document.addEventListener('DOMContentLoaded', () => {
    initThemeToggle();
    initSidebarCollapse();
  });
})();
`;

const BASE_HTML = `{% load static i18n %}
{% get_current_language as LANGUAGE_CODE %}
{% get_current_language_bidi as LANGUAGE_BIDI %}
<!doctype html>
<html lang="{{ LANGUAGE_CODE|default:'en' }}" dir="{% if LANGUAGE_BIDI %}rtl{% else %}ltr{% endif %}" data-bs-theme="dark" class="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="csrf-token" content="{{ csrf_token }}">
  <title>{% block title %}TallyBox — Hospitality Operations{% endblock %}</title>

  <!-- Fonts: Plus Jakarta Sans + Cairo (Arabic) + JetBrains Mono -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">

  <!-- Bootstrap 5.3 CSS (switches automatically between LTR and RTL) -->
  {% if LANGUAGE_BIDI %}
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.rtl.min.css">
  {% else %}
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css">
  {% endif %}
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">

  <!-- TallyBox Design Tokens & Layout Styles -->
  <link rel="stylesheet" href="{% static 'css/tallybox-tokens.css' %}">
  <link rel="stylesheet" href="{% static 'css/tallybox-bootstrap5.css' %}">
  {% block extra_css %}{% endblock %}

  <!-- Prevent Light/Dark Flash Before First Paint -->
  <script>
    (() => {
      try {
        const t = localStorage.getItem('store-theme') === 'light' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-bs-theme', t);
        document.documentElement.classList.toggle('dark', t === 'dark');
      } catch (_) {}
    })();
  </script>
</head>
<body>
  <div class="tb-app-shell">
    {% include 'partials/_sidebar.html' %}

    <div class="flex-grow-1 min-w-0 d-flex flex-column">
      {% include 'partials/_topbar.html' %}

      <main class="tb-main-canvas flex-grow-1 p-3 p-lg-4 container-fluid" style="max-width: 1600px;">
        {% if messages %}
          <div class="mb-3 d-flex flex-column gap-2" aria-live="polite">
            {% for message in messages %}
              <div class="alert alert-{{ message.tags|default:'info' }} alert-dismissible fade show mb-0 border" role="alert">
                {{ message }}
                <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="{% trans 'Close' %}"></button>
              </div>
            {% endfor %}
          </div>
        {% endif %}

        {% block content %}{% endblock %}
      </main>
    </div>
  </div>

  <!-- Mobile Bottom Navigation -->
  <nav class="tb-mobile-nav d-lg-none fixed-bottom d-grid" style="grid-template-columns: repeat(4, 1fr);" aria-label="{% trans 'Mobile navigation' %}">
    <a href="{% url 'dashboard' %}" class="d-flex flex-column align-items-center justify-content-center text-decoration-none small {% if active_nav == 'dashboard' %}text-success fw-semibold{% else %}text-body-secondary{% endif %}">
      <i class="bi bi-speedometer2 fs-5"></i>
      <span>{% trans "Dashboard" %}</span>
    </a>
    <a href="{% url 'pos_terminal' %}" class="d-flex flex-column align-items-center justify-content-center text-decoration-none small {% if active_nav == 'pos' %}text-success fw-semibold{% else %}text-body-secondary{% endif %}">
      <i class="bi bi-bag-check fs-5"></i>
      <span>{% trans "POS" %}</span>
    </a>
    <a href="{% url 'tables_floor' %}" class="d-flex flex-column align-items-center justify-content-center text-decoration-none small {% if active_nav == 'tables' %}text-success fw-semibold{% else %}text-body-secondary{% endif %}">
      <i class="bi bi-grid-1x2 fs-5"></i>
      <span>{% trans "Tables" %}</span>
    </a>
    <a href="{% url 'orders_kds' %}" class="d-flex flex-column align-items-center justify-content-center text-decoration-none small {% if active_nav == 'orders' %}text-success fw-semibold{% else %}text-body-secondary{% endif %}">
      <i class="bi bi-receipt fs-5"></i>
      <span>{% trans "Orders" %}</span>
    </a>
  </nav>

  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
  <script src="{% static 'js/tallybox-shell.js' %}"></script>
  {% block extra_js %}{% endblock %}
</body>
</html>
`;

const SIDEBAR_HTML = `{% load i18n %}
<!-- Desktop Collapsible Sidebar -->
<aside id="tb-desktop-sidebar" class="tb-sidebar d-none d-lg-flex" aria-label="{% trans 'Primary Navigation' %}">
  <div class="tb-sidebar-header">
    <a href="{% url 'dashboard' %}" class="d-flex align-items-center gap-2 text-decoration-none text-body min-w-0">
      <span class="tb-brand-mark">TB</span>
      <span class="tb-brand-wordmark fw-bold fs-6 text-nowrap">TallyBox</span>
    </a>
    <button type="button" class="btn btn-sm btn-link text-body-secondary p-1" data-tb-toggle-sidebar aria-label="{% trans 'Toggle sidebar' %}">
      <i class="bi bi-layout-sidebar-inset"></i>
    </button>
  </div>

  <nav class="flex-grow-1 overflow-auto p-3 d-flex flex-column gap-4">
    <div>
      <div class="tb-nav-group-title">{% trans "Front of House" %}</div>
      <div class="d-flex flex-column gap-1">
        <a href="{% url 'dashboard' %}" class="tb-nav-link {% if active_nav == 'dashboard' %}active{% endif %}">
          <i class="bi bi-speedometer2"></i>
          <span class="tb-nav-label flex-grow-1">{% trans "Dashboard" %}</span>
        </a>
        <a href="{% url 'pos_terminal' %}" class="tb-nav-link {% if active_nav == 'pos' %}active{% endif %}">
          <i class="bi bi-bag-check"></i>
          <span class="tb-nav-label flex-grow-1">{% trans "Point of Sale" %}</span>
        </a>
        <a href="{% url 'tables_floor' %}" class="tb-nav-link {% if active_nav == 'tables' %}active{% endif %}">
          <i class="bi bi-grid-1x2"></i>
          <span class="tb-nav-label flex-grow-1">{% trans "Tables & Floor" %}</span>
        </a>
        <a href="{% url 'orders_kds' %}" class="tb-nav-link {% if active_nav == 'orders' %}active{% endif %}">
          <i class="bi bi-clipboard2-check"></i>
          <span class="tb-nav-label flex-grow-1">{% trans "Orders & KDS" %}</span>
          {% if open_orders_count %}
            <span class="tb-nav-count badge text-bg-secondary font-mono-num">{{ open_orders_count }}</span>
          {% endif %}
        </a>
      </div>
    </div>

    <div class="pt-3 border-top">
      <div class="tb-nav-group-title">{% trans "Back of House" %}</div>
      <div class="d-flex flex-column gap-1">
        <a href="{% url 'menu_studio' %}" class="tb-nav-link {% if active_nav == 'menu' %}active{% endif %}">
          <i class="bi bi-cup-hot"></i>
          <span class="tb-nav-label flex-grow-1">{% trans "Menu & Studio" %}</span>
        </a>
        <a href="{% url 'till_reports' %}" class="tb-nav-link {% if active_nav == 'finance' %}active{% endif %}">
          <i class="bi bi-bank"></i>
          <span class="tb-nav-label flex-grow-1">{% trans "Till & Finance" %}</span>
        </a>
        <a href="{% url 'inventory_supply' %}" class="tb-nav-link {% if active_nav == 'inventory' %}active{% endif %}">
          <i class="bi bi-boxes"></i>
          <span class="tb-nav-label flex-grow-1">{% trans "Inventory & Supply" %}</span>
          {% if low_stock_count %}
            <span class="tb-nav-count badge text-bg-danger font-mono-num">{{ low_stock_count }}</span>
          {% endif %}
        </a>
      </div>
    </div>
  </nav>

  <div class="p-3 border-top">
    <div class="d-flex align-items-center gap-2">
      <span class="rounded-3 d-inline-flex align-items-center justify-content-center fw-bold small bg-body-tertiary" style="width: 34px; height: 34px; flex-shrink: 0;">
        {{ request.user.get_full_name|default:request.user.username|slice:":2"|upper }}
      </span>
      <div class="tb-cashier-meta min-w-0">
        <div class="small fw-semibold text-truncate">{{ request.user.get_full_name|default:request.user.username }}</div>
        <div class="text-body-secondary" style="font-size: 11px;">{{ active_branch.name|default:"Main Branch" }}</div>
      </div>
    </div>
  </div>
</aside>

<!-- Mobile Offcanvas Drawer -->
<div class="offcanvas offcanvas-start" tabindex="-1" id="tbMobileDrawer" aria-labelledby="tbMobileDrawerLabel">
  <div class="offcanvas-header border-bottom">
    <h5 class="offcanvas-title fw-bold" id="tbMobileDrawerLabel">TallyBox</h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="{% trans 'Close' %}"></button>
  </div>
  <div class="offcanvas-body d-flex flex-column gap-2">
    <a href="{% url 'dashboard' %}" class="tb-nav-link">{% trans "Dashboard" %}</a>
    <a href="{% url 'pos_terminal' %}" class="tb-nav-link">{% trans "Point of Sale" %}</a>
    <a href="{% url 'tables_floor' %}" class="tb-nav-link">{% trans "Tables & Floor" %}</a>
    <a href="{% url 'orders_kds' %}" class="tb-nav-link">{% trans "Orders & KDS" %}</a>
    <hr>
    <a href="{% url 'menu_studio' %}" class="tb-nav-link">{% trans "Menu & Studio" %}</a>
    <a href="{% url 'till_reports' %}" class="tb-nav-link">{% trans "Till & Finance" %}</a>
    <a href="{% url 'inventory_supply' %}" class="tb-nav-link">{% trans "Inventory & Supply" %}</a>
  </div>
</div>
`;

const TOPBAR_HTML = `{% load i18n %}
{% get_current_language as LANGUAGE_CODE %}
<header class="tb-topbar">
  <!-- Zone 1: Mobile Menu Trigger + Active Branch Selector -->
  <div class="d-flex align-items-center gap-2 min-w-0">
    <button type="button" class="btn btn-sm btn-outline-secondary d-lg-none" data-bs-toggle="offcanvas" data-bs-target="#tbMobileDrawer" aria-label="{% trans 'Open menu' %}">
      <i class="bi bi-list"></i>
    </button>
    <span class="fw-bold d-lg-none text-nowrap">TallyBox</span>

    <form method="get" action="" class="d-none d-sm-flex align-items-center gap-2">
      <i class="bi bi-building text-body-secondary"></i>
      <select name="branch" onchange="this.form.submit()" class="form-select form-select-sm" aria-label="{% trans 'Branch scope' %}">
        {% for branch in branches %}
          <option value="{{ branch.id }}" {% if branch.id == active_branch.id %}selected{% endif %}>
            {{ branch.name }}
          </option>
        {% empty %}
          <option selected>{{ active_branch.name|default:"Zamalek Flagship" }}</option>
        {% endfor %}
      </select>
    </form>
  </div>

  <!-- Zone 2: Utility Controls + Single Primary CTA -->
  <div class="d-flex align-items-center gap-2 flex-shrink-0">
    <form action="{% url 'set_language' %}" method="post" class="m-0">
      {% csrf_token %}
      <input name="next" type="hidden" value="{{ request.get_full_path }}">
      <input name="language" type="hidden" value="{% if LANGUAGE_CODE == 'ar' %}en{% else %}ar{% endif %}">
      <button type="submit" class="btn btn-sm btn-outline-secondary fw-semibold text-nowrap" style="min-height: 38px;">
        {% if LANGUAGE_CODE == 'ar' %}EN{% else %}عربي{% endif %}
      </button>
    </form>

    <button type="button" class="btn btn-sm btn-outline-secondary d-inline-flex align-items-center justify-content-center" style="width: 38px; height: 38px;" data-tb-toggle-theme aria-label="{% trans 'Toggle theme' %}">
      <i class="bi bi-circle-half"></i>
    </button>

    <a href="{% url 'pos_terminal' %}" class="btn btn-sm tb-btn-primary d-inline-flex align-items-center px-3 text-nowrap">
      {% trans "Open POS" %}
    </a>
  </div>
</header>
`;

const DASHBOARD_HTML = `{% extends 'base.html' %}
{% load i18n %}

{% block title %}TallyBox — {% trans "Dashboard" %}{% endblock %}

{% block content %}
<div class="d-flex flex-column gap-4">
  <!-- Header & Date Range Filter Bar -->
  <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
    <div>
      <h1 class="h4 fw-bold mb-1">{% trans "Operations Overview" %}</h1>
      <div class="small text-body-secondary">
        {{ active_branch.name|default:"All Branches" }} · {% trans "Business day open" %} · {{ date_from }} → {{ date_to }}
      </div>
    </div>

    <form method="get" class="d-flex flex-wrap align-items-center gap-2">
      <div class="btn-group btn-group-sm" role="group" aria-label="{% trans 'Date Presets' %}">
        <a href="?preset=today" class="btn {% if preset == 'today' %}btn-success{% else %}btn-outline-secondary{% endif %} text-nowrap">{% trans "Today" %}</a>
        <a href="?preset=7d" class="btn {% if preset == '7d' %}btn-success{% else %}btn-outline-secondary{% endif %} text-nowrap">{% trans "7 Days" %}</a>
        <a href="?preset=all" class="btn {% if preset == 'all' %}btn-success{% else %}btn-outline-secondary{% endif %} text-nowrap">{% trans "All" %}</a>
      </div>

      <input type="date" name="from" value="{{ date_from }}" class="form-control form-control-sm font-mono-num" style="width: auto;" aria-label="{% trans 'From date' %}">
      <input type="date" name="to" value="{{ date_to }}" class="form-control form-control-sm font-mono-num" style="width: auto;" aria-label="{% trans 'To date' %}">
      <button type="submit" class="btn btn-sm btn-outline-secondary text-nowrap">{% trans "Apply" %}</button>
      <a href="?from={{ date_from }}&to={{ date_to }}&export=csv" class="btn btn-sm btn-outline-secondary text-nowrap">
        <i class="bi bi-download me-1"></i> {% trans "Export CSV" %}
      </a>
    </form>
  </div>

  <!-- Primary KPI Grid -->
  <div class="row g-3">
    <div class="col-12 col-sm-6 col-xl-3">
      <div class="tb-surface p-3 h-100">
        <div class="small text-body-secondary mb-2">{% trans "Net sales" %}</div>
        <div class="tb-kpi-value text-success" dir="ltr">{{ metrics.net_sales|floatformat:2 }} EGP</div>
        <div class="small text-body-secondary mt-1">{{ metrics.orders_count }} {% trans "paid orders" %}</div>
      </div>
    </div>
    <div class="col-12 col-sm-6 col-xl-3">
      <div class="tb-surface p-3 h-100">
        <div class="small text-body-secondary mb-2">{% trans "Average check" %}</div>
        <div class="tb-kpi-value" dir="ltr">{{ metrics.average_check|floatformat:2 }} EGP</div>
        <div class="small text-body-secondary mt-1">{% trans "Net sales ÷ paid orders" %}</div>
      </div>
    </div>
    <div class="col-12 col-sm-6 col-xl-3">
      <div class="tb-surface p-3 h-100">
        <div class="small text-body-secondary mb-2">{% trans "Voided items (pre-tax)" %}</div>
        <div class="tb-kpi-value text-danger" dir="ltr">{{ metrics.voided_total|floatformat:2 }} EGP</div>
        <div class="small text-body-secondary mt-1">{% trans "Audited cancellations" %}</div>
      </div>
    </div>
    <div class="col-12 col-sm-6 col-xl-3">
      <div class="tb-surface p-3 h-100">
        <div class="small text-body-secondary mb-2">{% trans "Open operations" %}</div>
        <div class="tb-kpi-value">{{ metrics.open_orders_count }}</div>
        <div class="small text-body-secondary mt-1">{{ metrics.active_tables_count }} {% trans "active tables" %}</div>
      </div>
    </div>
  </div>

  <!-- Recent Settled Orders & Payment Mix -->
  <div class="row g-3">
    <div class="col-12 col-xl-8">
      <div class="tb-surface p-3">
        <div class="d-flex align-items-center justify-content-between mb-3">
          <h2 class="h6 fw-bold mb-0">{% trans "Recent sales" %}</h2>
          <a href="{% url 'orders_kds' %}" class="small text-decoration-none">{% trans "View all orders" %}</a>
        </div>
        <div class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead>
              <tr class="text-body-secondary small">
                <th>{% trans "Order" %}</th>
                <th>{% trans "Channel" %}</th>
                <th>{% trans "Waiter" %}</th>
                <th class="text-end">{% trans "Total" %}</th>
              </tr>
            </thead>
            <tbody>
              {% for order in recent_orders %}
                <tr>
                  <td class="font-mono-num fw-semibold">{{ order.order_number }}</td>
                  <td class="small">{{ order.get_order_type_display }}</td>
                  <td class="small">{{ order.waiter_name }}</td>
                  <td class="text-end font-mono-num fw-semibold" dir="ltr">{{ order.total_amount|floatformat:2 }} EGP</td>
                </tr>
              {% empty %}
                <tr>
                  <td colspan="4" class="text-center text-body-secondary py-4">{% trans "No paid orders in this date range." %}</td>
                </tr>
              {% endfor %}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="col-12 col-xl-4">
      <div class="tb-surface p-3 h-100">
        <h2 class="h6 fw-bold mb-3">{% trans "Payment breakdown" %}</h2>
        <div class="d-flex flex-column gap-3">
          {% for pm in payment_mix %}
            <div>
              <div class="d-flex justify-content-between small mb-1">
                <span>{{ pm.label }}</span>
                <span class="font-mono-num fw-semibold" dir="ltr">{{ pm.amount|floatformat:2 }} EGP</span>
              </div>
              <div class="progress" style="height: 6px;">
                <div class="progress-bar bg-success" style="width: {{ pm.share_pct }}%"></div>
              </div>
            </div>
          {% empty %}
            <div class="small text-body-secondary">{% trans "No tender records yet." %}</div>
          {% endfor %}
        </div>
      </div>
    </div>
  </div>
</div>
{% endblock %}
`;

const POS_TERMINAL_HTML = `{% extends 'base.html' %}
{% load i18n %}

{% block title %}TallyBox — {% trans "Point of Sale" %}{% endblock %}

{% block content %}
<div class="tb-pos-grid">
  <!-- Left: Category Filter & Menu Catalog -->
  <section class="d-flex flex-column gap-3">
    <div class="tb-surface p-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
      <div class="btn-group btn-group-sm" role="group" aria-label="{% trans 'Order type' %}">
        <button type="button" class="btn btn-success active" data-order-type="dine_in">{% trans "Dine in" %}</button>
        <button type="button" class="btn btn-outline-secondary" data-order-type="takeaway">{% trans "Takeaway" %}</button>
        <button type="button" class="btn btn-outline-secondary" data-order-type="delivery">{% trans "Delivery" %}</button>
      </div>

      <input type="search" id="tb-pos-search" class="form-control form-control-sm" style="max-width: 280px;" placeholder="{% trans 'Search items or SKU...' %}">
    </div>

    <div class="d-flex flex-wrap gap-2">
      <a href="?category=all" class="btn btn-sm {% if not active_category %}btn-success{% else %}btn-outline-secondary{% endif %}">{% trans "All" %}</a>
      {% for cat in categories %}
        <a href="?category={{ cat.id }}" class="btn btn-sm {% if active_category == cat.id %}btn-success{% else %}btn-outline-secondary{% endif %}">
          {{ cat.name }}
        </a>
      {% endfor %}
    </div>

    <div class="row g-2">
      {% for item in menu_items %}
        <div class="col-6 col-md-4 col-xxl-3">
          <button type="button" class="tb-pos-item-card w-100 text-start" data-item-id="{{ item.id }}" data-item-price="{{ item.price }}">
            <div class="small text-body-secondary font-mono-num mb-1">{{ item.sku }}</div>
            <div class="fw-semibold text-truncate mb-2">{{ item.name }}</div>
            <div class="d-flex align-items-center justify-content-between">
              <span class="font-mono-num fw-bold text-success" dir="ltr">{{ item.price|floatformat:2 }}</span>
              <span class="small text-body-secondary">{{ item.printer_station }}</span>
            </div>
          </button>
        </div>
      {% endfor %}
    </div>
  </section>

  <!-- Right: Current Order Ticket & Settlement -->
  <aside class="tb-surface p-3 position-sticky" style="top: 76px;">
    <form method="post" action="{% url 'pos_submit_order' %}">
      {% csrf_token %}
      <div class="d-flex align-items-center justify-content-between pb-2 mb-3 border-bottom">
        <h2 class="h6 fw-bold mb-0">{% trans "Current order" %}</h2>
        <select name="table_id" class="form-select form-select-sm w-auto" aria-label="{% trans 'Select table' %}">
          <option value="">{% trans "Counter / No table" %}</option>
          {% for table in tables %}
            <option value="{{ table.id }}">{{ table.name }} ({{ table.capacity }})</option>
          {% endfor %}
        </select>
      </div>

      <div id="tb-cart-lines" class="d-flex flex-column gap-2 mb-3" style="min-height: 180px;">
        <div class="small text-body-secondary text-center py-4">{% trans "Select dishes or drinks from the menu to start a ticket." %}</div>
      </div>

      <div class="tb-surface-muted p-3 mb-3 d-flex flex-column gap-1 small">
        <div class="d-flex justify-content-between">
          <span class="text-body-secondary">{% trans "Subtotal" %}</span>
          <span class="font-mono-num" id="tb-cart-subtotal" dir="ltr">0.00 EGP</span>
        </div>
        <div class="d-flex justify-content-between">
          <span class="text-body-secondary">{% trans "VAT (14%)" %}</span>
          <span class="font-mono-num" id="tb-cart-vat" dir="ltr">0.00 EGP</span>
        </div>
        <div class="d-flex justify-content-between fw-bold fs-6 pt-2 border-top mt-1">
          <span>{% trans "Total" %}</span>
          <span class="font-mono-num text-success" id="tb-cart-total" dir="ltr">0.00 EGP</span>
        </div>
      </div>

      <div class="d-grid gap-2">
        <button type="submit" name="action" value="kitchen" class="btn tb-btn-primary">{% trans "Send to kitchen" %}</button>
        <button type="submit" name="action" value="pay" class="btn btn-outline-secondary">{% trans "Take payment" %}</button>
      </div>
    </form>
  </aside>
</div>
{% endblock %}
`;

const KDS_BOARD_HTML = `{% extends 'base.html' %}
{% load i18n %}

{% block title %}TallyBox — {% trans "Orders & KDS" %}{% endblock %}

{% block content %}
<div class="d-flex flex-column gap-3">
  <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
    <div>
      <h1 class="h4 fw-bold mb-0">{% trans "Kitchen Display & Orders" %}</h1>
      <div class="small text-body-secondary">{% trans "Single-tap item progression across kitchen printer stations" %}</div>
    </div>

    <div class="btn-group btn-group-sm" role="group" aria-label="{% trans 'Printer stations' %}">
      <a href="?station=all" class="btn {% if station == 'all' %}btn-success{% else %}btn-outline-secondary{% endif %}">{% trans "All Stations" %}</a>
      <a href="?station=hot" class="btn {% if station == 'hot' %}btn-success{% else %}btn-outline-secondary{% endif %}">{% trans "Hot Kitchen" %}</a>
      <a href="?station=bar" class="btn {% if station == 'bar' %}btn-success{% else %}btn-outline-secondary{% endif %}">{% trans "Barista Bar" %}</a>
      <a href="?station=pastry" class="btn {% if station == 'pastry' %}btn-success{% else %}btn-outline-secondary{% endif %}">{% trans "Pastry Station" %}</a>
    </div>
  </div>

  <div class="tb-kds-grid">
    {% for order in kds_orders %}
      <article class="tb-kds-ticket {% if order.is_urgent %}tb-kds-ticket-urgent{% endif %} p-3 gap-3">
        <div class="d-flex align-items-center justify-content-between border-bottom pb-2">
          <div>
            <div class="font-mono-num fw-bold">{{ order.order_number }}</div>
            <div class="small text-body-secondary">
              {{ order.table_name|default:order.get_order_type_display }} · {{ order.created_at|time:"H:i" }}
            </div>
          </div>
          <span class="badge text-bg-secondary">{{ order.get_status_display }}</span>
        </div>

        <ul class="list-unstyled d-flex flex-column gap-2 mb-0 flex-grow-1">
          {% for line in order.items.all %}
            <li class="d-flex align-items-start justify-content-between gap-2 small">
              <div>
                <span class="font-mono-num fw-bold">{{ line.quantity }}×</span>
                <span class="{% if line.status == 'voided' %}text-decoration-line-through text-body-secondary{% endif %}">{{ line.name }}</span>
                {% if line.note %}
                  <div class="text-warning" style="font-size: 11px;">{{ line.note }}</div>
                {% endif %}
              </div>
              <form method="post" action="{% url 'kds_advance_item' line.id %}" class="m-0">
                {% csrf_token %}
                <button type="submit" class="btn btn-xs btn-outline-secondary py-0 px-2" style="font-size: 11px;">
                  {{ line.get_status_display }}
                </button>
              </form>
            </li>
          {% endfor %}
        </ul>

        <div class="d-flex gap-2 pt-2 border-top">
          <form method="post" action="{% url 'kds_bump_order' order.id %}" class="flex-grow-1 m-0">
            {% csrf_token %}
            <button type="submit" class="btn btn-sm tb-btn-primary w-100">{% trans "Bump Ready" %}</button>
          </form>
          <a href="{% url 'receipt_preview' order.id %}" class="btn btn-sm btn-outline-secondary">{% trans "Receipt" %}</a>
        </div>
      </article>
    {% empty %}
      <div class="tb-surface p-5 text-center text-body-secondary w-100">
        {% trans "No active kitchen tickets right now." %}
      </div>
    {% endfor %}
  </div>
</div>
{% endblock %}
`;

const TILL_REPORTS_HTML = `{% extends 'base.html' %}
{% load i18n %}

{% block title %}TallyBox — {% trans "Till & Financial Reports" %}{% endblock %}

{% block content %}
<div class="d-flex flex-column gap-4">
  <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
    <div>
      <h1 class="h4 fw-bold mb-1">{% trans "Till, Cash & Financial Reports" %}</h1>
      <div class="small text-body-secondary">{% trans "Drawer reconciliation, returns ledger, item voids, and manager-approved discounts" %}</div>
    </div>

    <ul class="nav nav-pills gap-1 p-1 tb-surface-muted" role="tablist">
      <li class="nav-item">
        <button class="nav-link active btn-sm" data-bs-toggle="tab" data-bs-target="#tab-till" type="button">{% trans "Shift Till & Drawer" %}</button>
      </li>
      <li class="nav-item">
        <button class="nav-link btn-sm" data-bs-toggle="tab" data-bs-target="#tab-returns" type="button">{% trans "Returns & Voids" %}</button>
      </li>
      <li class="nav-item">
        <button class="nav-link btn-sm" data-bs-toggle="tab" data-bs-target="#tab-discounts" type="button">{% trans "Discounts & Audit" %}</button>
      </li>
    </ul>
  </div>

  <div class="tab-content">
    <!-- Tab 1: Active Till -->
    <div class="tab-pane fade show active" id="tab-till">
      <div class="row g-3">
        <div class="col-12 col-lg-7">
          <div class="tb-surface p-3">
            <h2 class="h6 fw-bold mb-3">{% trans "Active Cash Drawer" %}</h2>
            {% if active_till %}
              <div class="row g-2 mb-3">
                <div class="col-6 col-md-3">
                  <div class="tb-surface-muted p-2">
                    <div class="small text-body-secondary">{% trans "Opening" %}</div>
                    <div class="font-mono-num fw-bold" dir="ltr">{{ active_till.opening_amount|floatformat:2 }}</div>
                  </div>
                </div>
                <div class="col-6 col-md-3">
                  <div class="tb-surface-muted p-2">
                    <div class="small text-body-secondary">{% trans "Cash Sales" %}</div>
                    <div class="font-mono-num fw-bold text-success" dir="ltr">{{ active_till.cash_sales|floatformat:2 }}</div>
                  </div>
                </div>
                <div class="col-6 col-md-3">
                  <div class="tb-surface-muted p-2">
                    <div class="small text-body-secondary">{% trans "Cash Refunds" %}</div>
                    <div class="font-mono-num fw-bold text-danger" dir="ltr">{{ active_till.cash_refunds|floatformat:2 }}</div>
                  </div>
                </div>
                <div class="col-6 col-md-3">
                  <div class="tb-surface-muted p-2">
                    <div class="small text-body-secondary">{% trans "Expected Cash" %}</div>
                    <div class="font-mono-num fw-bold" dir="ltr">{{ active_till.expected_cash|floatformat:2 }}</div>
                  </div>
                </div>
              </div>
            {% else %}
              <p class="small text-body-secondary mb-0">{% trans "No open till session for this branch." %}</p>
            {% endif %}
          </div>
        </div>

        <div class="col-12 col-lg-5">
          <div class="tb-surface p-3">
            <h2 class="h6 fw-bold mb-3">{% trans "Close Shift & Reconcile" %}</h2>
            <form method="post" action="{% url 'close_till' %}" class="d-flex flex-column gap-2">
              {% csrf_token %}
              <label class="form-label small mb-0">{% trans "Counted Drawer Cash (EGP)" %}</label>
              <input type="number" step="0.01" name="counted_cash" required class="form-control font-mono-num">
              <button type="submit" class="btn tb-btn-primary mt-2">{% trans "Close & Reconcile Till" %}</button>
            </form>
          </div>
        </div>
      </div>
    </div>

    <!-- Tab 2: Returns & Voids -->
    <div class="tab-pane fade" id="tab-returns">
      <div class="tb-surface p-3">
        <div class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead>
              <tr class="small text-body-secondary">
                <th>{% trans "Order" %}</th>
                <th>{% trans "Reason" %}</th>
                <th>{% trans "Method" %}</th>
                <th>{% trans "Approved By" %}</th>
                <th class="text-end">{% trans "Amount" %}</th>
              </tr>
            </thead>
            <tbody>
              {% for row in returns_ledger %}
                <tr>
                  <td class="font-mono-num fw-semibold">{{ row.order_number }}</td>
                  <td class="small">{{ row.return_reason }}</td>
                  <td class="small">{{ row.return_method }}</td>
                  <td class="small">{{ row.return_approved_by }}</td>
                  <td class="text-end font-mono-num text-danger fw-semibold" dir="ltr">{{ row.amount|floatformat:2 }} EGP</td>
                </tr>
              {% empty %}
                <tr><td colspan="5" class="text-center text-body-secondary py-4">{% trans "No returns in selected period." %}</td></tr>
              {% endfor %}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Tab 3: Modified & Approved Discounts -->
    <div class="tab-pane fade" id="tab-discounts">
      <div class="tb-surface p-3">
        <div class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead>
              <tr class="small text-body-secondary">
                <th>{% trans "Order" %}</th>
                <th>{% trans "Discount Rule" %}</th>
                <th>{% trans "Approved By" %}</th>
                <th class="text-end">{% trans "Discount Value" %}</th>
              </tr>
            </thead>
            <tbody>
              {% for row in discount_audit %}
                <tr>
                  <td class="font-mono-num fw-semibold">{{ row.order_number }}</td>
                  <td class="small">{{ row.discount_name }} ({{ row.discount_percentage }}%)</td>
                  <td class="small">{{ row.approved_by|default:"Standard POS" }}</td>
                  <td class="text-end font-mono-num text-danger fw-semibold" dir="ltr">-{{ row.discount_amount|floatformat:2 }} EGP</td>
                </tr>
              {% empty %}
                <tr><td colspan="4" class="text-center text-body-secondary py-4">{% trans "No discounted orders in selected period." %}</td></tr>
              {% endfor %}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>
{% endblock %}
`;

const THERMAL_RECEIPT_HTML = `{% load static i18n %}
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>{{ order.invoice_number|default:order.order_number }}</title>
  <link rel="stylesheet" href="{% static 'css/tallybox-tokens.css' %}">
  <link rel="stylesheet" href="{% static 'css/tallybox-bootstrap5.css' %}">
</head>
<body class="p-3 bg-light">
  <div class="text-center mb-3 d-print-none">
    <button type="button" onclick="window.print()" class="btn btn-sm btn-dark">{% trans "Print 80mm Receipt" %}</button>
  </div>

  <div class="tb-thermal-paper">
    <div class="text-center border-bottom pb-2 mb-2">
      <div class="fw-bold fs-6">TALLYBOX HOSPITALITY</div>
      <div>{{ order.branch.name }}</div>
      <div class="small">{{ order.created_at|date:"Y-m-d H:i" }}</div>
      {% if is_reprint %}
        <div class="fw-bold mt-1">[ REPRINT / نسخة مكررة ]</div>
      {% endif %}
    </div>

    <div class="d-flex justify-content-between mb-2">
      <span>Order: {{ order.order_number }}</span>
      <span>{% if order.invoice_number %}{{ order.invoice_number }}{% else %}PROFORMA{% endif %}</span>
    </div>

    <div class="border-top border-bottom py-2 my-2">
      {% for line in order.items.all %}
        {% if line.status != 'voided' %}
          <div class="d-flex justify-content-between">
            <span>{{ line.quantity }}x {{ line.name }}</span>
            <span>{{ line.line_total|floatformat:2 }}</span>
          </div>
        {% endif %}
      {% endfor %}
    </div>

    <div class="d-flex flex-column gap-1">
      <div class="d-flex justify-content-between">
        <span>Subtotal</span>
        <span>{{ totals.subtotal|floatformat:2 }}</span>
      </div>
      {% if totals.discount_amount > 0 %}
        <div class="d-flex justify-content-between">
          <span>Discount ({{ order.discount_percentage }}%)</span>
          <span>-{{ totals.discount_amount|floatformat:2 }}</span>
        </div>
      {% endif %}
      <div class="d-flex justify-content-between">
        <span>VAT (14%)</span>
        <span>{{ totals.vat_amount|floatformat:2 }}</span>
      </div>
      <div class="d-flex justify-content-between fw-bold border-top pt-1 mt-1">
        <span>TOTAL</span>
        <span>{{ totals.total|floatformat:2 }} EGP</span>
      </div>
    </div>

    <div class="text-center mt-3 pt-2 border-top">
      Thank you for dining with us · tallybox.org
    </div>
  </div>
</body>
</html>
`;

const INTEGRATION_GUIDE_MD = `# TallyBox — Django + Bootstrap 5 Integration Guide

حزمة ملفات التصميم والقوالب الجاهزة للدمج المباشر في مستودع **\`sheriffawzyaziz-byte/TallyBox-APP\`** (Django + PostgreSQL + Bootstrap 5.3).

## 1. Folder Placement / أماكن وضع الملفات

\`\`\`text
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
\`\`\`

## 2. Django \`settings.py\` Requirements

1. Confirm \`django.middleware.locale.LocaleMiddleware\` is enabled so \`{% get_current_language_bidi %}\` swaps \`bootstrap.min.css\` and \`bootstrap.rtl.min.css\` automatically for Arabic (\`ar\`).
2. Confirm \`path("i18n/", include("django.conf.urls.i18n"))\` is mounted in your root \`urls.py\` for the \`set_language\` form in \`_topbar.html\`.
3. Provide a lightweight **context processor** (e.g. \`core/context_processors.py\`) returning:
   - \`branches\` & \`active_branch\`
   - \`open_orders_count\`
   - \`low_stock_count\`
   - \`active_nav\` (one of: \`'dashboard'\`, \`'pos'\`, \`'tables'\`, \`'orders'\`, \`'menu'\`, \`'finance'\`, \`'inventory'\`)

## 3. URL Name Mapping

Update \`{% url '...' %}\` in \`_sidebar.html\`, \`_topbar.html\`, and module templates if your \`TallyBox-APP\` \`urls.py\` uses app namespaces (for example \`pos:terminal\` or \`finance:till_reports\`).

## 4. Verification Checklist After Merging

- Switch between Dark and Light mode via topbar button (persists in \`localStorage['store-theme']\`).
- Switch language between \`EN\` and \`عربي\` and verify RTL sidebar alignment and \`tabular-nums\` alignment.
- Test 80mm thermal receipt printing via \`templates/receipts/thermal_80mm.html\`.
`;

export const DJANGO_BUNDLE_FILES: DjangoBundleFile[] = [
  {
    id: 'tokens-css',
    path: 'static/css/tallybox-tokens.css',
    group: 'static',
    language: 'css',
    title: 'Design Tokens & BS5 Bridge',
    titleAr: 'متغيرات التصميم وربط Bootstrap 5',
    summary: 'Light/Dark CSS variables mapped cleanly to Bootstrap 5.3 --bs-* custom properties.',
    summaryAr: 'متغيرات الوضع الفاتح والداكن مربوطة مباشرة بمتغيرات Bootstrap 5.3 بدون تعارض.',
    content: TOKENS_CSS,
  },
  {
    id: 'layout-css',
    path: 'static/css/tallybox-bootstrap5.css',
    group: 'static',
    language: 'css',
    title: 'Hospitality Layout & POS/KDS CSS',
    titleAr: 'تنسيقات الهيكل ونقطة البيع والمطبخ',
    summary: 'Logical LTR/RTL sidebar, sticky topbar, POS split grid, KDS board, and 80mm print media.',
    summaryAr: 'قائمة جانبية مرنة تدعم RTL/LTR، شبكة نقطة البيع، شاشات المطبخ، وطباعة 80 مم.',
    content: BOOTSTRAP5_LAYOUT_CSS,
  },
  {
    id: 'shell-js',
    path: 'static/js/tallybox-shell.js',
    group: 'static',
    language: 'js',
    title: 'Shell Interactions & CSRF Helper',
    titleAr: 'تفاعلات الواجهة ومعامل CSRF',
    summary: 'Theme persistence, sidebar collapse state, and Django CSRF-ready fetch helper.',
    summaryAr: 'حفظ السمة وطي القائمة الجانبية مع دالة اتصال آمنة متوافقة مع CSRF في Django.',
    content: SHELL_JS,
  },
  {
    id: 'base-html',
    path: 'templates/base.html',
    group: 'layout',
    language: 'html',
    title: 'Master Base Template',
    titleAr: 'القالب الرئيسي (base.html)',
    summary: 'Auto-switches Bootstrap LTR/RTL stylesheets, loads Cairo & Plus Jakarta Sans, and renders messages.',
    summaryAr: 'يبدّل ملفات Bootstrap تلقائياً بين العربية والإنجليزية مع منع وميض السمة عند التحميل.',
    content: BASE_HTML,
  },
  {
    id: 'sidebar-html',
    path: 'templates/partials/_sidebar.html',
    group: 'layout',
    language: 'html',
    title: 'Collapsible Sidebar & Drawer',
    titleAr: 'القائمة الجانبية ودرج الجوال',
    summary: '2-group operational navigation plus Bootstrap 5 offcanvas drawer for tablets and phones.',
    summaryAr: 'قائمة من مجموعتين للتشغيل والإدارة مع درج جانبي متجاوب للأجهزة اللوحية والجوال.',
    content: SIDEBAR_HTML,
  },
  {
    id: 'topbar-html',
    path: 'templates/partials/_topbar.html',
    group: 'layout',
    language: 'html',
    title: 'Sticky Operational Topbar',
    titleAr: 'الشريط العلوي التشغيلي',
    summary: 'Branch selector, Django set_language toggle, theme switcher, and Open POS primary action.',
    summaryAr: 'محدد الفرع وتبديل اللغة والوضع الفاتح/الداكن وزر فتح نقطة البيع السريع.',
    content: TOPBAR_HTML,
  },
  {
    id: 'dashboard-html',
    path: 'templates/dashboard/index.html',
    group: 'pages',
    language: 'html',
    title: 'Dashboard & Date Range Filters',
    titleAr: 'لوحة القيادة والنطاق الزمني',
    summary: 'KPI cards, preset/custom date range filter form, CSV export link, and payment mix bars.',
    summaryAr: 'بطاقات المؤشرات، فلاتر التاريخ المخصصة، تصدير CSV، وتوزيع وسائل الدفع.',
    content: DASHBOARD_HTML,
  },
  {
    id: 'pos-html',
    path: 'templates/pos/terminal.html',
    group: 'pages',
    language: 'html',
    title: 'POS Terminal Split View',
    titleAr: 'شاشة نقطة البيع (POS)',
    summary: 'Order channel switcher, category filters, item grid, and sticky ticket summary with CSRF form.',
    summaryAr: 'تحويل نوع الطلب وتصنيف الأصناف مع فاتورة جانبية ثابتة وإرسال مباشر للمطبخ.',
    content: POS_TERMINAL_HTML,
  },
  {
    id: 'kds-html',
    path: 'templates/orders/kds_board.html',
    group: 'pages',
    language: 'html',
    title: 'Orders & KDS Station Board',
    titleAr: 'لوحة الطلبات وشاشة المطبخ',
    summary: 'Station tabs, ticket item progression buttons, Bump Ready action, and receipt links.',
    summaryAr: 'تبويبات محطات المطبخ وتحديث حالة الأصناف بضغطة واحدة وإغلاق التذاكر الجاهزة.',
    content: KDS_BOARD_HTML,
  },
  {
    id: 'till-reports-html',
    path: 'templates/finance/till_reports.html',
    group: 'pages',
    language: 'html',
    title: 'Till, Returns & Discounts Audit',
    titleAr: 'الخزينة وتقارير المرتجعات والخصومات',
    summary: 'Bootstrap 5 tabbed workspace for shift drawer closing, returns ledger, and discount approvals.',
    summaryAr: 'مساحة من 3 تبويبات لإغلاق الدرج ومراجعة المرتجعات وتدقيق الخصومات المعتمدة.',
    content: TILL_REPORTS_HTML,
  },
  {
    id: 'thermal-receipt-html',
    path: 'templates/receipts/thermal_80mm.html',
    group: 'pages',
    language: 'html',
    title: '80mm Thermal & Proforma Receipt',
    titleAr: 'إيصال الطباعة الحرارية 80 مم',
    summary: 'Print-optimized 80mm thermal layout with REPRINT watermark, VAT breakdown, and tender totals.',
    summaryAr: 'تصميم طباعة حرارية قياس 80 مم مع ختم النسخة المكررة وتفاصيل الضريبة والخصم.',
    content: THERMAL_RECEIPT_HTML,
  },
  {
    id: 'integration-guide',
    path: 'INTEGRATION_GUIDE.md',
    group: 'docs',
    language: 'markdown',
    title: 'TallyBox-APP Integration Checklist',
    titleAr: 'دليل الدمج في مستودع TallyBox-APP',
    summary: 'Exact directory tree, settings.py middlewares, context processor keys, and URL mapping notes.',
    summaryAr: 'خطوات التركيب داخل مستودع Django وإعدادات اللغة والروابط وقائمة التحقق النهائية.',
    content: INTEGRATION_GUIDE_MD,
  },
];
