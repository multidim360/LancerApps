"use strict";

// Stile e struttura HTML del tour pubblicato (usati da entrambe le esportazioni)
var VIEWER_CSS = String.raw`
:root{--bg:#f2f2f4;--panel-bg:rgba(255,255,255,0.9);--panel-bg-2:rgba(255,255,255,0.97);--text:#111114;--muted:#63636b;--accent:#2f7dfa;--accent-text:#ffffff;--border:rgba(0,0,0,0.12);--shadow:rgba(0,0,0,0.18);--thumb-border:rgba(0,0,0,0.15);--thumb-active:#2f7dfa;}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--bg:#0b0b0d;--panel-bg:rgba(24,24,28,0.88);--panel-bg-2:rgba(30,30,35,0.97);--text:#f2f2f4;--muted:#a3a3ab;--accent:#4f9cff;--accent-text:#0b0b0d;--border:rgba(255,255,255,0.14);--shadow:rgba(0,0,0,0.5);--thumb-border:rgba(255,255,255,0.18);--thumb-active:#4f9cff;}}
:root[data-theme="dark"]{--bg:#0b0b0d;--panel-bg:rgba(24,24,28,0.88);--panel-bg-2:rgba(30,30,35,0.97);--text:#f2f2f4;--muted:#a3a3ab;--accent:#4f9cff;--accent-text:#0b0b0d;--border:rgba(255,255,255,0.14);--shadow:rgba(0,0,0,0.5);--thumb-border:rgba(255,255,255,0.18);--thumb-active:#4f9cff;}
*{box-sizing:border-box;}
html,body{margin:0;padding:0;width:100%;height:100%;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;overflow:hidden;-webkit-tap-highlight-color:transparent;}
#app{position:fixed;inset:0;width:100%;height:100%;}
#viewer{position:absolute;inset:0;touch-action:none;cursor:grab;}
#viewer.dragging{cursor:grabbing;}
#viewer canvas{display:block;width:100%;height:100%;}
#topbar{position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top)) 12px 10px 12px;z-index:10;pointer-events:none;}
#topbar .spacer{flex:1;}
.icon-btn{pointer-events:auto;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:var(--panel-bg);border:1px solid var(--border);color:var(--text);font-size:1.2rem;cursor:pointer;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 2px 8px var(--shadow);transition:background 0.15s ease, transform 0.1s ease;}
.icon-btn:active{transform:scale(0.94);}
.icon-btn.active{background:var(--accent);color:var(--accent-text);border-color:var(--accent);}
.icon-btn svg{width:20px;height:20px;}
#title-badge{pointer-events:auto;max-width:46vw;padding:10px 14px;border-radius:12px;background:var(--panel-bg);border:1px solid var(--border);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-size:0.85rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 2px 8px var(--shadow);}
#hint{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:var(--panel-bg-2);border:1px solid var(--border);border-radius:14px;padding:14px 20px;font-size:0.9rem;text-align:center;max-width:80vw;z-index:8;box-shadow:0 4px 20px var(--shadow);transition:opacity 0.4s ease;pointer-events:none;}
#hint.hidden{opacity:0;}
#thumbbar-wrap{position:absolute;left:0;right:0;bottom:0;padding:10px 10px calc(10px + env(safe-area-inset-bottom)) 10px;z-index:10;background:linear-gradient(to top, var(--shadow), transparent);}
#thumbbar{display:flex;gap:8px;overflow-x:auto;padding:4px 2px;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch;}
#thumbbar::-webkit-scrollbar{height:4px;}
#thumb-row{display:flex;align-items:center;gap:6px;}
#thumbbar{flex:1;min-width:0;}
.thumb-nav{flex:0 0 auto;width:34px;height:52px;border-radius:10px;padding:0;background:var(--panel-bg);border:1px solid var(--border);color:var(--text);font-size:1.5rem;line-height:1;cursor:pointer;touch-action:none;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 2px 8px var(--shadow);user-select:none;-webkit-user-select:none;}
.thumb-nav:active:not(:disabled){transform:scale(0.94);}
.thumb-nav:disabled{opacity:0.35;cursor:default;}
.thumb{position:relative;flex:0 0 auto;width:74px;height:52px;border-radius:10px;overflow:hidden;border:2px solid var(--thumb-border);cursor:pointer;scroll-snap-align:start;background:#000;}
.thumb.active{border-color:var(--thumb-active);}
.thumb img{width:100%;height:100%;object-fit:cover;display:block;opacity:0.9;}
.thumb .thumb-label{position:absolute;left:0;right:0;bottom:0;padding:2px 4px;font-size:0.55rem;background:rgba(0,0,0,0.55);color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
#loading{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:var(--bg);z-index:20;flex-direction:column;gap:10px;}
#loading.show{display:flex;}
.spinner{width:34px;height:34px;border-radius:50%;border:3px solid var(--border);border-top-color:var(--accent);animation:spin 0.8s linear infinite;}
@keyframes spin{to{transform:rotate(360deg);}}
#hotspotLayer{position:absolute;inset:0;z-index:6;pointer-events:none;}
.hotspot-marker{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;cursor:pointer;z-index:1;}
.hotspot-pin{width:26px;height:26px;border-radius:50%;background:var(--accent);border:3px solid #fff;box-shadow:0 2px 10px rgba(0,0,0,0.4), 0 0 0 6px rgba(47,125,250,0.22);position:relative;}
.hotspot-pin::after{content:"";position:absolute;inset:0;border-radius:50%;animation:hs-pulse 1.8s ease-out infinite;border:2px solid var(--accent);}
@keyframes hs-pulse{0%{transform:scale(1);opacity:0.7;}100%{transform:scale(2.2);opacity:0;}}
.hotspot-tip{position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.75);color:#fff;padding:5px 10px;border-radius:8px;font-size:0.75rem;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity 0.15s ease;max-width:220px;overflow:hidden;text-overflow:ellipsis;}
.hotspot-marker:hover .hotspot-tip{opacity:1;}
#apFade{position:absolute;inset:0;width:100%;height:100%;z-index:7;pointer-events:none;opacity:0;}
#loading.soft{background:transparent;pointer-events:none;}
#errbar{position:absolute;left:10px;right:10px;bottom:calc(86px + env(safe-area-inset-bottom));z-index:30;display:flex;flex-direction:column;gap:8px;pointer-events:none;}
.errmsg{pointer-events:auto;position:relative;background:rgba(170,32,32,0.96);color:#fff;border-radius:12px;padding:10px 38px 10px 14px;font-size:0.8rem;line-height:1.35;box-shadow:0 4px 16px rgba(0,0,0,0.4);}
.errmsg b{display:block;margin-bottom:2px;}
.errmsg .x{position:absolute;top:6px;right:8px;width:24px;height:24px;line-height:24px;text-align:center;font-size:1rem;cursor:pointer;opacity:0.9;}
#fatal{position:absolute;inset:0;z-index:40;display:none;align-items:center;justify-content:center;padding:24px;background:var(--bg);}
#fatal.show{display:flex;}
#fatal .card{max-width:430px;background:var(--panel-bg-2);border:1px solid var(--border);border-radius:16px;padding:22px;text-align:center;line-height:1.45;}
#fatal h2{margin:0 0 8px 0;font-size:1.1rem;}
#fatal p{margin:0 0 8px 0;font-size:0.9rem;color:var(--muted);}
#zoomCtl{--zh:110px;position:absolute;right:12px;top:50%;transform:translateY(-50%);z-index:10;display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px;border-radius:14px;background:var(--panel-bg);border:1px solid var(--border);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);}
.zbtn{width:40px;height:40px;padding:0;border:none;border-radius:10px;background:transparent;color:var(--text);font-size:1.4rem;line-height:1;cursor:pointer;touch-action:manipulation;}
.zbtn:active{transform:scale(0.92);}
.zval{height:26px;font-size:0.68rem;color:var(--muted);}
#zoomTrack{position:relative;width:40px;height:var(--zh);}
#zoomSlider{position:absolute;left:50%;top:50%;width:var(--zh);height:28px;margin:0;transform:translate(-50%,-50%) rotate(-90deg);touch-action:manipulation;accent-color:var(--accent);}
@media (max-height:560px){#zoomCtl{--zh:56px;}.zbtn{width:34px;height:34px;}}
@media (max-height:430px){#zoomTrack{display:none;}}
`;

