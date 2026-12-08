/* Conversion event tracking for Kim Joo-in clinic.
   Delegated click listener — works on every page and every link
   (current and future) without per-element wiring.
   Key conversions: phone_click, directions_click. */
(function () {
  if (window.__clinicGa4Events) return;
  window.__clinicGa4Events = true;

  function track(name, params) {
    if (typeof window.gtag === 'function') {
      window.gtag('event', name, params);
    } else {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(['event', name, params]);
    }
  }

  var lang = (document.documentElement.getAttribute('lang') || 'ko').toLowerCase();

  document.addEventListener('click', function (e) {
    var t = e.target;
    var a = t && t.closest ? t.closest('a[href]') : null;
    if (!a) return;

    var href = a.getAttribute('href') || '';
    var text = (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    var base = {
      page_language: lang,
      page_path: location.pathname,
      link_url: href,
      link_text: text
    };

    // 2026-12-08: buttons inside the 30-second self-check also send self_check_cta (with the result screen id).
    var sc = a.closest ? a.closest('#symptom-router') : null;
    var shown = sc ? sc.querySelector('.sr-screen:not([hidden])') : null;
    // 2026-12-08: a 119 button is not a clinic call; keep it out of phone_click (a key conversion).
    if (/^tel:\s*119$/.test(href)) {
      base.result = shown ? shown.id : '';
      track('emergency_call_click', base);
      return;
    }
    if (sc) {
      track('self_check_cta', {
        page_path: location.pathname,
        result: shown ? shown.id : '',
        cta_type: href.indexOf('tel:') === 0 ? 'phone' : 'directions'
      });
    }

    if (href.indexOf('tel:') === 0) {
      track('phone_click', base);
      return;
    }
    if (/naver\.me|map\.naver|map\.kakao|maps\.google|goo\.gl\/maps|GuideView/i.test(href)) {
      track('directions_click', base);
      return;
    }
    if (/instagram\.com|youtube\.com|facebook\.com|pf\.kakao|blog\.naver/i.test(href)) {
      track('social_click', base);
      return;
    }
    if (/^\/(en|cn|jp)\.html$/.test(href) || /kimjooin\.com\/(en|cn|jp)\.html$/.test(href)) {
      track('language_switch', base);
      return;
    }
  }, true);

  /* 2026-12-08: funnel for the 30-second self-check (#symptom-router).
     self_check_view (box was on screen) -> self_check_start (first answer) -> symptom_router (each result,
     sent by the page itself) -> self_check_cta (call/map inside the box). self_check_restart = "다른 증상 선택". */
  function initSelfCheck() {
    var root = document.getElementById('symptom-router');
    if (!root) return;
    var started = false;
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            track('self_check_view', { page_path: location.pathname });
            io.disconnect();
            return;
          }
        }
      }, { threshold: 0.3 });
      io.observe(root);
    }
    root.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-go]') : null;
      if (!b) return;
      var go = b.getAttribute('data-go');
      if (go === 'sr-start') {
        track('self_check_restart', { page_path: location.pathname });
      } else if (!started) {
        started = true;
        track('self_check_start', { page_path: location.pathname, result: go });
      }
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSelfCheck);
  } else {
    initSelfCheck();
  }
})();
