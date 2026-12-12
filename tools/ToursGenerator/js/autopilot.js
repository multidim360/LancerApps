"use strict";

// ---------- Motore autopilot (condiviso con il tour esportato tramite toString) ----------
function createAutopilot(env){
  var D = { move:'cw', speed:0.04, dwell:8, fade:'crossfade', fadeDur:1.2, crop:'none', cropAmt:0.3 };
  var st = { playing:false, paused:false, pausedAt:0, onResume:null, raf:null, last:0, deadline:0, busy:false, gen:0, cur:null, n:0, fx:null, ts:1, enterT:0 };
  var KINDS = { fade:1, crossfade:1, wipe:1, slide:1, curl:1, zoom:1, glitch:1, morph:1, cut:1 };
  // movimenti: [componente orizzontale (lon), componente verticale (lat)]
  var MOVES = { cw:[1, 0], ccw:[-1, 0], up:[0, 1], down:[0, -1], diagcw:[0.7071, -0.7071], diagccw:[-0.7071, 0.7071], none:[0, 0] };
  var BASE_FOV = 75;
  function moveOf(a){
    if (a.move && MOVES[a.move]) return a.move;
    if (a.dir === -1) return 'ccw';          // vecchi tour: solo rotazione oraria/antioraria/nessuna
    if (a.dir === 0) return 'none';
    return 'cw';
  }
  function zoomAt(c, p){
    if (c.crop === 'in') return 1 + c.cropAmt * p;
    if (c.crop === 'out') return 1 + c.cropAmt * (1 - p);
    return 1;
  }
  function setZoom(z){ if (env.setZoom) env.setZoom(z); }
  function idxOf(id){ var ps = env.getPanos(); for (var i = 0; i < ps.length; i++){ if (ps[i].id === id) return i; } return -1; }
  function steps(){
    var ss = env.getCfg().steps || [], out = [];
    for (var i = 0; i < ss.length; i++){ if (idxOf(ss[i].pano) >= 0) out.push(ss[i]); }
    return out;
  }
  function P(a){
    return {
      pano: a.pano,
      lon: (typeof a.lon === 'number') ? a.lon : null,
      lat: (typeof a.lat === 'number') ? a.lat : null,
      move: moveOf(a),
      crop: (a.crop === 'in' || a.crop === 'out') ? a.crop : D.crop,
      cropAmt: (typeof a.cropAmt === 'number') ? Math.max(0.05, Math.min(1.5, a.cropAmt)) : D.cropAmt,
      speed: (typeof a.speed === 'number') ? a.speed : D.speed,
      dwell: (typeof a.dwell === 'number') ? Math.max(2, a.dwell) : D.dwell,
      fade: a.fade || D.fade,
      fadeDur: (typeof a.fadeDur === 'number') ? a.fadeDur : D.fadeDur
    };
  }
  function enter(n){
    var ss = steps();
    st.n = n; st.cur = P(ss[n]);
    env.show(idxOf(st.cur.pano), st.cur.lon, st.cur.lat);
    st.ts = 1; st.enterT = performance.now();
    setZoom(zoomAt(st.cur, 0));
    st.deadline = performance.now() + st.cur.dwell * 1000;
    if (env.prefetch){            // prepara in anticipo la scena successiva
      var nx = n + 1;
      if (nx >= ss.length) nx = (env.getCfg().end === 'stop') ? -1 : 0;
      if (nx >= 0 && nx !== n) env.prefetch(idxOf(ss[nx].pano));
    }
  }
  function clearFade(){
    st.fx = null;
    var el = env.fadeEl; if (!el) return;
    el.style.transition = 'none'; el.style.opacity = '0';
  }
  // vecchi nomi (versioni precedenti) -> nuovi effetti
  function kindOf(f){
    if (!f || f === 'dissolve') return 'crossfade';
    if (f === 'black' || f === 'white') return 'fade';
    return KINDS[f] ? f : 'crossfade';
  }

  // ---- Disegno di un fotogramma della transizione (old = scena che esce, nw = scena che entra) ----
  function paint(f, p){
    var el = env.fadeEl, x = el.getContext('2d'), W = el.width, H = el.height, o = f.old, n = f.nw;
    var e = p * p * (3 - 2 * p), i, k;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, W, H);

    if (f.kind === 'crossfade'){
      x.drawImage(o, 0, 0);
      x.globalAlpha = e; x.drawImage(n, 0, 0);

    } else if (f.kind === 'fade'){
      var q = p < 0.5 ? 2 * p : 2 - 2 * p;
      q = q * q * (3 - 2 * q);
      x.drawImage(p < 0.5 ? o : n, 0, 0);
      x.globalAlpha = q; x.fillStyle = f.white ? '#fff' : '#000'; x.fillRect(0, 0, W, H);

    } else if (f.kind === 'wipe'){
      x.drawImage(o, 0, 0);
      var t2 = f.tmp.getContext('2d');
      t2.setTransform(1, 0, 0, 1, 0, 0); t2.globalAlpha = 1; t2.globalCompositeOperation = 'source-over';
      t2.clearRect(0, 0, W, H); t2.drawImage(n, 0, 0);
      var ft = W * 0.18, edge = e * (W + ft), g;
      if (f.sg > 0){
        g = t2.createLinearGradient(edge - ft, 0, edge, 0);
        g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        var e2 = W - edge;
        g = t2.createLinearGradient(e2, 0, e2 + ft, 0);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      }
      t2.globalCompositeOperation = 'destination-in'; t2.fillStyle = g; t2.fillRect(0, 0, W, H);
      t2.globalCompositeOperation = 'source-over';
      x.drawImage(f.tmp, 0, 0);

    } else if (f.kind === 'slide'){
      var dx = W * e * f.sg;
      x.drawImage(o, -dx, 0);
      x.drawImage(n, W * f.sg - dx, 0);

    } else if (f.kind === 'curl'){
      var th = 0.17, cx = W / 2, cy = H / 2;
      var ext = (W / 2) * Math.cos(th) + (H / 2) * Math.sin(th);
      var fold = cx + ext - e * 2 * ext;
      var frame = function(){ x.setTransform(1, 0, 0, 1, 0, 0); x.translate(cx, cy); x.rotate(th); x.translate(-cx, -cy); };
      x.drawImage(n, 0, 0);
      // ombra della pagina sulla scena sottostante
      x.save(); frame();
      var s1 = x.createLinearGradient(fold, 0, fold + W * 0.12, 0);
      s1.addColorStop(0, 'rgba(0,0,0,0.35)'); s1.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = s1; x.fillRect(fold, -2 * H, W * 0.12, 5 * H);
      x.restore();
      // parte della pagina ancora ferma (a sinistra della piega)
      x.save(); frame();
      x.beginPath(); x.rect(-3 * W, -3 * H, fold + 3 * W, 6 * H); x.clip();
      x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(o, 0, 0);
      frame();
      var s2 = x.createLinearGradient(fold - W * 0.1, 0, fold, 0);
      s2.addColorStop(0, 'rgba(0,0,0,0)'); s2.addColorStop(1, 'rgba(0,0,0,0.22)');
      x.fillStyle = s2; x.fillRect(fold - W * 0.1, -2 * H, W * 0.1, 5 * H);
      x.restore();
      // lembo che si ripiega (retro della pagina, specchiato rispetto alla piega)
      var xl = 2 * fold - (cx + ext);
      if (fold - xl > 1){
        x.save(); frame();
        x.beginPath(); x.rect(-3 * W, -3 * H, fold + 3 * W, 6 * H); x.clip();
        x.translate(2 * fold, 0); x.scale(-1, 1);
        x.translate(cx, cy); x.rotate(-th); x.translate(-cx, -cy);
        x.drawImage(o, 0, 0);
        frame();
        var s3 = x.createLinearGradient(xl, 0, fold, 0);
        s3.addColorStop(0, 'rgba(255,255,255,0.30)'); s3.addColorStop(0.8, 'rgba(255,255,255,0.06)'); s3.addColorStop(1, 'rgba(0,0,0,0.38)');
        x.fillStyle = s3; x.fillRect(xl, -2 * H, fold - xl, 5 * H);
        var s4 = x.createLinearGradient(xl - W * 0.06, 0, xl, 0);
        s4.addColorStop(0, 'rgba(0,0,0,0)'); s4.addColorStop(1, 'rgba(0,0,0,0.28)');
        x.fillStyle = s4; x.fillRect(xl - W * 0.06, -2 * H, W * 0.06, 5 * H);
        x.restore();
      }

    } else if (f.kind === 'zoom'){
      var sn = 1.35 - 0.35 * e, so = 1 + 0.7 * e;
      x.save(); x.translate(W / 2, H / 2); x.scale(sn, sn); x.drawImage(n, -W / 2, -H / 2); x.restore();
      x.save(); x.globalAlpha = 1 - e; x.translate(W / 2, H / 2); x.scale(so, so); x.drawImage(o, -W / 2, -H / 2); x.restore();

    } else if (f.kind === 'glitch'){
      var A = Math.sin(Math.PI * p);
      x.drawImage(p < 0.5 ? o : n, 0, 0);
      var cnt = Math.round(5 + 24 * A);
      for (i = 0; i < cnt; i++){
        var sy = Math.random() * H, sh = H * (0.008 + Math.random() * 0.07 * (0.4 + A));
        var src = (Math.random() < e) ? n : o;
        var sx = (Math.random() - 0.5) * W * 0.24 * A;
        x.drawImage(src, 0, sy, W, sh, sx, sy, W, sh);
      }
      x.globalCompositeOperation = 'screen';
      var bars = Math.round(4 * A);
      for (i = 0; i < bars; i++){
        x.fillStyle = Math.random() < 0.5 ? 'rgba(255,0,70,0.32)' : 'rgba(0,255,210,0.28)';
        x.fillRect(0, Math.random() * H, W, H * (0.004 + Math.random() * 0.02));
      }
      x.globalCompositeOperation = 'source-over';
      x.globalAlpha = 0.10 * A; x.fillStyle = '#000';
      for (k = 0; k < H; k += 6) x.fillRect(0, k, W, 2);

    } else if (f.kind === 'morph'){
      // deformazione "liquida" + dissolvenza: la scena che esce si sfalda, quella che entra si ricompone
      var N = 48, M = 32, ph = p * 7 + f.seed;
      var ampX = W * 0.05, ampY = H * 0.035;
      var t3 = f.tmp.getContext('2d');
      var warp = function(img, kk, alpha){
        if (kk < 0.002){ x.globalAlpha = alpha; x.drawImage(img, 0, 0); return; }
        var w = W / N, h = H / M, j;
        var scy = 1 + 2 * ampY * kk / H, scx = 1 + 2 * ampX * kk / W;
        t3.setTransform(1, 0, 0, 1, 0, 0); t3.globalAlpha = 1; t3.globalCompositeOperation = 'source-over';
        t3.clearRect(0, 0, W, H);
        for (j = 0; j < N; j++){
          var dy = Math.sin(ph + j * 0.28) * ampY * kk;
          t3.drawImage(img, j * w, 0, w, H, j * w, dy - H * (scy - 1) / 2, w + 1, H * scy);
        }
        x.globalAlpha = alpha;
        for (j = 0; j < M; j++){
          var dx = Math.sin(ph * 1.3 + j * 0.35 + 1.7) * ampX * kk;
          x.drawImage(f.tmp, 0, j * h, W, h, dx - W * (scx - 1) / 2, j * h, W * scx, h + 1);
        }
      };
      warp(o, e, 1);
      warp(n, 1 - e, e);
    }

    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }

  function fxFrame(t){
    var f = st.fx; if (!f) return;
    var p = Math.max(0, Math.min(1, (t - f.t0) / f.d));
    if (p >= 1){
      env.fadeEl.style.opacity = '0'; st.fx = null; st.busy = false;
      return;
    }
    env.snapshot(f.nw);
    paint(f, p);
  }

  function transition(n){
    var c = st.cur, el = env.fadeEl, gen = ++st.gen;
    var d = Math.min(c.fadeDur, c.dwell * 0.5) * 1000;
    var kind = kindOf(c.fade);
    if (kind === 'cut' || !el || !env.snapshot){ enter(n); st.busy = false; return; }
    var old = document.createElement('canvas'), nw = document.createElement('canvas'), tmp = document.createElement('canvas');
    env.snapshot(old);            // ultima immagine della scena che esce
    enter(n);
    st.deadline += Math.max(200, d); st.enterT += Math.max(200, d);   // il tempo in scena parte a transizione finita
    env.snapshot(nw);             // prima immagine della scena che entra
    el.width = old.width; el.height = old.height; tmp.width = old.width; tmp.height = old.height;
    st.busy = true;
    st.fx = { gen: gen, kind: kind, t0: performance.now(), d: Math.max(200, d), old: old, nw: nw, tmp: tmp,
              sg: ((c.move === 'ccw' || c.move === 'diagccw') ? -1 : 1), white: (c.fade === 'white'), seed: Math.random() * 100 };
    el.style.transition = 'none'; el.style.opacity = '1';
    paint(st.fx, 0);
  }
  function advance(){
    var ss = steps(), n = st.n + 1;
    if (n >= ss.length){
      if (env.getCfg().end === 'stop'){ stop(); return; }
      n = 0;
    }
    var gen = st.gen;
    st.busy = true;                // la vista continua a muoversi mentre la nuova scena si carica
    env.prepare(idxOf(ss[n].pano), function(ok){
      if (!st.playing || gen !== st.gen) return;
      var go = function(){
        if (!ok){                  // immagine non caricabile: salta il passo
          st.skips = (st.skips || 0) + 1; st.n = n;
          if (st.skips >= ss.length){ stop(); return; }
          advance(); return;
        }
        st.skips = 0;
        transition(n);
      };
      if (st.paused){ st.onResume = go; return; }
      go();
    });
  }
  function tick(t){
    if (!st.playing || st.paused) return;
    st.raf = requestAnimationFrame(tick);
    var dt = Math.min(0.1, Math.max(0, (t - st.last) / 1000)); st.last = t;
    var c = st.cur, mv = MOVES[c.move] || MOVES.none, v = c.speed * 60 * dt;
    if ((mv[0] || mv[1]) && !env.isDragging()){
      if (mv[0]) env.addLon(mv[0] * v);
      if (mv[1]){
        var la = env.getLat(), sv = mv[1] * st.ts;   // ai limiti alto/basso il movimento inverte il verso
        if (la >= 78 && sv > 0) st.ts = -st.ts; else if (la <= -78 && sv < 0) st.ts = -st.ts;
        env.addLat(mv[1] * st.ts * v);
      }
    }
    if (c.crop !== 'none') setZoom(zoomAt(c, Math.max(0, Math.min(1, (t - st.enterT) / (c.dwell * 1000)))));
    if (st.fx) fxFrame(t);
    if (!st.busy && t >= st.deadline) advance();
  }
  // from = indice del passo da cui partire (default 0); quick = la prima transizione parte dopo ~2 s (anteprima)
  function start(from, quick){
    var ss = steps();
    if (!ss.length) return;
    var f = Math.max(0, Math.min(ss.length - 1, from || 0));
    if (st.raf){ cancelAnimationFrame(st.raf); st.raf = null; }
    st.gen++; var gen = st.gen; st.busy = true; st.skips = 0; clearFade();
    st.playing = true; env.onState(true);
    env.prepare(idxOf(ss[f].pano), function(ok){
      if (!st.playing || gen !== st.gen) return;
      var begin = function(){
        if (!ok){ stop(); return; }
        st.busy = false;
        enter(f);
        if (quick) st.deadline = performance.now() + Math.min(st.cur.dwell, 2) * 1000;
        st.last = performance.now();
        st.raf = requestAnimationFrame(tick);
      };
      if (st.paused){ st.onResume = begin; return; }
      begin();
    });
  }
  function stop(){
    st.playing = false; st.paused = false; st.onResume = null; st.gen++; st.busy = false;
    if (st.raf) cancelAnimationFrame(st.raf);
    st.raf = null; clearFade(); setZoom(1); env.onState(false);
  }
  // pausa: congela il tour dove si trova (una transizione in corso viene completata subito)
  function pause(){
    if (!st.playing || st.paused) return;
    st.paused = true; st.pausedAt = performance.now();
    if (st.raf){ cancelAnimationFrame(st.raf); st.raf = null; }
    if (st.fx){ if (env.fadeEl) env.fadeEl.style.opacity = '0'; st.fx = null; st.busy = false; }
    env.onState(false);
  }
  function resume(){
    if (!st.playing || !st.paused) return;
    var now = performance.now(), gap = now - st.pausedAt;
    st.paused = false; st.deadline += gap; st.enterT += gap; st.last = now;
    env.onState(true);
    var f = st.onResume; st.onResume = null;
    if (f) f();
    if (!st.raf && st.playing && st.cur) st.raf = requestAnimationFrame(tick);
  }
  return { start:start, stop:stop, pause:pause, resume:resume,
           isPlaying:function(){ return st.playing && !st.paused; },   // in riproduzione
           isActive:function(){ return st.playing; },                  // in riproduzione o in pausa
           isPaused:function(){ return st.playing && st.paused; } };
}
