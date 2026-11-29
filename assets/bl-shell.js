/* 🌊 bl-shell.js v1.5 — THE OPEN ROAD (Shaka 2026-08-13: "todo es posible.. make the radio never stop
   playing and work like a dream as you surf all the doors"). Tessa's note, finally honored in full:
   the player lives in the core page, and the core page NEVER UNLOADS — family links open in a
   full-screen overlay INSIDE this page, so the radio bar (moving lyrics and all) never even blinks.
   ✕ · Esc · browser-back = return to the door you came from. ↗ = open the door in its own tab.
   The v4.1 player guard means shelled doors never spawn a second player — the parent owns the music.
   v1.3–1.4 (23 Nov 2026, Shaka's phone: two frames on one screen): while a door is open on the road, this page's
   Open Source Orchestra frame + ʻŌlelo globe + anything floating above the road (passport card …) step aside
   (OSOFrames.sleep/wake, nothing remembered) — the door inside wears nothing either (frames.js EMBED LAW), so one
   page, one frame, no button over another's words; the radio bar gets its own band under the door (NO COVERED TEXT).
   v1.5 (29 Nov 2026, Shaka: "all the frame buttons carry over even when the site you click isn't its own tab… music carries over so
   the songs never stop, and frames always carry over so the open source flows heart to heart and door to door") — THE HANDOFF:
   this page's frame still sleeps on the road, but the door INSIDE now wears its own. frames.js ≥ 0.1.20 mounts inside an <iframe>
   only when the page around it says so — {osof:'wear'} from window.parent (older frames ignore the message, nothing breaks).
   The music stays here: skip:['radio'] keeps the door's radio dock away — one song, this bar. The door answers {osof:'worn', href},
   so the bar's name and the "↗ own tab" link follow the visitor from door to door inside the road. Still one page, one frame. */
