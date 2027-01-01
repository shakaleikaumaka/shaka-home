/* Circularity Ledger 2027: plain vanilla JavaScript, no tracking. */
(function () {
  'use strict';
  var root = document.getElementById('cl27');
  if (!root) return;
  var panel = document.getElementById('cl27-panel');
  var tab = document.getElementById('cl27-open');
  var closeButton = document.getElementById('cl27-close');
  var backdrop = root.querySelector('.cl27-backdrop');
  var sparks = root.querySelector('.cl27-sparks');
  var rows = document.getElementById('cl27-rows');
  var seed = document.getElementById('cl27-seed');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var isOpen = false, previousFocus = null, background = [];
  var start = null, timers = [], lastSpark = 0;

  // Add received gifts as rows to #cl27-rows. The seed blooms automatically.
  function renderLedger() {
    var count = rows.querySelectorAll('tr').length;
    var bloomed = count > 0;
    document.getElementById('cl27-empty').hidden = bloomed;
    document.getElementById('cl27-bloom').hidden = !bloomed;
    seed.textContent = bloomed ? '🌺' : '🌱';
    seed.classList.toggle('is-bloom', bloomed);
    if (bloomed) {
      var bloomSeed = document.getElementById('cl27-bloom-seed');
      bloomSeed.classList.add('is-bloom');
    }
    document.getElementById('cl27-count').textContent = count === 0
      ? 'No entries yet · 暂无记录'
      : count + ' received · 已收到 ' + count + ' 笔';
  }

  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }
  function clearSparks() {
    clearTimers();
    sparks.replaceChildren();
  }
  function spark(x, y, emoji) {
    if (reduce.matches || sparks.childElementCount > 24) return;
    var s = document.createElement('span');
    s.className = 'cl27-spark' + (emoji ? ' cl27-spark-emoji' : '');
    s.textContent = emoji ? '✨' : '✦';
    s.style.setProperty('--x', Math.max(8, Math.min(window.innerWidth - 24, x)) + 'px');
    s.style.setProperty('--y', Math.max(8, Math.min(window.innerHeight - 24, y)) + 'px');
    s.style.setProperty('--dx', (Math.random() * 44 - 22) + 'px');
    s.style.setProperty('--dy', (-18 - Math.random() * 32) + 'px');
    sparks.appendChild(s);
    setTimeout(function () { s.remove(); }, 900);
  }
  function magicTrail(point) {
    clearSparks();
    if (reduce.matches) return;
    var w = window.innerWidth, h = window.innerHeight;
    var fromX = point ? point.x : w - 36;
    var fromY = point ? point.y : h * .42;
    for (var i = 0; i < 12; i++) {
      (function (n) {
        timers.push(setTimeout(function () {
          var t = n / 11;
          spark(fromX - t * Math.min(w * .62, 520),
                fromY - Math.sin(t * Math.PI) * Math.min(h * .12, 90) + t * 30,
                n % 3 === 0);
        }, n * 45));
      })(i);
    }
  }

  function setOpen(open, options) {
    options = options || {};
    if (open === isOpen) return;
    isOpen = open;
    tab.setAttribute('aria-expanded', String(open));
    panel.setAttribute('aria-hidden', String(!open));
    panel.inert = !open;
    panel.classList.toggle('is-closed', !open);
    if (open) {
      previousFocus = document.activeElement;
      background = [];
      Array.prototype.forEach.call(document.body.children, function (el) {
        if (el !== root && el.tagName !== 'SCRIPT' && el.tagName !== 'STYLE') {
          background.push([el, el.inert]);
          el.inert = true;
        }
      });
      document.documentElement.classList.add('cl27-lock');
      panel.scrollTop = 0;
      root.classList.add('is-open');
      panel.style.visibility = 'visible';
      closeButton.focus({ preventScroll: true });
      magicTrail(options.point);
    } else {
      root.classList.remove('is-open');
      panel.style.visibility = '';
      document.documentElement.classList.remove('cl27-lock');
      background.forEach(function (entry) { entry[0].inert = entry[1]; });
      background = [];
      clearSparks();
      if (!options.noFocus) {
        var target = previousFocus && previousFocus !== document.body && previousFocus.isConnected
          ? previousFocus : tab;
        target.focus({ preventScroll: true });
      }
    }
  }

  function welcomeVisible() {
    var welcome = document.getElementById('aloha');
    return !!welcome && getComputedStyle(welcome).display !== 'none';
  }

  function ignoreTarget(target, keyboard) {
    if (!(target instanceof Element)) return true;
    if (target.closest('input,textarea,select,audio,video,iframe,canvas,[contenteditable=""],[contenteditable="true"],[role="slider"],[role="textbox"],[role="tablist"],.sb-track,#sp-chat,#olelo,#aloha')) return true;
    if (keyboard && target.closest('button,a,[role="button"]') && !root.contains(target) && target !== tab) {
      // Links and buttons keep their native Enter/Space behavior; arrows are checked below.
    }
    for (var el = target; el && el !== document.body && el !== panel; el = el.parentElement) {
      var style = getComputedStyle(el);
      if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 2) return true;
    }
    return false;
  }

  tab.addEventListener('click', function () { setOpen(true); });
  closeButton.addEventListener('click', function () { setOpen(false); });
  backdrop.addEventListener('click', function () { setOpen(false); });

  document.getElementById('cl27-previous').addEventListener('click', function (e) {
    e.preventDefault();
    setOpen(false, { noFocus: true });
    var previous = document.getElementById('gifts');
    if (previous) {
      if (!previous.hasAttribute('tabindex')) previous.setAttribute('tabindex', '-1');
      previous.focus({ preventScroll: true });
      previous.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
      history.replaceState(null, '', '#gifts');
    }
  });

  document.addEventListener('touchstart', function (e) {
    start = null;
    if (e.touches.length !== 1 || welcomeVisible()) return;
    if (window.visualViewport && window.visualViewport.scale > 1.05) return;
    var t = e.touches[0];
    if (ignoreTarget(e.target, false)) return;
    if (!isOpen && (t.clientX < 20 || t.clientX > window.innerWidth - 12)) return;
    if (isOpen && !panel.contains(e.target)) return;
    var selection = window.getSelection && window.getSelection();
    if (selection && selection.toString().length) return;
    start = { x: t.clientX, y: t.clientY, time: Date.now(), lastX: t.clientX };
  }, { passive: true });

  document.addEventListener('touchmove', function (e) {
    if (!start) return;
    if (e.touches.length !== 1) { start = null; return; }
    var t = e.touches[0], dx = t.clientX - start.x, dy = t.clientY - start.y;
    if (Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) { start = null; return; }
    if (!isOpen && dx < -18 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      var now = Date.now();
      if (now - lastSpark > 65) {
        spark(t.clientX, t.clientY, true);
        lastSpark = now;
      }
    }
  }, { passive: true });

  document.addEventListener('touchend', function (e) {
    if (!start) return;
    var s = start;
    start = null;
    var t = e.changedTouches[0];
    if (!t || Date.now() - s.time > 1200) return;
    var dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (!isOpen && dx < 0) setOpen(true, { point: { x: t.clientX, y: t.clientY } });
    else if (isOpen && dx > 0) setOpen(false);
  }, { passive: true });
  document.addEventListener('touchcancel', function () { start = null; }, { passive: true });

  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (isOpen && e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (isOpen && e.key === 'Tab') {
      var focusable = Array.prototype.filter.call(
        panel.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])'),
        function (el) { return el.getClientRects().length && !el.closest('[hidden]'); }
      );
      if (!focusable.length) return;
      var first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        e.preventDefault(); first.focus();
      }
      return;
    }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (welcomeVisible() || ignoreTarget(e.target, true)) return;
    if (!isOpen && e.key === 'ArrowLeft') {
      // Same direction as swiping left.
      if (document.documentElement.scrollWidth > window.innerWidth + 2) return;
      e.preventDefault(); setOpen(true);
    } else if (isOpen && e.key === 'ArrowRight') {
      e.preventDefault(); setOpen(false);
    }
  });

  function onMotionChange() { if (reduce.matches) clearSparks(); }
  if (reduce.addEventListener) reduce.addEventListener('change', onMotionChange);
  else if (reduce.addListener) reduce.addListener(onMotionChange);

  renderLedger();
  if ('MutationObserver' in window) {
    new MutationObserver(renderLedger).observe(rows, { childList: true });
  }
  function openFromHash() {
    if (location.hash === '#circularity-ledger-2027') setOpen(true);
  }
  window.addEventListener('hashchange', openFromHash);
  openFromHash();
})();
