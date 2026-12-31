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

  var MAP_LINK = /naver\.me|map\.naver|map\.kakao|maps\.google|goo\.gl\/maps|GuideView/i;
  var lang = (document.documentElement.getAttribute('lang') || 'ko').toLowerCase();

  /* 2027-01-01: clinic hours at the moment of a tap, in Korea time: open / lunch / closed.
     Holidays from the 2027 월력요항. Add the 2028 dates before 2028-01-01. */
  var HOLIDAYS = ['2027-01-01', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-03-01',
    '2027-05-01', '2027-05-03', '2027-05-05', '2027-05-13', '2027-06-06', '2027-07-17', '2027-07-19',
    '2027-08-15', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-03', '2027-10-04',
    '2027-10-09', '2027-10-11', '2027-12-25', '2027-12-27'];
  function clinicStatus() {
    var k = new Date(Date.now() + 9 * 3600 * 1000);
    var day = k.getUTCDay();
    var min = k.getUTCHours() * 60 + k.getUTCMinutes();
    if (day === 0 || HOLIDAYS.indexOf(k.toISOString().slice(0, 10)) >= 0) return 'closed';
    if (min < 555 || min >= (day === 6 ? 840 : 1095)) return 'closed';
    if (day !== 6 && min >= 770 && min < 830) return 'lunch';
    return 'open';
  }

  // 2027-01-01: where on the page the tapped button sits. Body buttons are split by thirds of the page.
  function tapLocation(a) {
    if (a.closest('#symptom-router, #symptom-check')) return 'self_check';
    if (a.closest('.floating-booking')) return 'bottom_bar';
    if (a.closest('.header, .mobile-topnav, #mobileMenu, .f5_quick')) return 'menu';
    if (a.closest('footer, .footer, #footer')) return 'footer';
    var y = a.getBoundingClientRect().top + (window.pageYOffset || 0);
    var part = y / Math.max(document.documentElement.scrollHeight, 1);
    return part < 1 / 3 ? 'page_top' : part < 2 / 3 ? 'page_middle' : 'page_bottom';
  }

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
      link_text: text,
      tap_location: tapLocation(a),
      clinic_status: clinicStatus()
    };

    // 2026-12-08: buttons inside the 30-second self-check also send self_check_cta (with the result screen id).
    var sc = a.closest ? a.closest('#symptom-router, #symptom-check') : null;
    var shown = sc ? sc.querySelector('.sr-screen:not([hidden]), .sc-result:not([hidden])') : null;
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
        // 2027-01-01: links to other posts were labelled 'directions'; they are 'link' now.
        cta_type: href.indexOf('tel:') === 0 ? 'phone' : MAP_LINK.test(href) ? 'directions' : 'link',
        clinic_status: base.clinic_status
      });
    }

    if (href.indexOf('tel:') === 0) {
      track('phone_click', base);
      return;
    }
    if (MAP_LINK.test(href)) {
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
  /* 2027-01-01: also covers the newer 3-question self-check (#symptom-check), whose page script sends only
     symptom_check (the result). New event self_check_step marks each question as seen / answered, once per
     page load, so people who quit on question N = qN_seen minus qN_answered. It never says WHICH answer. */
  function initSelfCheck() {
    var router = document.getElementById('symptom-router');
    var root = router || document.getElementById('symptom-check');
    if (!root) return;
    var started = false;
    var sent = {};
    function step(name) {
      if (sent[name]) return;
      sent[name] = true;
      track('self_check_step', { page_path: location.pathname, check_step: name });
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            track('self_check_view', { page_path: location.pathname });
            step('q1_seen');
            io.disconnect();
            return;
          }
        }
      }, { threshold: 0.3 });
      io.observe(root);
    }

    if (router) {
      root.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('[data-go]') : null;
        if (!b) return;
        var go = b.getAttribute('data-go');
        if (go === 'sr-start') {
          track('self_check_restart', { page_path: location.pathname });
        } else if (!started) {
          started = true;
          step('q1_seen');
          step('q1_answered');
          track('self_check_start', { page_path: location.pathname, result: go });
        }
      });
      return;
    }

    var screens = root.querySelectorAll('.sc-screen');
    function current() {
      for (var i = 0; i < screens.length; i++) if (!screens[i].hidden) return i + 1;
      return 0;
    }
    // Capture phase: runs before the page's own script moves to the next question.
    root.addEventListener('click', function (e) {
      if (!e.target || !e.target.closest) return;
      if (e.target.closest('.sc-reset')) {
        track('self_check_restart', { page_path: location.pathname });
        return;
      }
      if (!e.target.closest('[data-l]')) return;
      var n = current();
      if (!n) return;
      if (!started) {
        started = true;
        track('self_check_start', { page_path: location.pathname });
      }
      step('q' + n + '_seen');
      step('q' + n + '_answered');
      setTimeout(function () {
        var next = current();
        if (next) step('q' + next + '_seen');
      }, 0);
    }, true);
  }

  /* 2027-01-01: how far people read. Own event name, because GA4's automatic 'scroll' (90%) must keep
     counting the same thing. Sent once per page load for each mark, only after the visitor scrolls. */
  function initReadDepth() {
    var marks = [25, 50, 75];
    var waiting = false;
    function check() {
      waiting = false;
      var full = document.documentElement.scrollHeight;
      if (!full) return;
      var pct = ((window.pageYOffset || 0) + window.innerHeight) / full * 100;
      while (marks.length && pct >= marks[0]) {
        track('read_depth', { page_path: location.pathname, percent_scrolled: marks.shift() });
      }
      if (!marks.length) window.removeEventListener('scroll', onScroll);
    }
    function onScroll() {
      if (waiting) return;
      waiting = true;
      setTimeout(check, 200);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  function init() {
    initSelfCheck();
    initReadDepth();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
