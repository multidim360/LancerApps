"use strict";

// ---------- Video del tour (360°) ----------
var VMOV = { cw:['↻ Rotazione oraria',1,0], ccw:['↺ Rotazione antioraria',-1,0], ur:['↗ Diagonale alto-destra',1,1], ul:['↖ Diagonale alto-sinistra',-1,1], dr:['↘ Diagonale basso-destra',1,-1], dl:['↙ Diagonale basso-sinistra',-1,-1], up:['⬆ Verso l’alto',0,1], down:['⬇ Verso il basso',0,-1], still:['• Fermo',0,0] };
var vidCfg = { steps: [], dur: 10, mov: 'cw', sweep: 120, speed: 0, fmt: 'mp4', trType: 'dissolve', trDur: 1.5, res: '1920x1080' };
function vNum(v, d, a, b){ v = parseFloat(v); return isNaN(v) ? d : Math.max(a, Math.min(b, v)); }
function vidSync(){
  var seen = {}, out = [];
  vidCfg.steps.forEach(function(s){ if (s && panoById(s.pano) && !seen[s.pano]){ seen[s.pano] = 1; out.push(s); } });
  panos.forEach(function(p){ if (!seen[p.id]) out.push({ pano: p.id, on: true, dur: vidCfg.dur, mov: vidCfg.mov, spd: 0, lon: (typeof p.startLon === 'number') ? p.startLon : 0, lat: (typeof p.startLat === 'number') ? p.startLat : 0 }); });
  vidCfg.steps = out;
}
function vidLoad(v){
  vidCfg = { steps: [], dur: 10, mov: 'cw', sweep: 120, speed: 0, fmt: 'mp4', trType: 'dissolve', trDur: 1.5, res: '1920x1080' };
  if (!v || typeof v !== 'object') return;
  vidCfg.dur = vNum(v.dur, 10, 2, 120); vidCfg.mov = VMOV[v.mov] ? v.mov : 'cw'; vidCfg.sweep = vNum(v.sweep, 120, 10, 720); vidCfg.speed = vNum(v.speed, 0, 0, 360); vidCfg.fmt = v.fmt === 'webm' ? 'webm' : 'mp4';
  vidCfg.trType = ['dissolve','black','slide','zoom','none'].indexOf(v.trType) >= 0 ? v.trType : 'dissolve';
  vidCfg.trDur = vNum(v.trDur, 1.5, 0.2, 5); vidCfg.res = /^\d+x\d+$/.test(v.res) ? v.res : '1920x1080';
  vidCfg.steps = (Array.isArray(v.steps) ? v.steps : []).filter(function(s){ return s && panoById(s.pano); }).map(function(s){
    return { pano: s.pano, on: s.on !== false, dur: vNum(s.dur, 10, 2, 120), mov: VMOV[s.mov] ? s.mov : 'cw', spd: vNum(s.spd, 0, 0, 360), lon: vNum(s.lon, 0, -100000, 100000), lat: vNum(s.lat, 0, -85, 85) };
  });
}
var vr = null, vRedraw = null;
function vEngine(){
  if (vr) return vr;
  var r = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(80, 16 / 9, 1, 1100);
  var g = new THREE.SphereGeometry(500, 64, 40); g.scale(-1, 1, 1);
  var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); sc.add(m);
  vr = { r: r, sc: sc, cam: cam, m: m, tex: {}, busy: {}, bad: {}, want: {} };
  return vr;
}
function vEnsure(id){
  var e = vEngine(), p = panoById(id);
  if (!p || e.tex[id] || e.busy[id] || e.bad[id]) return;
  e.busy[id] = 1;
  function build(src, sw, sh){
    var w = Math.min(sw, 4096, e.r.capabilities.maxTextureSize), h = Math.round(w * sh / sw), c = document.createElement('canvas');
    c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0, w, h);
    var t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    e.tex[id] = t; e.busy[id] = 0;
    var ks = Object.keys(e.tex);
    if (ks.length > 4){ for (var i = 0; i < ks.length; i++){ if (!e.want[ks[i]] && ks[i] !== id){ e.tex[ks[i]].dispose(); delete e.tex[ks[i]]; break; } } }
    if (vRedraw) vRedraw();
  }
  function fail(){ e.busy[id] = 0; e.bad[id] = 1; if (vRedraw) vRedraw(); }
  function viaImg(){
    var im = new Image();
    im.onload = function(){ try { build(im, im.naturalWidth, im.naturalHeight); } catch (x){ fail(); } };
    im.onerror = fail; im.src = p.url;
  }
  if (window.createImageBitmap){
    createImageBitmap(p.file).then(function(bm){ try { build(bm, bm.width, bm.height); if (bm.close) bm.close(); } catch (x){ fail(); } }).catch(viaImg);
  } else viaImg();
}
function openVideoModal(){
  if (!panos.length){ flashHint('Importa prima delle immagini', 2500); return; }
  vidSync();
  var sel = 0, drag = null, rec = null, playing = false, raf = 0, chunks = [], mime = '', fellBack = false, cv, cx, list, el = {};
  function $v(id){ return document.getElementById(id); }
  function msg(t){ var m = $v('vMsg'); if (m) m.textContent = t; }
  function dims(full){ var p = vidCfg.res.split('x'), w = +p[0], h = +p[1]; if (!full){ var k = 640 / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); } return [w, h]; }
  function setRes(full){ var d = dims(full), e = vEngine(); cv.width = d[0]; cv.height = d[1]; e.r.setSize(d[0], d[1], false); e.cam.aspect = d[0] / d[1]; e.cam.updateProjectionMatrix(); }
  function on(){ return vidCfg.steps.filter(function(s){ return s.on && panoById(s.pano); }); }
  function view(s, lt){ var f = Math.max(0, Math.min(1, lt / s.dur)), m = VMOV[s.mov], sw = s.spd > 0 ? s.spd * s.dur : (vidCfg.speed > 0 ? vidCfg.speed * s.dur : vidCfg.sweep); return [s.lon + m[1] * sw * f, Math.max(-85, Math.min(85, s.lat + m[2] * Math.min(35, sw * 0.3) * f))]; }
  function drawScene(s, lt, alpha, dx, zoom){
    var e = vEngine(); e.want[s.pano] = 1; vEnsure(s.pano);
    var t = e.tex[s.pano]; if (!t) return false;
    var v = view(s, lt), y = v[0] * Math.PI / 180, ph = (90 - v[1]) * Math.PI / 180;
    e.m.material.map = t; e.m.material.needsUpdate = true;
    e.cam.lookAt(500 * Math.sin(ph) * Math.cos(y), 500 * Math.cos(ph), 500 * Math.sin(ph) * Math.sin(y));
    e.r.render(e.sc, e.cam);
    var W = cv.width, H = cv.height;
    cx.save(); cx.globalAlpha = alpha; cx.translate(W / 2 + dx * W, H / 2); cx.scale(zoom, zoom); cx.drawImage(e.r.domElement, -W / 2, -H / 2, W, H); cx.restore();
    return true;
  }
  function layout(a){
    var T = 0; if (vidCfg.trType !== 'none') T = Math.min(vidCfg.trDur, Math.min.apply(null, a.map(function(s){ return s.dur; })) / 2);
    var st = [], t = 0; a.forEach(function(s){ st.push(t); t += s.dur - T; });
    return { st: st, T: T, total: t + T };
  }
  function frame(t, a, L){
    var W = cv.width, H = cv.height, ty = vidCfg.trType, act = [], e = vEngine(); e.want = {};
    cx.fillStyle = '#000'; cx.fillRect(0, 0, W, H);
    a.forEach(function(s, i){ if (t >= L.st[i] && (t < L.st[i] + s.dur || i === a.length - 1)) act.push(i); });
    if (a[act[0] + 1]) e.want[a[act[0] + 1].pano] = 1; if (a[act[0] + 2]) vEnsure(a[act[0] + 2].pano);
    if (a[act[0] + 1]) vEnsure(a[act[0] + 1].pano);
    if (act.length === 1) return drawScene(a[act[0]], t - L.st[act[0]], 1, 0, 1);
    var A = a[act[0]], B = a[act[1]], p = Math.max(0, Math.min(1, (t - L.st[act[1]]) / L.T)), la = t - L.st[act[0]], lb = t - L.st[act[1]];
    if (ty === 'dissolve') return drawScene(A, la, 1, 0, 1) && drawScene(B, lb, p, 0, 1);
    if (ty === 'black') return p < 0.5 ? drawScene(A, la, 1 - 2 * p, 0, 1) : drawScene(B, lb, 2 * p - 1, 0, 1);
    if (ty === 'slide') return drawScene(A, la, 1, -p, 1) && drawScene(B, lb, 1, 1 - p, 1);
    return drawScene(A, la, 1 - p, 0, 1 + p * 0.5) && drawScene(B, lb, p, 0, 1.25 - p * 0.25);
  }
  function still(){
    if (playing) return; var s = vidCfg.steps[sel]; if (!s || !cv) return;
    var e = vEngine(); e.want = {}; cx.fillStyle = '#000'; cx.fillRect(0, 0, cv.width, cv.height); drawScene(s, 0, 1, 0, 1);
  }
  vRedraw = function(){ if (cv && document.body.contains(cv)) still(); };
  function setBtns(){ $v('vPlay').textContent = playing ? '■ Ferma' : '▶ Anteprima'; $v('vRec').disabled = playing; $v('vPg').style.width = '0'; }
  function finish(save){
    playing = false; cancelAnimationFrame(raf);
    var r = rec; rec = null;
    function restore(){ if (!document.body.contains(cv)) return; setRes(false); setBtns(); still(); }
    if (r && r.state !== 'inactive'){
      r.onstop = function(){
        if (save){
          var ext = mime.indexOf('mp4') >= 0 ? 'mp4' : 'webm', blob = new Blob(chunks, { type: mime || 'video/webm' });
          if (!blob.size){ msg('La registrazione è vuota: prova con un formato più piccolo (es. 1280×720) o con Chrome/Edge.'); restore(); return; }
          var u = URL.createObjectURL(blob), a = document.createElement('a');
          a.href = u; a.download = 'video-tour360.' + ext; document.body.appendChild(a); a.click(); a.remove();
          var lk = $v('vLink'); if (lk){ lk.innerHTML = '<a style="color:var(--accent)" download="video-tour360.' + ext + '" href="' + u + '">⬇ Scarica il video (' + ext.toUpperCase() + ', ' + (blob.size / 1048576).toFixed(1) + ' MB)</a>'; }
          msg('Video pronto. Se il download non è partito, tocca il link qui sopra.' + (fellBack ? ' Questo browser non supporta la registrazione in MP4: il video è stato salvato in WebM.' : ''));
        }
        restore();
      };
      setTimeout(function(){ r.stop(); }, save ? 400 : 0);
    } else restore();
  }
  function run(record){
    if (playing){ finish(false); return; }
    var a = on(); if (!a.length){ msg('Seleziona almeno una scena.'); return; }
    if (record && (!window.MediaRecorder || !cv.captureStream)){ msg('Questo browser non supporta l’esportazione video: usa Chrome, Edge o Safari recente.'); return; }
    var L = layout(a), t = 0, last = 0;
    function bad(arr){ var b = arr.filter(function(s){ return vEngine().bad[s.pano]; })[0]; if (!b) return false; msg('Impossibile leggere l’immagine «' + panoById(b.pano).name + '»: escludila dalla sequenza.'); finish(false); return true; }
    playing = true; setBtns(); $v('vRec').disabled = true; $v('vPlay').textContent = '■ Ferma';
    setRes(record);
    function tick(now){
      if (!playing) return;
      if (!document.body.contains(cv)){ if (rec && rec.state !== 'inactive'){ rec.onstop = null; rec.stop(); } playing = false; return; }
      var ok;
      try { ok = frame(Math.max(0, t), a, L); } catch (err){ msg('Errore anteprima: ' + (err && err.message ? err.message : err)); finish(false); return; }
      if (!ok && bad(a)) return;
      if (!ok){ last = now; msg('Carico le immagini…'); raf = requestAnimationFrame(tick); return; }
      t += Math.max(0, Math.min((now - last) / 1000, 0.1)); last = Math.max(last, now);
      $v('vPg').style.width = Math.min(100, t / L.total * 100) + '%';
      if (record) msg('Registrazione… ' + Math.round(t) + ' / ' + Math.round(L.total) + ' s');
      if (t >= L.total){ finish(record); return; }
      raf = requestAnimationFrame(tick);
    }
    (function wait(){
      if (!playing) return;
      if (bad(a)) return;
      if (!frame(0, a, L)){ msg('Carico le immagini…'); setTimeout(wait, 80); return; }
      if (record){
        var wm = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'], mp = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1', 'video/mp4;codecs=h264', 'video/mp4'];
        mime = (vidCfg.fmt === 'mp4' ? mp.concat(wm) : wm.concat(mp)).filter(function(m){ return MediaRecorder.isTypeSupported(m); })[0] || '';
        fellBack = vidCfg.fmt === 'mp4' && mime.indexOf('mp4') < 0;
        chunks = [];
        try {
          var stream = cv.captureStream(30);
          try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 12e6 } : {}); }
          catch (e1){ rec = new MediaRecorder(stream); mime = rec.mimeType || ''; }
          rec.ondataavailable = function(ev){ if (ev.data && ev.data.size) chunks.push(ev.data); };
          rec.onerror = function(ev){ msg('Errore del registratore: ' + ((ev && ev.error && ev.error.message) || 'sconosciuto')); };
          rec.start(500);
        } catch (err){ rec = null; msg('Impossibile avviare la registrazione: ' + (err && err.message ? err.message : err)); finish(false); return; }
      }
      last = performance.now(); raf = requestAnimationFrame(tick);
    })();
  }
  function fmtLon(v){ return Math.round((((v + 180) % 360 + 360) % 360 - 180) * 10) / 10; }
  function rebuild(){
    list.innerHTML = '';
    vidCfg.steps.forEach(function(s, i){
      var p = panoById(s.pano), d = document.createElement('div');
      d.className = 'vrow'; d.style.cssText = 'display:grid;grid-template-columns:18px 56px 1fr auto;gap:6px;align-items:center;padding:6px;margin-bottom:6px;border-radius:10px;cursor:pointer;border:2px solid ' + (i === sel ? 'var(--accent)' : 'var(--border)') + ';opacity:' + (s.on ? 1 : 0.5);
      d.innerHTML = '<input type="checkbox"' + (s.on ? ' checked' : '') + '><img loading="lazy" decoding="async" style="width:56px;height:32px;object-fit:cover;border-radius:5px" src="' + p.url + '">'
        + '<div style="min-width:0"><div class="vn" style="font-size:.78rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div><div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px;align-items:center"><input type="number" class="du" min="2" max="120" style="width:54px"><span style="font-size:.72rem">s</span><input type="number" class="sp" min="0" max="360" step="0.5" placeholder="auto" title="Velocità di rotazione di questa scena (°/s). Vuoto = predefinita" style="width:58px"><span style="font-size:.72rem">°/s</span><select class="mo" style="min-width:0;flex:1 1 100px"></select></div><div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px;align-items:center;font-size:.7rem;color:var(--muted)">Partenza<input type="number" class="lo" step="1" title="Direzione orizzontale di partenza (°): da -180 a 180" style="width:60px"><span>° ↔</span><input type="number" class="la" min="-85" max="85" step="1" title="Inclinazione verticale di partenza (°): da -85 a 85" style="width:54px"><span>° ↕</span><button class="modal-btn ghost rs" title="Ripristina la partenza predefinita della scena" style="padding:1px 8px">↺</button></div></div>'
        + '<div style="display:flex;flex-direction:column;gap:3px"><button class="modal-btn ghost u" style="padding:1px 8px">↑</button><button class="modal-btn ghost dn" style="padding:1px 8px">↓</button></div>';
      d.querySelector('.vn').textContent = (i + 1) + '. ' + p.name;
      var lo = d.querySelector('.lo'), la = d.querySelector('.la'), rs = d.querySelector('.rs'), sp = d.querySelector('.sp'), du = d.querySelector('.du'), mo = d.querySelector('.mo'), cb = d.querySelector('input[type=checkbox]');
      du.value = s.dur; sp.value = s.spd > 0 ? s.spd : ''; for (var k in VMOV){ var o = document.createElement('option'); o.value = k; o.textContent = VMOV[k][0]; mo.appendChild(o); } mo.value = s.mov;
      [du, sp, mo, cb, lo, la, rs].forEach(function(x){ x.addEventListener('click', function(e){ e.stopPropagation(); }); });
      du.addEventListener('change', function(){ s.dur = vNum(du.value, 10, 2, 120); du.value = s.dur; });
      mo.addEventListener('change', function(){ s.mov = mo.value; });
      lo.value = fmtLon(s.lon); la.value = Math.round(s.lat * 10) / 10;
      function posChanged(){ if (playing) return; if (sel !== i){ sel = i; rebuild(); } still(); }
      lo.addEventListener('change', function(){ s.lon = vNum(lo.value, 0, -100000, 100000); lo.value = fmtLon(s.lon); posChanged(); });
      la.addEventListener('change', function(){ s.lat = vNum(la.value, 0, -85, 85); la.value = s.lat; posChanged(); });
      rs.addEventListener('click', function(){ if (playing) return; s.lon = (typeof p.startLon === 'number') ? p.startLon : 0; s.lat = (typeof p.startLat === 'number') ? p.startLat : 0; lo.value = fmtLon(s.lon); la.value = Math.round(s.lat * 10) / 10; posChanged(); });
      sp.addEventListener('change', function(){ s.spd = vNum(sp.value, 0, 0, 360); sp.value = s.spd > 0 ? s.spd : ''; });
      cb.addEventListener('change', function(){ s.on = cb.checked; d.style.opacity = s.on ? 1 : 0.5; });
      d.querySelector('.u').addEventListener('click', function(e){ e.stopPropagation(); swap(i, -1); });
      d.querySelector('.dn').addEventListener('click', function(e){ e.stopPropagation(); swap(i, 1); });
      d.addEventListener('click', function(){ if (playing) return; sel = i; rebuild(); still(); });
      list.appendChild(d);
    });
  }
  function swap(i, dd){ var j = i + dd, a = vidCfg.steps; if (j < 0 || j >= a.length) return; var cur = a[sel], t = a[i]; a[i] = a[j]; a[j] = t; sel = a.indexOf(cur); rebuild(); }
  function so(v, c, l){ return '<option value="' + v + '"' + (v === c ? ' selected' : '') + '>' + l + '</option>'; }
  var movOpts = ''; for (var k in VMOV) movOpts += so(k, vidCfg.mov, VMOV[k][0]);
  var html = '<h3>🎞️ Video del tour</h3>'
    + '<canvas id="vCv" style="width:100%;height:auto;border-radius:10px;background:#000;touch-action:none;cursor:grab;display:block"></canvas>'
    + '<div style="height:4px;background:var(--border);border-radius:2px;margin:6px 0"><i id="vPg" style="display:block;height:100%;width:0;background:var(--accent)"></i></div>'
    + '<div id="vLink" style="font-size:.85rem;margin-bottom:4px"></div><div id="vMsg" style="font-size:.75rem;color:var(--muted);min-height:1.2em;margin-bottom:8px">Seleziona una scena e trascina l’anteprima per scegliere il punto di partenza.</div>'
    + '<div class="modal-actions" style="justify-content:flex-start;margin-bottom:12px"><button class="modal-btn primary" id="vPlay">▶ Anteprima</button><button class="modal-btn primary" id="vRec">⏺ Esporta video</button></div>'
    + '<label class="modal-field"><span>Durata predefinita per immagine (s)</span><div style="display:flex;gap:8px"><input type="number" id="vDur" min="2" max="120" value="' + vidCfg.dur + '"><button class="modal-btn ghost" id="vADur">Applica a tutte</button></div></label>'
    + '<label class="modal-field"><span>Movimento predefinito</span><div style="display:flex;gap:8px"><select id="vMov">' + movOpts + '</select><button class="modal-btn ghost" id="vAMov">Applica a tutte</button></div></label>'
    + '<label class="modal-field"><span>Ampiezza del movimento (°)</span><input type="number" id="vSw" min="10" max="720" value="' + vidCfg.sweep + '"></label>'
    + '<label class="modal-field"><span>Velocità di rotazione (°/s) — 0 = usa l’ampiezza</span><input type="number" id="vSp" min="0" max="360" step="0.5" value="' + vidCfg.speed + '"></label>'
    + '<div style="display:flex;gap:8px;margin:-2px 0 8px"><button class="modal-btn ghost" id="vASp">Applica a tutte le scene</button><button class="modal-btn ghost" id="vRSp">Azzera velocità per scena</button></div>'
    + '<div id="vSpInfo" style="font-size:.72rem;color:var(--muted);margin:-4px 0 8px"></div>'
    + '<label class="modal-field"><span>Transizione</span><select id="vTr">' + so('dissolve', vidCfg.trType, 'Dissolvenza incrociata') + so('black', vidCfg.trType, 'Dissolvenza al nero') + so('slide', vidCfg.trType, 'Scorrimento laterale') + so('zoom', vidCfg.trType, 'Zoom') + so('none', vidCfg.trType, 'Nessuna (taglio)') + '</select></label>'
    + '<label class="modal-field"><span>Durata transizione (s)</span><input type="number" id="vTd" min="0.2" max="5" step="0.1" value="' + vidCfg.trDur + '"></label>'
    + '<label class="modal-field"><span>Tipo di file</span><select id="vFmt">' + so('mp4', vidCfg.fmt, 'MP4 (consigliato)') + so('webm', vidCfg.fmt, 'WebM') + '</select></label>'
    + '<label class="modal-field"><span>Formato video</span><select id="vRes">' + so('1920x1080', vidCfg.res, '1920×1080 (16:9)') + so('1280x720', vidCfg.res, '1280×720 (16:9)') + so('1080x1920', vidCfg.res, '1080×1920 (verticale)') + so('1080x1080', vidCfg.res, '1080×1080 (quadrato)') + '</select></label>'
    + '<div style="font-size:.75rem;color:var(--muted);margin-bottom:8px">Scegli e ordina le scene tra le immagini del progetto. Impostazioni, ordine e punti di partenza vengono salvati con il tour esportato (📤) e ripristinati all’importazione.</div>'
    + '<div id="vList"></div><div class="modal-actions"><button class="modal-btn ghost" id="vClose">Chiudi</button></div>';
  showModal(html, function(panel){
    panel.style.maxWidth = '560px';
    cv = panel.querySelector('#vCv'); cx = cv.getContext('2d'); list = panel.querySelector('#vList');
    var st = document.createElement('style'); st.textContent = '.vrow input[type=number],.vrow select,#vDur,#vSw,#vTd{background:var(--panel-bg);color:inherit;border:1px solid var(--border);border-radius:6px;font:inherit;padding:4px 6px}'; panel.appendChild(st);
    function bind(id, key, fn){ panel.querySelector(id).addEventListener('change', function(){ vidCfg[key] = fn(this.value); }); }
    bind('#vDur', 'dur', function(v){ return vNum(v, 10, 2, 120); }); bind('#vMov', 'mov', function(v){ return v; }); bind('#vSw', 'sweep', function(v){ return vNum(v, 120, 10, 720); }); bind('#vSp', 'speed', function(v){ return vNum(v, 0, 0, 360); });
    function spInfo(){ var i = panel.querySelector('#vSpInfo'); if (i) i.textContent = vidCfg.speed > 0 ? 'Velocità fissa ' + vidCfg.speed + '°/s: l’ampiezza dipende dalla durata di ogni scena (es. ' + Math.round(vidCfg.speed * vidCfg.dur) + '° in ' + vidCfg.dur + ' s). Il campo «Ampiezza» è ignorato.' : 'Velocità automatica: ampiezza fissa per tutte le scene, quindi più lenta sulle scene più lunghe.'; }
    ['#vSp', '#vSw', '#vDur'].forEach(function(q){ panel.querySelector(q).addEventListener('change', spInfo); }); spInfo();
    bind('#vFmt', 'fmt', function(v){ return v === 'webm' ? 'webm' : 'mp4'; }); bind('#vTr', 'trType', function(v){ return v; }); bind('#vTd', 'trDur', function(v){ return vNum(v, 1.5, 0.2, 5); });
    panel.querySelector('#vRes').addEventListener('change', function(){ vidCfg.res = this.value; if (!playing){ setRes(false); still(); } });
    panel.querySelector('#vADur').addEventListener('click', function(){ vidCfg.steps.forEach(function(s){ s.dur = vidCfg.dur; }); rebuild(); });
    panel.querySelector('#vASp').addEventListener('click', function(){ vidCfg.steps.forEach(function(s){ s.spd = vidCfg.speed; }); rebuild(); });
    panel.querySelector('#vRSp').addEventListener('click', function(){ vidCfg.steps.forEach(function(s){ s.spd = 0; }); rebuild(); });
    panel.querySelector('#vAMov').addEventListener('click', function(){ vidCfg.steps.forEach(function(s){ s.mov = vidCfg.mov; }); rebuild(); });
    panel.querySelector('#vPlay').addEventListener('click', function(){ run(false); });
    panel.querySelector('#vRec').addEventListener('click', function(){ run(true); });
    panel.querySelector('#vClose').addEventListener('click', function(){ if (playing) finish(false); closeModal(); });
    cv.addEventListener('pointerdown', function(e){ if (playing) return; drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', function(e){
      if (!drag) return; var s = vidCfg.steps[sel], k = 110 / cv.getBoundingClientRect().width;
      s.lon -= (e.clientX - drag.x) * k; s.lat = Math.max(-85, Math.min(85, s.lat + (e.clientY - drag.y) * k)); drag = { x: e.clientX, y: e.clientY }; still();
      var r = list.children[sel]; if (r){ r.querySelector('.lo').value = fmtLon(s.lon); r.querySelector('.la').value = Math.round(s.lat * 10) / 10; }
    });
    cv.addEventListener('pointerup', function(){ drag = null; }); cv.addEventListener('pointercancel', function(){ drag = null; });
    setRes(false); rebuild(); still();
  });
}
document.getElementById('vidBtn').addEventListener('click', openVideoModal);