var VIEWER_BODY = String.raw`
<noscript><div style="position:fixed;inset:0;z-index:99;display:flex;align-items:center;justify-content:center;padding:24px;background:#fff;color:#111;font-family:sans-serif;text-align:center"><div><h2>Questo tour 360° non può partire qui</h2><p>Serve JavaScript, che in questo visualizzatore non è attivo (succede, per esempio, nell anteprima di WhatsApp o dell app File).</p><p><b>Apri il file con Safari o Chrome</b>, oppure usa il link del tour se te lo hanno inviato.</p></div></div></noscript>
<div id="app">
  <div id="viewer"></div>
  <div id="hotspotLayer"></div>
  <canvas id="apFade"></canvas>
  <div id="topbar">
    <div id="title-badge">—</div>
    <div class="spacer"></div>
    <div class="icon-btn" id="apPlayBtn" title="Avvia tour automatico">▶</div>
    <div class="icon-btn" id="autoBtn" title="Rotazione automatica">↻</div>
    <div class="icon-btn" id="fsBtn" title="Schermo intero">⛶</div>
  </div>
  <div id="hint">👆 Trascina per guardarti intorno · tocca i pallini per spostarti</div>
  <div id="thumbbar-wrap"><div id="thumb-row"><button class="thumb-nav" id="thumbPrev" title="Indietro">‹</button><div id="thumbbar"></div><button class="thumb-nav" id="thumbNext" title="Avanti">›</button></div></div>
  <div id="loading"><div class="spinner"></div></div>
  <div id="zoomCtl"><button class="zbtn" id="zoomIn" title="Zoom avanti">+</button><div id="zoomTrack"><input type="range" id="zoomSlider" min="-1" max="1" step="0.01" value="0" title="Zoom · allontanati per vedere la curvatura della sfera"></div><button class="zbtn" id="zoomOut" title="Zoom indietro">−</button><button class="zbtn zval" id="zoomVal" title="Ripristina lo zoom">1.0×</button></div>
  <div id="errbar"></div>
  <div id="fatal"><div class="card"><h2 id="fatalT"></h2><p id="fatalM"></p><p id="fatalH"></p></div></div>
</div>
`;