(function(){
if (window !== window.top || window.__blShellLoaded) return;
window.__blShellLoaded = true;
const OVZ = 99990;
let parked = [];
const WEAR = { osof: 'wear', v: 1, shell: 'bl-shell', skip: ['radio'] };
function handOver(fr){ if (!ov || !fr || !fr.contentWindow) return; try { fr.contentWindow.postMessage(WEAR, '*'); } catch(e){} }
window.addEventListener('message', e => {
  const m = e.data; if (!ov || !m || typeof m !== 'object' || m.osof !== 'worn') return;
  const fr = ov.querySelector('iframe'); if (!fr || e.source !== fr.contentWindow) return; // only the door on the road speaks here
  const l = ov.querySelector('#blroad-loading'); if (l) l.style.display = 'none';
  if (typeof m.href !== 'string') return;
  let u; try { u = new URL(m.href); } catch(err){ return; }
  const h = u.hostname.replace(/^www\./,'');
  if (!/^https?:$/.test(u.protocol) || !inFamily(h)) return;
  const name = ov.querySelector('#blroad-host'), own = ov.querySelector('#blroad-own');
  if (name) name.textContent = h;
  if (own) own.href = u.href;
  try { if (history.state && history.state.blRoad) history.replaceState({ blRoad: u.href }, '', '#door=' + h); } catch(err){}
});
function frameAside(on){
  try { const F = window.OSOFrames; if (F && F.sleep && F.wake) { on ? F.sleep('road') : F.wake(); } } catch(e){}
  const g = document.getElementById('olelo') || document.getElementById('olang'); if (g) g.style.display = on ? 'none' : '';
  // anything of this page that floats ABOVE the road (the passport card, a hug button, …) would sit on the door's words or
  // on the "↗ own tab" control: it steps aside for the same moment. The radio bar stays — that is the whole point of the road.
  if (on) {
    parked = [];
    for (const e of document.querySelectorAll('body *')) {
      if (e === ov || (ov && ov.contains(e)) || e.id === 'miniplayer' || e.closest('#miniplayer')) continue;
      const cs = getComputedStyle(e);
      if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || !(+cs.zIndex >= OVZ)) continue;
      parked.push([e, e.style.display]); e.style.display = 'none';
    }
  } else { for (const [e, d] of parked) e.style.display = d; parked = []; }
}
// the radio bar (#miniplayer) never leaves: the door inside gets a bottom inset of its height so the bar covers none of its words
function roadInset(){
  const fr = ov && ov.querySelector('iframe'); if (!fr) return;
  const mp = document.getElementById('miniplayer'); const r = mp && mp.getBoundingClientRect();
  fr.style.marginBottom = (r && r.height > 0 && r.bottom > 0) ? Math.max(0, Math.round(innerHeight - r.top + 4)) + 'px' : '';
}
window.addEventListener('resize', ()=>{ if (ov) roadInset(); });
// ⚠️ mirror of bl-player.js BL_FAMILY — keep in sync when doors join the family
const FAMILY = ['taur.link','theshellpit.com','shakaleikaumaka.com','shakafans.com','blessingpool.com','opensourceorchestra.org','opensourceorchestra.com','karaokeprotocol.com','teleprompit.com','vlogprompting.com','publicinform.com','publicinform.org','creationology369.com','ology369.com','affordagents.com','terribleagents.com','zodiacagents.org','zodiacpit.com','agentohana.org','myagentohana.com','myagentfamily.com','agentpartys.com','myagentsparty.com','agentsraving.com','agentscraving.com','agentsreading.com','pitgoa.com','pitfans.com','pitprovides.com','pitprovides.org','pitlip.com','osopit.com','osopit.org','tauruspit.com','tauruspod.com','eefpit.com','eefpod.com','infinitepit.com','ohanapit.com','devconpit.com','zuzaluagents.com','zuzaluagents.org','islpoap.xyz','learnfromagents.com','piscesinstitute.com','piscisinstitute.com','tauroinstitute.com','jordanham.com','kaleikaumaka.org','ethereumbard.com','shakapit.com','shakaverse.com','theinfinitegard.org','grantmagnet.org','dashboardpad.app'];
const inFamily = h => FAMILY.some(d => h === d || h.endsWith('.' + d));
let ov = null;
function closeRoad(){
  if (!ov) return;
  ov.remove(); ov = null;
  document.body.style.overflow = '';
  frameAside(false);
  if (history.state && history.state.blRoad) history.back();
}
function openRoad(url){
  if (ov) closeRoad();
  const host = url.replace(/^https?:\/\//,'').replace(/\/.*$/,'');
  ov = document.createElement('div');
  ov.id = 'blroad';
  ov.innerHTML =
    '<div style="position:fixed;inset:0;z-index:99990;background:#0b0918;display:flex;flex-direction:column">' +
      '<div style="flex:0 0 42px;display:flex;align-items:center;gap:10px;padding:0 12px;background:linear-gradient(90deg,rgba(23,17,38,.98),rgba(43,26,62,.98));border-bottom:1px solid rgba(240,180,41,.4);font-family:\'Avenir Next\',\'Segoe UI\',system-ui,sans-serif">' +
        '<button id="blroad-back" title="back to the door you came from (Esc)" style="border:1px solid rgba(240,180,41,.6);background:transparent;color:#ffd97a;border-radius:999px;font-size:.78rem;padding:.25em .9em;cursor:pointer;white-space:nowrap">✕ home</button>' +
        '<div style="color:#ffd97a;font-size:.8rem;letter-spacing:.08em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1">🌊 <span id="blroad-host">' + host + '</span> <span style="color:#b9a8cf">— the music never stopped 🎶</span></div>' +
        '<a id="blroad-own" href="' + url.replace(/"/g,'&quot;') + '" target="_blank" rel="noopener" title="open this door in its own tab" style="border:1px solid rgba(45,212,191,.6);color:#2dd4bf;border-radius:999px;font-size:.78rem;padding:.25em .9em;text-decoration:none;white-space:nowrap">↗ own tab</a>' +
      '</div>' +
      '<div id="blroad-loading" style="position:absolute;top:62px;left:0;right:0;text-align:center;color:#b9a8cf;font-size:.85rem;font-family:system-ui">🌊 opening the door…</div>' +
      '<iframe src="' + url.replace(/"/g,'&quot;') + '" style="flex:1;border:0;width:100%;background:#0b0918" allow="autoplay; camera; microphone"></iframe>' +
    '</div>';
  document.body.appendChild(ov);
  document.body.style.overflow = 'hidden';
  frameAside(true); roadInset(); setTimeout(roadInset, 800);
  ov.querySelector('#blroad-back').addEventListener('click', closeRoad);
  const fr = ov.querySelector('iframe');
  fr.addEventListener('load', ()=>{
    const l = ov && ov.querySelector('#blroad-loading'); if (l) l.style.display = 'none';
    // v1.5 HANDOFF: every door that loads on the road (the first, and each one the visitor walks to inside it) is told to wear
    // its own frame. Its frames.js may still be booting at `load`, so the word is repeated twice; the door takes it once.
    handOver(fr); setTimeout(()=>handOver(fr), 1000); setTimeout(()=>handOver(fr), 3000);
  });
  try { history.pushState({ blRoad: url }, '', '#door=' + host); } catch(e){}
}
window.addEventListener('popstate', ()=>{ if (ov) { ov.remove(); ov = null; document.body.style.overflow=''; frameAside(false); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeRoad(); });
document.addEventListener('click', e => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
  if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
  if (a.closest('#oso-frames') && a.getAttribute('aria-haspopup') === 'dialog') return; // 27 Nov 2026: the frame's own card doors (🌊 pennies of aloha) open their modal, never the road — this capture listener fires before the frame's tap handler
  if (a.id === 'blroad-back' || a.closest('#blroad')) return;
  let u;
  try { u = new URL(a.getAttribute('href'), location.href); } catch(err){ return; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return;
  if (!inFamily(u.hostname.replace(/^www\./,''))) return;
  if (u.origin === location.origin && u.pathname === location.pathname) return; // same page / anchors
  e.preventDefault();
  e.stopPropagation(); // beat the player's URL-decorator: the song isn't going anywhere, it stays right here
  openRoad(u.toString());
}, true);
})();
