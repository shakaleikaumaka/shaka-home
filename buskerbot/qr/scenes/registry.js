// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
// registry.js — the tiny scene registry for /buskerbot/qr. window.QRScenes = { register, get, list }.
// A scene = { name, emoji, label, mount(container, opts), unmount() }; opts = { reduced, phone, photos, bpm }.
// Idempotent: loading this file twice keeps the first registry. Each register() dispatches a `qrscene:ready` CustomEvent
// on window (detail = { name, scene }) so a switcher can mount as soon as a lazily loaded scene file arrives.
// Built by Open Source Orchestra: Shaka Lei Kaumaka & the AI ʻohana (the ʻohana's machines wrote this).
(function (w) {
  'use strict';
  if (w.QRScenes && typeof w.QRScenes.register === 'function') return;
  var scenes = Object.create(null), order = [];
  function register(name, scene) {
    if (typeof name !== 'string' || !name || !scene || typeof scene.mount !== 'function' || typeof scene.unmount !== 'function') return null;
    if (!scenes[name]) order.push(name);
    scene.name = name;
    scenes[name] = scene;
    try { w.dispatchEvent(new CustomEvent('qrscene:ready', { detail: { name: name, scene: scene } })); } catch (e) { /* very old engines: no CustomEvent constructor; fine */ }
    return scene;
  }
  function get(name) { return scenes[name] || null; }
  function list() { return order.map(function (n) { return { name: n, emoji: scenes[n].emoji || '', label: scenes[n].label || n }; }); }
  w.QRScenes = { register: register, get: get, list: list };
})(window);
