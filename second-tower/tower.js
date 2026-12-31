/*! Second Tower Radio — shared ʻohana player. Code: GPL-3.0-or-later.
 * Include: <script defer src="https://shakaleikaumaka.com/second-tower/tower.js"></script>
 * Each track keeps its own music license, recorded in catalog.json.
 */
(function () {
  'use strict';
  if (window.OhanaSecondTower) return;
  if (/(^|\.)opensourceorchestra\.org$/.test(location.hostname) && /^\/(yearbook|mahalo)(\/|$)/.test(location.pathname)) return;
  var me = document.currentScript;
  if (!me) return;
  var standaloneEmbed = me.hasAttribute('data-embed');
  if (window !== window.top && !standaloneEmbed) {
    // The parent page owns the music while a listener walks through doors.
    try {
      if (document.referrer) window.parent.postMessage({type:'ohana-second-tower-child'}, '*');
    } catch (e) {}
    return;
  }

  var BASE = new URL('.', me.src);
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var KEY = 'ohana.secondTower.v1';
  var MAIN = document.body && document.body.dataset.secondTower === 'main';
  var FOCUS = ['theshellpit.com','spectoragent.com','spectorgadget.com','esmeraldapit.com','edgecitypit.org','edgepit.org','privatepit.com','privateinform.com','privateinform.org'];
  var FAMILY = ['shakaleikaumaka.com','opensourceorchestra.org','opensourceorchestra.com','myagentohana.com','myagentfamily.com','shakaverse.com','publicinform.com','blessingpool.com','kaleikaumaka.org','karaokeprotocol.com','shakafans.com'];
  var NO_FRAME = ['myagentfamily.com'];
  var tracks = {}, catalog = {tracks:[],lyrics:[]};
  var audio = new Audio();
  audio.preload = 'none';
  audio.id = 'ohana-second-tower-audio';
  var tab = Math.random().toString(36).slice(2);
  var channel = null;
  try { channel = new BroadcastChannel(KEY); } catch(e) {}

  var state = {queue:[],current:'',time:0,playing:false,active:false,closed:false,at:0};
  var pendingTime = 0, loaded = false, root, portal = null, errors = 0;
  var lastSave = 0;

  function match(h, list) {
    h = (h || '').replace(/^www\./,'');
    return list.some(function(d){return h === d || h.endsWith('.'+d);});
  }
  function readStore(){try{return JSON.parse(localStorage.getItem(KEY)) || null;}catch(e){return null;}}
  function cur(){return tracks[state.current] || catalog.tracks[0];}
  function src(t){
    if (!t) return '';
    if (LOCAL) return new URL('audio/'+t.file, BASE).href;
    return new URL(t.src, BASE).href;
  }
  function el(tag, cls, text){
    var e=document.createElement(tag);
    if(cls)e.className=cls;
    if(text!==undefined && text!==null)e.textContent=String(text);
    return e;
  }
  function button(text,label,fn,cls){
    if(['▶','❚❚','⏮','⏭','⬇','+','＋'].indexOf(text)>=0)text=text+'\uFE0E';
    var b=el('button',cls||'',text);b.type='button';b.title=label;b.setAttribute('aria-label',label);
    b.addEventListener('click',fn);return b;
  }
  function fmt(n){n=Math.max(0,Math.floor(Number(n)||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
  function nowTime(){return audio.src && loaded ? (audio.currentTime||0) : (pendingTime||state.time||0);}
  function save(){
    if(!state.active)return;
    state.time=nowTime();state.at=Date.now();
    try{localStorage.setItem(KEY,JSON.stringify(state));}catch(e){}
  }
  function clean(s){
    if(!s || typeof s!=='object')return null;
    var q=Array.isArray(s.queue)?s.queue.filter(function(id,i,a){return tracks[id] && a.indexOf(id)===i;}):[];
    var c=tracks[s.current]?s.current:(q[0]||catalog.tracks[0].id);
    if(q.indexOf(c)<0)q.unshift(c);
    return {queue:q,current:c,time:Math.min(Math.max(0,Number(s.time)||0),tracks[c].duration||1e6),playing:!!s.playing,active:!!s.active,closed:!!s.closed,at:Number(s.at)||0};
  }
  function encode(){
    var data={q:state.queue.map(function(id){return catalog.tracks.indexOf(tracks[id]);}),c:state.current,t:Number(nowTime().toFixed(1)),p:!audio.paused,a:Date.now()};
    return btoa(JSON.stringify(data)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function decode(v){
    try{
      v=v.replace(/-/g,'+').replace(/_/g,'/');
      var d=JSON.parse(atob(v));
      if(!d || !tracks[d.c] || Math.abs(Date.now()-Number(d.a))>6*60*60*1000)return null;
      return clean({queue:(d.q||[]).map(function(i){return catalog.tracks[i]&&catalog.tracks[i].id;}),current:d.c,time:d.t,playing:d.p,active:true,closed:false,at:d.a});
    }catch(e){return null;}
  }
  function carried(){
    var u=new URL(location.href), v=null;
    if(u.hash.indexOf('#tower2=')===0){
      v=u.hash.slice(8);
      history.replaceState(history.state,'',u.pathname+u.search);
    } else if(u.searchParams.has('tower2')){
      v=u.searchParams.get('tower2');u.searchParams.delete('tower2');
      history.replaceState(history.state,'',u.pathname+u.search+u.hash);
    }
    return v?decode(v):null;
  }
  function withCarry(u){
    var v=encode();
    if(!u.hash || u.hash.indexOf('#tower2=')===0)u.hash='tower2='+v;
    else u.searchParams.set('tower2',v);
    return u;
  }

  function loadTrack(time){
    var t=cur();if(!t)return;
    pendingTime=Number(time)||0;
    loaded=false;
    audio.src=src(t);
    audio.load();
    render();
    try{
      if('mediaSession' in navigator && window.MediaMetadata){
        navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist,album:'Second Tower Radio 📻',artwork:[{src:new URL('img/devcon8.jpg',BASE).href,sizes:'1200x800',type:'image/jpeg'}]});
      }
    }catch(e){}
  }
  audio.addEventListener('loadedmetadata',function(){
    if(pendingTime>0){try{audio.currentTime=Math.min(pendingTime,Math.max(0,audio.duration-.2));}catch(e){}}
    pendingTime=0;loaded=true;render();
  });

  function silenceOthers(){
    document.querySelectorAll('audio,video').forEach(function(m){
      if(m!==audio && !m.paused){try{m.pause();}catch(e){}}
    });
    var old=document.getElementById('miniplayer');
    if(old)old.style.setProperty('display','none','important');
    try{
      var bl=JSON.parse(localStorage.getItem('bl_song')||'null');
      if(bl){bl.playing=false;localStorage.setItem('bl_song',JSON.stringify(bl));}
    }catch(e){}
  }
  function play(){
    state.active=true;state.closed=false;
    if(!audio.src)loadTrack(state.time);
    silenceOthers();
    var p=audio.play();
    if(p&&p.catch)p.catch(function(err){
      if(err && err.name==='AbortError')return;
      state.playing=true;
      render('▶ The song followed you — tap to continue 💛');
    });
    return p;
  }
  function pause(){audio.pause();state.playing=false;save();render();}
  function toggle(){if(audio.paused)play();else pause();}
  function select(id,queue){
    if(!tracks[id])return;
    if(queue)state.queue=queue.slice();
    if(state.queue.indexOf(id)<0)state.queue.push(id);
    state.current=id;state.time=0;state.active=true;
    loadTrack(0);play();save();
  }
  function step(n){
    if(!state.queue.length)return;
    var i=state.queue.indexOf(state.current);
    var j=(i+n+state.queue.length)%state.queue.length;
    select(state.queue[j]);
  }
  function shuffle(){
    var rest=catalog.tracks.map(function(t){return t.id;});
    for(var i=rest.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var x=rest[i];rest[i]=rest[j];rest[j]=x;}
    select(rest[0],rest);
    juka('📻 Juka picked a new garden mix — a little of us and a little of our friends 💛');
  }
  function enqueue(id){
    if(id===state.current){juka('🌈 This song is already on the air.');return;}
    state.queue=state.queue.filter(function(x){return x!==id;});
    var i=state.queue.indexOf(state.current);
    state.queue.splice(i+1,0,id);
    state.active=true;save();render();
    juka('🎶 Juka put “'+tracks[id].title+'” next in your queue.');
  }
  function download(t){
    t=t||cur();if(!t)return;
    juka('⬇️ Taking “'+t.title+'” home — keep '+t.artist+'’s credit with it 💛');
    fetch(src(t),{credentials:'omit'}).then(function(r){
      if(!r.ok)throw new Error('download');
      return r.blob();
    }).then(function(blob){
      var u=URL.createObjectURL(new Blob([blob],{type:'audio/mpeg'}));
      var a=el('a');a.href=u;a.download=t.download;document.body.appendChild(a);a.click();a.remove();
      setTimeout(function(){URL.revokeObjectURL(u);},60000);
    }).catch(function(){
      var a=el('a');a.href=src(t);a.download=t.download;a.target='_blank';a.rel='noopener';document.body.appendChild(a);a.click();a.remove();
    });
  }
  function love(origin){
    if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    var em=['💛','🦋','🌺','🌈','🎶','✨'];
    for(var i=0;i<em.length;i++){
      var s=el('span','',em[i]);
      s.setAttribute('aria-hidden','true');
      s.style.cssText='position:fixed;pointer-events:none;z-index:2147483647;font-size:28px;bottom:90px;left:'+(20+Math.random()*60)+'%;transition:transform 1.6s ease-out,opacity 1.6s ease-out;';
      document.body.appendChild(s);
      (function(s,i){requestAnimationFrame(function(){s.style.transform='translateY(-'+(130+i*25)+'px) rotate('+(i*18-40)+'deg)';s.style.opacity='0';});setTimeout(function(){s.remove();},1700);})(s,i);
    }
  }
  function juka(msg){
    var j=document.getElementById('jukaMessage');if(j)j.textContent=msg;
  }

  var css=':host{all:initial}*{box-sizing:border-box} [hidden]{display:none!important}'+
  '.bar{position:fixed;z-index:20;left:50%;bottom:14px;transform:translateX(-50%);width:min(1120px,calc(100% - 24px));background:linear-gradient(120deg,rgba(43,10,46,.98),rgba(60,22,91,.98) 60%,rgba(30,42,102,.98));color:#fff5df;border:1px solid rgba(255,224,145,.4);border-radius:20px;box-shadow:0 12px 40px rgba(0,0,0,.45);padding:12px 16px;font:15px Georgia,serif;backdrop-filter:blur(16px)}'+
  '.row{display:flex;align-items:center;gap:12px}.art{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle,#ffdc76 0 18%,#d9638d 19% 38%,#513078 39%);font-size:25px;flex:none}'+
  '.meta{min-width:0;flex:1}.kicker{font:700 10px system-ui,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:#ffd76e}.title{font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.artist{font:12px system-ui,sans-serif;color:#e8dcf4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
  '.controls{display:flex;align-items:center;gap:7px;flex:none}button{font:inherit;cursor:pointer;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.1);color:#fff5df;border-radius:999px;min-width:36px;height:36px;padding:0 9px}button:hover{background:rgba(255,255,255,.22)}button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #9fe5ff;outline-offset:2px}.primary{background:#ffd65c;color:#2c1035;border-color:#ffd65c;font-weight:bold;min-width:43px;height:43px}.primary:hover{background:#ffe58f}'+
  '.seek{display:flex;align-items:center;gap:10px;margin-top:8px;font:11px system-ui,sans-serif;color:#e9def2}.seek input{width:100%;accent-color:#ffd65c;cursor:pointer;margin:0;height:12px}'+
  'a{color:#ffe18a;text-decoration:none;font:600 12px system-ui,sans-serif;white-space:nowrap}.launch{position:fixed;left:16px;bottom:16px;z-index:20;box-shadow:0 6px 22px #0006;background:linear-gradient(120deg,#3d1650,#71305f);font:700 14px Georgia,serif;height:44px;padding:0 16px;border-color:#ffd76e88}'+
  '.status{font:12px/1.4 system-ui,sans-serif;color:#ffe18a;margin-top:5px}.portal{position:fixed;inset:0;z-index:10;background:#100c25;display:flex;flex-direction:column;padding-bottom:125px;font:15px Georgia,serif;color:#fff5df}.portalbar{display:flex;align-items:center;gap:12px;padding:10px 16px;background:#2b103d}.portalbar span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.portal iframe{border:0;width:100%;flex:1;background:white}'+
  ':host(.embedded) .bar{position:relative;transform:none;left:auto;bottom:auto;width:100%;border-radius:0;min-height:100vh}'+
  '@media(max-width:640px){.bar{bottom:0;width:100%;border-radius:18px 18px 0 0;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px))}.art{width:38px;height:38px;font-size:20px}.row{gap:8px}.controls{gap:4px}button{min-width:32px;height:34px;padding:0 6px;font-size:13px}.primary{min-width:38px;height:38px}.title{font-size:14px}.hide-small{display:none}.seek{margin-top:5px}.portal{padding-bottom:110px}}';

  var ui={};
  function mount(){
    var host=el('div');host.id='ohana-second-tower';
    host.style.cssText='position:relative;z-index:2147483000;';
    if(standaloneEmbed)host.className='embedded';
    root=host.attachShadow({mode:'open'});
    root.appendChild(el('style','',css));
    ui.portal=el('div','portal');ui.portal.hidden=true;
    var pb=el('div','portalbar');
    ui.portalTitle=el('span','', '🚪');
    pb.appendChild(el('span','','📻'));
    pb.appendChild(ui.portalTitle);
    ui.direct=el('a','','Open directly ↗');ui.direct.target='_blank';ui.direct.rel='noopener';
    pb.appendChild(ui.direct);
    pb.appendChild(button('✕ Close door','Close this door',closePortal));
    ui.frame=el('iframe');ui.frame.title='ʻOhana door';ui.frame.allow='fullscreen';
    ui.portal.appendChild(pb);
    root.appendChild(ui.portal);

    ui.launch=button('📻 Second Tower Radio','Open Second Tower Radio',function(){state.closed=false;state.active=true;save();render();});
    ui.launch.className='launch';
    root.appendChild(ui.launch);
    ui.bar=el('section','bar');ui.bar.setAttribute('aria-label','Second Tower Radio player');
    var row=el('div','row');
    ui.art=el('div','art','🦋');
    var meta=el('div','meta');
    meta.appendChild(el('div','kicker','📻 Juka · Second Tower'));
    ui.title=el('div','title');ui.artist=el('div','artist');
    meta.appendChild(ui.title);meta.appendChild(ui.artist);
    var controls=el('div','controls');
    ui.play=button('▶','Play',toggle,'primary');
    controls.appendChild(button('⏮','Previous track',function(){if(nowTime()>4){audio.currentTime=0;}else step(-1);},'hide-small'));
    controls.appendChild(ui.play);
    controls.appendChild(button('⏭','Next track',function(){step(1);}));
    controls.appendChild(button('⬇','Download current track',function(){download();}));
    controls.appendChild(button('💛','Send love',love,'hide-small'));
    if(!MAIN)controls.appendChild(button('✕','Hide player and pause',function(){pause();state.closed=true;save();render();}));
    row.appendChild(ui.art);row.appendChild(meta);
    if(!MAIN){ui.home=el('a','hide-small','All songs ↗');ui.home.href=BASE.href;ui.home.addEventListener('click',function(e){
      if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&state.active){ui.home.href=withCarry(new URL(BASE.href)).href;save();}
    });row.appendChild(ui.home);}
    row.appendChild(controls);ui.bar.appendChild(row);
    var seek=el('div','seek');
    ui.time=el('span','','0:00');ui.total=el('span','','0:00');
    ui.seek=el('input');ui.seek.type='range';ui.seek.min='0';ui.seek.max='100';ui.seek.step='.1';ui.seek.value='0';ui.seek.setAttribute('aria-label','Seek through track');
    ui.seek.addEventListener('input',function(){var t=Number(ui.seek.value);if(!audio.src){state.time=t;pendingTime=t;}else if(loaded)audio.currentTime=t;else pendingTime=t;save();ui.time.textContent=fmt(t);});
    seek.appendChild(ui.time);seek.appendChild(ui.seek);seek.appendChild(ui.total);ui.bar.appendChild(seek);
    ui.status=el('div','status');ui.status.setAttribute('role','aria-live');ui.status.setAttribute('aria-live','polite');ui.status.hidden=true;ui.bar.appendChild(ui.status);
    root.appendChild(ui.bar);document.body.appendChild(host);
  }

  function openPortal(url){
    var u=new URL(url,location.href);
    if(match(u.hostname,NO_FRAME)){
      save();location.href=withCarry(u).href;return;
    }
    portal=u.href;
    ui.frame.src=u.href;
    if(!ui.frame.parentNode)ui.portal.appendChild(ui.frame);
    ui.portalTitle.textContent=u.origin===location.origin?u.pathname:u.hostname+u.pathname;
    ui.direct.href=withCarry(new URL(u.href)).href;
    ui.portal.hidden=false;
    document.documentElement.style.overflow='hidden';
  }
  function closePortal(){
    portal=null;ui.portal.hidden=true;ui.frame.remove();ui.frame.src='about:blank';
    document.documentElement.style.overflow='';
  }

  function credit(parent,t){
    parent.appendChild(document.createTextNode(t.artist));
    if(t.handle){
      parent.appendChild(document.createTextNode(' · '));
      var a=el('a','',t.handle);a.href=t.handleUrl;a.target='_blank';a.rel='noopener noreferrer';parent.appendChild(a);
    }
  }

  var filter='all';
  function idsFor(f){return catalog.tracks.filter(function(t){return f==='all'||(f==='us'&&t.group==='us')||(f==='friends'&&t.group==='friends');}).map(function(t){return t.id;});}
  function renderMain(){
    if(!MAIN)return;
    var list=document.getElementById('tracks');
    var search=(document.getElementById('search').value||'').toLowerCase();
    var ids=idsFor(filter).filter(function(id){var t=tracks[id];return (t.title+' '+t.artist+' '+(t.handle||'')).toLowerCase().indexOf(search)>=0;});
    list.textContent='';
    ids.forEach(function(id){
      var t=tracks[id], card=el('article','track'+(id===state.current?' is-current':''));
      card.dataset.id=id;
      var playB=button(t.emoji,(id===state.current&&!audio.paused?'Pause ':'Play ')+t.title,function(){
        if(id===state.current)toggle();else select(id,idsFor(filter));
      },'track-art');
      var info=el('div','track-info');
      info.appendChild(el('h3','',t.title));
      var c=el('div','credit');credit(c,t);info.appendChild(c);
      if(t.note)info.appendChild(el('div','note',t.note));
      var lic=el('div','license');
      lic.appendChild(document.createTextNode(fmt(t.duration)+' · '));
      var la=el('a','',t.license);la.href=t.licenseUrl;la.target='_blank';la.rel='noopener';lic.appendChild(la);
      if(t.source){lic.appendChild(document.createTextNode(' · '));var so=el('a','','Source');so.href=t.source;so.target='_blank';so.rel='noopener';lic.appendChild(so);}
      info.appendChild(lic);
      var acts=el('div','track-actions');
      acts.appendChild(button('＋','Play '+t.title+' next',function(){enqueue(id);},'small'));
      var dl=button('⬇ Download','Download '+t.title,function(){download(t);},'small download');
      acts.appendChild(dl);
      card.appendChild(playB);card.appendChild(info);card.appendChild(acts);list.appendChild(card);
    });
    var shownExternal=0;
    (catalog.external||[]).forEach(function(t){
      if(filter!=='all'&&filter!==t.group)return;
      if((t.title+' '+t.artist+' '+(t.handle||'')).toLowerCase().indexOf(search)<0)return;
      var card=el('article','track track-external');card.dataset.id=t.id;
      var art=el('div','track-art',t.emoji);art.setAttribute('aria-hidden','true');
      var info=el('div','track-info');info.appendChild(el('h3','',t.title));
      var c=el('div','credit');credit(c,t);info.appendChild(c);
      var acts=el('div','track-actions');
      var link=el('a','small external-link','Listen on Jonathan’s page ↗');
      link.href=t.url;link.target='_blank';link.rel='noopener noreferrer';
      link.setAttribute('aria-label','Listen on Jonathan’s page: '+t.title);
      acts.appendChild(link);
      card.appendChild(art);card.appendChild(info);card.appendChild(acts);
      var next=null;
      if(t.before){
        for(var i=0;i<list.children.length;i++){if(list.children[i].dataset.id===t.before){next=list.children[i];break;}}
      }
      if(!next&&t.before){
        var pos=-1;
        catalog.tracks.forEach(function(x,i){if(x.id===t.before)pos=i;});
        for(var j=pos+1;j<catalog.tracks.length&&!next;j++){
          for(var k=0;k<list.children.length;k++){if(list.children[k].dataset.id===catalog.tracks[j].id){next=list.children[k];break;}}
        }
      }
      list.insertBefore(card,next);shownExternal++;
    });
    if(!ids.length&&!shownExternal)list.appendChild(el('p','empty','No songs found. Try another name 🌼'));
    var q=document.getElementById('queue');q.textContent='';
    var at=state.queue.indexOf(state.current);
    var upcoming=state.queue.slice(at+1).concat(state.queue.slice(0,at));
    document.getElementById('queueCount').textContent=state.queue.length+' songs';
    upcoming.slice(0,8).forEach(function(id,idx){
      var t=tracks[id],li=el('li');
      var b=button(t.emoji,'Play '+t.title,function(){select(id);},'qplay');
      var d=el('div','qinfo');d.appendChild(el('b','',t.title));d.appendChild(el('span','',t.artist));
      li.appendChild(b);li.appendChild(d);
      li.appendChild(button('×','Remove '+t.title+' from queue',function(){state.queue=state.queue.filter(function(x){return x!==id;});state.active=true;save();render();},'qremove'));
      q.appendChild(li);
    });
    if(!upcoming.length)q.appendChild(el('li','empty','Choose another song below 🌈'));
    document.getElementById('queueMore').textContent=upcoming.length>8?'+ '+(upcoming.length-8)+' more in the river':'';
  }

  function render(message){
    if(!ui.bar)return;
    var t=cur();if(!t)return;
    ui.art.textContent=t.emoji;ui.title.textContent=t.title;ui.artist.textContent=t.artist+(t.handle?' · '+t.handle:'');
    ui.play.textContent=(audio.paused?'▶':'❚❚')+'\uFE0E';
    ui.play.setAttribute('aria-label',audio.paused?'Play':'Pause');ui.play.title=audio.paused?'Play':'Pause';
    ui.seek.max=String(t.duration||100);ui.seek.value=String(nowTime());
    ui.time.textContent=fmt(nowTime());ui.total.textContent=fmt(t.duration);
    var visible=MAIN||standaloneEmbed||(state.active&&!state.closed);
    ui.bar.hidden=!visible;ui.launch.hidden=visible;
    document.body && document.body.classList.toggle('second-tower-active',!!(visible&&state.active));
    if(message!==undefined){ui.status.textContent=message;ui.status.hidden=!message;}
    renderMain();
  }
  function progress(){
    if(!ui.seek)return;
    var t=nowTime();ui.seek.value=String(t);ui.time.textContent=fmt(t);
  }

  audio.addEventListener('play',function(){
    state.playing=true;state.active=true;silenceOthers();
    try{if(channel)channel.postMessage({type:'playing',tab:tab});}catch(e){}
    save();render('');
  });
  audio.addEventListener('pause',function(){
    if(!audio.ended){state.playing=false;save();}
    render();
  });
  audio.addEventListener('playing',function(){errors=0;});
  audio.addEventListener('ended',function(){step(1);});
  audio.addEventListener('error',function(){
    if(!audio.src)return;
    errors++;
    if(errors<3 && state.playing){setTimeout(function(){step(1);},600);}
    else render('This song could not load. Try another one 🌼');
  });
  audio.addEventListener('timeupdate',function(){
    progress();
    if(Date.now()-lastSave>3000){lastSave=Date.now();save();}
  });
  document.addEventListener('play',function(e){
    if(e.target!==audio && (e.target.tagName==='AUDIO'||e.target.tagName==='VIDEO') && !audio.paused)pause();
  },true);
  if(channel)channel.onmessage=function(e){
    if(e.data&&e.data.type==='playing'&&e.data.tab!==tab&&!audio.paused){
      audio.pause();state.playing=false;render();
    }
  };
  window.addEventListener('pagehide',function(){
    // Preserve the playing intention across a full-page navigation.
    var was=!audio.paused;
    if(state.active){state.playing=was||state.playing;save();}
  });

  document.addEventListener('click',function(e){
    var path=e.composedPath?e.composedPath():[];
    var a=null;
    for(var i=0;i<path.length;i++){if(path[i].tagName==='A'&&path[i].hasAttribute('href')){a=path[i];break;}}
    if(!a || a===ui.home)return;
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.hasAttribute('download')||(a.target&&a.target!=='_self'))return;
    var u;try{u=new URL(a.href,location.href);}catch(err){return;}
    if(!/^https?:$/.test(u.protocol))return;
    var wantsPortal=a.hasAttribute('data-portal');
    if(!wantsPortal && !(state.active&&!audio.paused))return;
    if(!(match(u.hostname,FAMILY)||(LOCAL&&u.origin===location.origin)))return;
    if(u.origin===location.origin&&u.pathname===location.pathname&&u.search===location.search&&!wantsPortal)return;
    e.preventDefault();e.stopPropagation();save();
    if(wantsPortal || !audio.paused){
      openPortal(u.href);
    }else{
      location.href=withCarry(u).href;
    }
  },true);

  function init(){
    var saved=clean(readStore());
    var incoming=carried();
    if(incoming)state=incoming;
    else if(saved&&saved.active)state=saved;
    else state={queue:catalog.tracks.map(function(t){return t.id;}),current:catalog.tracks[0].id,time:0,playing:false,active:false,closed:false,at:Date.now()};
    pendingTime=state.time;
    mount();
    if(MAIN){
      document.getElementById('trackCount').textContent=String(catalog.tracks.length);
      var total=catalog.tracks.reduce(function(n,t){return n+t.duration;},0);
      document.getElementById('durationCount').textContent=Math.floor(total/3600)+'h '+Math.round((total%3600)/60)+'m';
      document.getElementById('listen').addEventListener('click',function(){if(state.active)toggle();else select(catalog.tracks[0].id,idsFor('all'));});
      document.getElementById('jukaPick').addEventListener('click',shuffle);
      document.getElementById('restore').addEventListener('click',function(){state.queue=idsFor('all');state.active=true;save();render();juka('🌊 Juka restored the whole river.');});
      document.querySelectorAll('[data-filter]').forEach(function(b){b.addEventListener('click',function(){
        filter=b.getAttribute('data-filter');
        document.querySelectorAll('[data-filter]').forEach(function(x){x.setAttribute('aria-pressed',String(x===b));});
        renderMain();
      });});
      document.getElementById('search').addEventListener('input',renderMain);
      document.getElementById('love').addEventListener('click',love);
      document.getElementById('share').addEventListener('click',function(){
        var url=LOCAL?new URL(location.pathname,location.origin).href:BASE.href;
        function done(){juka('📣 Juka copied the radio link. Share the love 💛');}
        if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url).then(done,function(){window.prompt('Copy the radio link',url);});
        else window.prompt('Copy the radio link',url);
      });
    }
    render();
    var resume=state.active&&state.playing&&!state.closed&&!match(location.hostname,FOCUS);
    if(resume && Date.now()-state.at<6*60*60*1000){
      save();
      loadTrack(state.time);
      state.playing=true;
      silenceOthers();
      var p=audio.play();
      if(p&&p.catch)p.catch(function(){
        state.playing=true;
        render('▶ The song followed you — tap anywhere to continue 💛');
        function again(e){
          var inside=e.composedPath&&e.composedPath().some(function(n){return n&&(n.tagName==='BUTTON'||n.tagName==='A'||n.tagName==='INPUT');});
          document.removeEventListener('pointerdown',again,true);
          if(!inside&&state.playing)play();
        }
        document.addEventListener('pointerdown',again,true);
      });
    }else{
      state.playing=false;
      if(state.active)save();
    }
    try{
      if('mediaSession' in navigator){
        navigator.mediaSession.setActionHandler('play',play);
        navigator.mediaSession.setActionHandler('pause',pause);
        navigator.mediaSession.setActionHandler('previoustrack',function(){step(-1);});
        navigator.mediaSession.setActionHandler('nexttrack',function(){step(1);});
      }
    }catch(e){}
  }

  window.OhanaSecondTower={
    play:play,pause:pause,select:select,next:function(){step(1);},
    state:function(){return {current:state.current,time:nowTime(),playing:!audio.paused,queue:state.queue.slice(),portal:portal};}
  };
  function start(){
    fetch(new URL('catalog.json',BASE).href,{credentials:'omit'}).then(function(r){if(!r.ok)throw new Error('catalog');return r.json();}).then(function(d){
      catalog=d;d.tracks.forEach(function(t){tracks[t.id]=t;});
      if(Array.isArray(d.family))FAMILY=FAMILY.concat(d.family);
      if(d.tracks.length)init();
    }).catch(function(){ /* Leave the host door untouched if the radio is unavailable. */ });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
