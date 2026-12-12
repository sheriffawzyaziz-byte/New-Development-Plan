/* ==========================================================================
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
    const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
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
