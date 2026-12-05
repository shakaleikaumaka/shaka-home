// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// /buskerbot/join/ — the artist's five steps, phone-first. Made by machines of the ʻohana; it says so on the page.
// This file makes NO network request, stores nothing, and never calls a wallet (law L10: nothing connects until you act — and here nothing connects at all).
// It only (1) points the "claim" button at the right door and (2) copies the USDC address.
//   (1) Wallet presence is read the way /buskerbot/claim/ reads it, without asking the wallet anything:
//       EIP-6963 (https://eips.ethereum.org/EIPS/eip-6963 — `eip6963:requestProvider` / `eip6963:announceProvider`) + the legacy window.ethereum.
//       · a wallet is here (MetaMask's own browser, any wallet app's browser, a desktop extension) → the claim page directly, same origin: ../claim/
//       · a phone browser with no wallet → MetaMask's universal link https://link.metamask.io/dapp/<host>/buskerbot/claim/ — MetaMask's
//         apple-app-site-association (https://link.metamask.io/.well-known/apple-app-site-association, read 5 Dec 2026) opens "/*" in the app;
//         the same link the claim page builds for itself (claim.js links()). On the live hosts it keeps the host the visitor is on (no redirect hop);
//         anywhere else it stays the static href in index.html (ethereumbard.com).
//       · a computer with no wallet → the claim page directly (it says how to go on with a phone).
//   (2) navigator.clipboard.writeText, else select the address so the visitor can copy it by hand. The button exists only when JS runs.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var LIVE_HOSTS = ['ethereumbard.com', 'www.ethereumbard.com', 'shakaleikaumaka.com', 'www.shakaleikaumaka.com'];
  var ua = navigator.userAgent || '';
  var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var android = /Android/i.test(ua);
  var mobile = ios || android;
  var announced = 0;

  // under /buskerbot/ the claim page is /buskerbot/claim/ on the same origin (also when the address was typed without its trailing slash)
  function claimHere() { return /^\/buskerbot\//.test(location.pathname) ? location.origin + '/buskerbot/claim/' : new URL('../claim/', location.href).href; }
  function universalLink() {
    if (location.protocol === 'https:' && LIVE_HOSTS.indexOf(location.hostname) !== -1) return 'https://link.metamask.io/dapp/' + location.host + '/buskerbot/claim/';
    return null; // keep the static href (https://link.metamask.io/dapp/ethereumbard.com/buskerbot/claim/)
  }
  function hasWallet() { return announced > 0 || !!(window.ethereum && typeof window.ethereum.request === 'function'); }

  function route() {
    var go = $('claim-go'), how = $('claim-how'), alt = $('claim-alt-p');
    if (!go || !how) return;
    if (hasWallet()) {
      go.href = claimHere();
      go.textContent = '✍️ Claim your share';
      how.textContent = mobile ? 'Your wallet is right here — the claim page opens in this browser.' : 'A wallet is in this browser — the claim page opens right here.';
      if (alt) alt.hidden = true;
    } else if (mobile) {
      var u = universalLink(); if (u) go.href = u;
      go.textContent = '✍️ Claim your share in MetaMask';
      how.textContent = 'Opens the claim page inside MetaMask’s own browser (install MetaMask first, step 2). Using another wallet app? Open its browser and go to ' + claimHere().replace(/^https?:\/\//, '');
      if (alt) alt.hidden = false;
    } else {
      go.href = claimHere();
      go.textContent = '✍️ Claim your share';
      how.textContent = 'On a computer the claim page opens here; it shows how to go on with your phone.';
      if (alt) alt.hidden = true;
    }
  }

  window.addEventListener('eip6963:announceProvider', function (e) {
    var d = e && e.detail;
    if (!d || !d.info || !d.provider || typeof d.provider.request !== 'function') return;
    announced++; route();
  });
  try { window.dispatchEvent(new Event('eip6963:requestProvider')); } catch (err) { /* an old browser: the static links stay */ }
  route();
  setTimeout(route, 300); // a wallet that injects window.ethereum late (as claim.js waits)

  // (2) copy the USDC address
  var btn = $('copy'), code = $('usdc'), out = $('copied');
  if (btn && code && out) {
    btn.hidden = false;
    var addr = code.textContent.trim();
    var selectIt = function () {
      try { var r = document.createRange(); r.selectNodeContents(code); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } catch (err) { /* nothing to do */ }
    };
    btn.addEventListener('click', function () {
      var done = function () { out.textContent = '✅ copied — paste it in MetaMask’s “Add custom token”'; };
      var byHand = function () { selectIt(); out.textContent = 'selected — tap “Copy” on your phone’s menu'; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(addr).then(done, function () {
          selectIt(); var ok = false; try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
          if (ok) done(); else byHand();
        });
      } else {
        selectIt(); var ok = false; try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
        if (ok) done(); else byHand();
      }
    });
  }
})();
