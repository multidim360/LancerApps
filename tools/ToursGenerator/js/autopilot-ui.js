"use strict";

// ---------- Tour autopilot: configuratore ----------
// apCfg.steps = [{ pano, lon, lat, dir, speed, dwell, fade, fadeDur }]: ogni passo e' indipendente,
// quindi la stessa foto puo' comparire piu' volte nella sequenza.
var apCfg = { steps: [], end: 'loop' };
var apPlayBtnEl = document.getElementById('apPlayBtn');
var AP = createAutopilot({
  getPanos: function(){ return panos; },
  getCfg: function(){ return apCfg; },
  show: function(i, lo, la){ selectPano(i); if (typeof lo === 'number') lon = lo; if (typeof la === 'number') lat = la; else if (typeof panos[i].startLat !== 'number') lat = 0; },
  prepare: function(i, cb){ cb(true); },
  prefetch: function(){},
  addLon: function(d){ lon += d; },
  addLat: function(d){ lat += d; },
  getLat: function(){ return lat; },
  setZoom: function(z){ camera.fov = 2 * Math.atan(Math.tan(75 * Math.PI / 360) / z) * 180 / Math.PI; camera.updateProjectionMatrix(); },
  isDragging: function(){ return isPointerDown || hotspotDragging; },
  fadeEl: document.getElementById('apFade'),
  snapshot: function(el){ updateCamera(); renderer.render(scene, camera); var c = renderer.domElement; if (el.width !== c.width || el.height !== c.height){ el.width = c.width; el.height = c.height; } var cx = el.getContext('2d'); cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, el.width, el.height); cx.drawImage(c, 0, 0); },
  fill: function(el, col){ el.width = 2; el.height = 2; var x = el.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 2, 2); },
  onState: function(pl){ apPlayBtnEl.querySelector('.ico').innerHTML = lucide(pl ? 'pause' : 'play'); apPlayBtnEl.classList.toggle('active', pl); hotspotLayerEl.style.display = pl ? 'none' : ''; }
});
function apStop(){ if (AP) AP.stop(); }

apPlayBtnEl.addEventListener('click', function(){
  if (AP.isPlaying()){ AP.pause(); return; }
  if (AP.isActive()){ AP.resume(); return; }
  if (!apCfg.steps.length){ flashHint('🎬 Configura prima la sequenza autopilot', 3000); return; }
  apStartPreview(0, false);
});
function apStartPreview(from, quick){
  if (!apCfg.steps.length) return;
  autoRotate = false; autoBtnEl.classList.remove('active'); updateAutoBtnIcon();
  AP.start(from, quick);
  flashHint('▶ Anteprima autopilot · tocca lo schermo per mettere in pausa', 2500);
}
document.getElementById('apCfgBtn').addEventListener('click', function(){ openApStart(); });

// Effetti di transizione selezionabili (i vecchi valori dissolve/black/white/cut vengono ricondotti a questi)
var AP_FADES = [
  ['fade', 'Fade (dissolvenza tramite nero)'],
  ['crossfade', 'Crossfade / Dissolve'],
  ['wipe', 'Wipe (tendina)'],
  ['slide', 'Slide / Push (scorrimento)'],
  ['curl', 'Page Curl (pagina che si gira)'],
  ['zoom', 'In / Out (zoom)'],
  ['glitch', 'Glitch'],
  ['morph', 'Morphing']
];
function apFadeNorm(f){
  if (!f || f === 'dissolve' || f === 'cut') return 'crossfade';
  if (f === 'black' || f === 'white') return 'fade';
  for (var i = 0; i < AP_FADES.length; i++){ if (AP_FADES[i][0] === f) return f; }
  return 'crossfade';
}
function apFadeOptions(cur){
  var c = apFadeNorm(cur);
  return AP_FADES.map(function(o){ return '<option value="' + o[0] + '"' + (o[0] === c ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
}
// Movimenti selezionabili e crop (zoom) facoltativo
var AP_MOVES = [
  ['cw', '↻ Rotazione oraria'],
  ['ccw', '↺ Rotazione antioraria'],
  ['up', '⬆ Inclinazione verso l’alto'],
  ['down', '⬇ Inclinazione verso il basso'],
  ['diagcw', '↘ Diagonale oraria (destra e in basso)'],
  ['diagccw', '↖ Diagonale antioraria (sinistra e in alto)']
];
var AP_CROPS = [['none', 'Nessuno'], ['in', 'Crop in (zoom avanti)'], ['out', 'Crop out (zoom indietro)']];
function apMoveOf(s){
  var m = s && s.move, i;
  if (typeof m === 'string'){
    for (i = 0; i < AP_MOVES.length; i++){ if (AP_MOVES[i][0] === m) return m; }
    if (m === 'none') return 'none';
  }
  if (s && s.dir === -1) return 'ccw';      // vecchi tour
  if (s && s.dir === 0) return 'none';
  return 'cw';
}
function apMoveOptions(cur){
  var list = AP_MOVES.slice();
  if (cur === 'none') list.push(['none', 'Vista fissa (da vecchio tour)']);
  return list.map(function(o){ return '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
}
function apCropOptions(cur){
  return AP_CROPS.map(function(o){ return '<option value="' + o[0] + '"' + (o[0] === (cur || 'none') ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
}
function normDeg(v){ return Math.round(((v + 180) % 360 + 360) % 360 - 180); }
function apNewStep(panoId, from){
  return { pano: panoId, lon: null, lat: null,
    move: from ? apMoveOf(from) : 'cw', crop: from ? (from.crop || 'none') : 'none', cropAmt: from ? (from.cropAmt || 0.3) : 0.3,
    speed: from ? from.speed : 0.04, dwell: from ? from.dwell : 8,
    fade: from ? apFadeNorm(from.fade) : 'crossfade', fadeDur: from ? from.fadeDur : 1.2 };
}


// ---------- Scelta iniziale: sequenza manuale o automatica ----------
function apValidCount(){
  return apCfg.steps.filter(function(s){ return panoById(s.pano); }).length;
}

function openApStart(){
  if (!panos.length) return;
  apStop();
  var n = apValidCount();
  var html = '<h3>🎬 Tour autopilot</h3>'
    + '<p class="reorder-hint">Come vuoi creare la sequenza?</p>'
    + (n ? '<button type="button" class="ap-choice" id="apChEdit"><b>✏️ Modifica la sequenza attuale</b><span>' + n + (n === 1 ? ' passo' : ' passi') + ' · cambia foto, ordine e settaggi.</span></button>' : '')
    + '<button type="button" class="ap-choice" id="apChMan"><b>✍️ Sequenza manuale</b><span>Scegli tu le foto, l\'ordine e i settaggi di ogni passo' + (n ? ' (ricomincia da zero).' : '.') + '</span></button>'
    + '<button type="button" class="ap-choice" id="apChAuto"><b>⚡ Sequenza automatica</b><span>Il programma inserisce tutte le foto una dopo l\'altra, con rotazione costante, cambio foto dopo alcuni secondi e la stessa transizione per tutte. Poi potrai riordinare e modificare ogni passo.' + (n ? ' Sostituisce la sequenza attuale.' : '') + '</span></button>'
    + '<div class="modal-actions"><button class="modal-btn ghost" id="apChCancel">Chiudi</button></div>';
  showModal(html, function(panel){
    function g(q){ return panel.querySelector(q); }
    var ed = g('#apChEdit');
    if (ed) ed.addEventListener('click', function(){ openAutopilotModal(); });
    g('#apChMan').addEventListener('click', function(){
      if (n && !confirm('La sequenza attuale verrà sostituita da una nuova sequenza manuale. Continuare?')) return;
      if (n) apCfg.steps = [];
      openAutopilotModal();
    });
    g('#apChAuto').addEventListener('click', function(){ openApAutoModal(n); });
    g('#apChCancel').addEventListener('click', closeModal);
  });
}

// ---------- Sequenza automatica: tutte le foto, stessi settaggi ----------
function openApAutoModal(existing){
  var startSel = (tourStartId && panoById(tourStartId)) ? tourStartId : panos[0].id;
  var opts = panos.map(function(q, i){
    return '<option value="' + q.id + '"' + (q.id === startSel ? ' selected' : '') + '>' + (i + 1) + ' · ' + escapeHtml(q.name) + '</option>';
  }).join('');
  function so(v, cur, label){ return '<option value="' + v + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + label + '</option>'; }
  var html = ''
    + '<h3>⚡ Sequenza automatica</h3>'
    + '<p class="reorder-hint">Verranno inserite tutte le ' + panos.length + (panos.length === 1 ? ' foto' : ' foto') + ' nell\'ordine attuale, con gli stessi settaggi. Dopo potrai riordinare la sequenza e modificare ogni passo.</p>'
    + '<label class="modal-field"><span>Foto con cui inizia il tour</span><select id="auStart">' + opts + '</select></label>'
    + '<label class="modal-field"><span>Movimento</span><select id="auMove">' + apMoveOptions('cw') + '</select></label>'
    + '<label class="modal-field"><span>Velocità: <b id="auSpeedV"></b></span><input type="range" id="auSpeed" min="0.01" max="0.3" step="0.01" value="0.04"></label>'
    + '<label class="modal-field"><span>Crop durante il movimento</span><select id="auCrop">' + apCropOptions('none') + '</select></label>'
    + '<label class="modal-field" id="auCropRow" style="display:none;"><span>Intensità crop: <b id="auCropAmtV"></b></span><input type="range" id="auCropAmt" min="0.1" max="1" step="0.05" value="0.3"></label>'
    + '<label class="modal-field"><span>Cambio foto dopo (secondi)</span><input type="number" id="auDwell" min="2" max="600" step="1" value="8"><small id="auInfo"></small></label>'
    + '<label class="modal-field"><span>Effetto di transizione (uguale per tutte le foto)</span><select id="auFade">' + apFadeOptions('crossfade') + '</select></label>'
    + '<label class="modal-field"><span>Durata transizione: <b id="auFadeDurV"></b></span><input type="range" id="auFadeDur" min="0.3" max="3" step="0.1" value="1.2"></label>'
    + '<label class="modal-field"><span>Dopo l\'ultima foto</span><select id="auEnd">' + so('loop', apCfg.end || 'loop', '↺ Loop: ricomincia dall\'inizio') + so('stop', apCfg.end || 'loop', '⏹ Interrompi il tour') + '</select></label>'
    + '<div class="modal-actions">'
    + '<button class="modal-btn ghost" id="auBack">‹ Indietro</button>'
    + '<button class="modal-btn primary" id="auGo">Genera sequenza</button>'
    + '</div>';
  showModal(html, function(panel){
    function g(q){ return panel.querySelector(q); }
    function upd(){
      var sp = parseFloat(g('#auSpeed').value) || 0.04;
      var dw = Math.max(2, parseFloat(g('#auDwell').value) || 8);
      var crop = g('#auCrop').value;
      g('#auCropRow').style.display = (crop === 'none') ? 'none' : '';
      g('#auCropAmtV').textContent = '+' + Math.round(parseFloat(g('#auCropAmt').value) * 100) + '%';
      g('#auSpeedV').textContent = sp.toFixed(2) + ' (≈' + (sp * 60).toFixed(1) + '°/s)';
      g('#auFadeDurV').textContent = parseFloat(g('#auFadeDur').value).toFixed(1) + ' s';
      g('#auInfo').textContent = 'In ' + dw + ' s lo sguardo si sposta di circa ' + Math.round(sp * 60 * dw) + '° per foto.'
        + (crop === 'in' ? ' Crop in durante tutta la scena.' : crop === 'out' ? ' Crop out durante tutta la scena.' : '');
    }
    ['#auSpeed', '#auDwell', '#auMove', '#auCrop', '#auCropAmt', '#auFadeDur'].forEach(function(id){
      g(id).addEventListener('input', upd); g(id).addEventListener('change', upd);
    });
    upd();
    g('#auBack').addEventListener('click', openApStart);
    g('#auGo').addEventListener('click', function(){
      if (existing && !confirm('La sequenza attuale verrà sostituita. Continuare?')) return;
      var startId = g('#auStart').value;
      var si = Math.max(0, indexById(startId));
      var order = panos.slice(si).concat(panos.slice(0, si));
      var move = g('#auMove').value, crop = g('#auCrop').value, cropAmt = parseFloat(g('#auCropAmt').value) || 0.3;
      var speed = parseFloat(g('#auSpeed').value) || 0.04;
      var dwell = Math.max(2, parseFloat(g('#auDwell').value) || 8);
      var fade = g('#auFade').value;
      var fadeDur = parseFloat(g('#auFadeDur').value) || 1.2;
      apCfg.steps = order.map(function(p){
        var hasView = (typeof p.startLon === 'number' && typeof p.startLat === 'number');
        return { pano: p.id, lon: hasView ? p.startLon : null, lat: hasView ? p.startLat : null,
                 move: move, crop: crop, cropAmt: cropAmt, speed: speed, dwell: dwell, fade: fade, fadeDur: fadeDur };
      });
      apCfg.end = g('#auEnd').value;
      renderApModal(0);
    });
  });
}

// ---------- Riordina la sequenza (trascinamento o frecce) ----------
function openApReorderModal(si){
  var order = apCfg.steps.slice(), sel = apCfg.steps[si];
  var html = '<h3>⇅ Riordina sequenza</h3>'
    + '<p class="reorder-hint">Trascina ⠿ oppure usa le frecce ▲ ▼. Ogni passo mantiene i suoi settaggi.</p>'
    + '<div class="reorder-tools">'
    + '<button class="modal-btn ghost" id="arPhotos">Come l\'ordine delle foto</button>'
    + '<button class="modal-btn ghost" id="arRev">Inverti</button>'
    + '</div>'
    + '<div class="reorder-list" id="arList"></div>'
    + '<div class="modal-actions">'
    + '<button class="modal-btn ghost" id="arCancel">Annulla</button>'
    + '<button class="modal-btn primary" id="arApply">Applica</button>'
    + '</div>';
  showModal(html, function(panel){
    var listEl = panel.querySelector('#arList');

    function renumber(){
      Array.prototype.forEach.call(listEl.children, function(row, i){
        row.querySelector('.ro-num').textContent = (i + 1);
        row.querySelector('.ro-up').disabled = (i === 0);
        row.querySelector('.ro-down').disabled = (i === order.length - 1);
      });
    }
    function move(from, to){
      if (to < 0 || to >= order.length || from === to) return;
      var st = listEl.scrollTop;
      var x = order.splice(from, 1)[0];
      order.splice(to, 0, x);
      render();
      listEl.scrollTop = st;
    }
    function render(){
      listEl.innerHTML = '';
      order.forEach(function(step){
        var q = panoById(step.pano);
        var row = document.createElement('div');
        row.className = 'reorder-row';
        row.innerHTML = '<div class="ro-handle" title="Trascina">⠿</div><div class="ro-num"></div>'
          + '<img class="ro-img" alt=""><div class="ro-name"></div>'
          + '<div class="ro-btns"><button class="ro-up" title="Su">▲</button><button class="ro-down" title="Giù">▼</button></div>';
        row.querySelector('.ro-img').src = q ? q.url : '';
        row.querySelector('.ro-name').textContent = (q ? q.name : '?') + ' · ' + step.dwell + ' s';
        row.querySelector('.ro-up').addEventListener('click', function(){ move(order.indexOf(step), order.indexOf(step) - 1); });
        row.querySelector('.ro-down').addEventListener('click', function(){ move(order.indexOf(step), order.indexOf(step) + 1); });

        var handle = row.querySelector('.ro-handle');
        handle.addEventListener('pointerdown', function(e){
          e.preventDefault();
          var dragIdx = order.indexOf(step);
          row.classList.add('dragging');
          try { handle.setPointerCapture(e.pointerId); } catch (err) {}
          function onMove(ev){
            var rows = Array.prototype.slice.call(listEl.children);
            var target = -1;
            for (var j = 0; j < rows.length; j++){
              var r = rows[j].getBoundingClientRect();
              if (ev.clientY >= r.top && ev.clientY <= r.bottom){ target = j; break; }
            }
            if (target === -1){
              target = ev.clientY < rows[0].getBoundingClientRect().top ? 0 : rows.length - 1;
            }
            if (target !== dragIdx){
              var moved = order.splice(dragIdx, 1)[0];
              order.splice(target, 0, moved);
              if (target > dragIdx) listEl.insertBefore(row, rows[target].nextSibling);
              else listEl.insertBefore(row, rows[target]);
              dragIdx = target;
              renumber();
            }
            var lr = listEl.getBoundingClientRect();
            if (ev.clientY < lr.top + 28) listEl.scrollTop -= 12;
            else if (ev.clientY > lr.bottom - 28) listEl.scrollTop += 12;
          }
          function onUp(){
            handle.removeEventListener('pointermove', onMove);
            handle.removeEventListener('pointerup', onUp);
            handle.removeEventListener('pointercancel', onUp);
            row.classList.remove('dragging');
            var st = listEl.scrollTop;
            render();
            listEl.scrollTop = st;
          }
          handle.addEventListener('pointermove', onMove);
          handle.addEventListener('pointerup', onUp);
          handle.addEventListener('pointercancel', onUp);
        });
        listEl.appendChild(row);
      });
      renumber();
    }
    render();

    panel.querySelector('#arPhotos').addEventListener('click', function(){
      var dec = order.map(function(s, i){ return { s: s, i: i, k: indexById(s.pano) }; });
      dec.sort(function(a, b){ return (a.k - b.k) || (a.i - b.i); });
      order = dec.map(function(d){ return d.s; });
      render(); listEl.scrollTop = 0;
    });
    panel.querySelector('#arRev').addEventListener('click', function(){ order.reverse(); render(); listEl.scrollTop = 0; });
    panel.querySelector('#arCancel').addEventListener('click', function(){ renderApModal(si); });
    panel.querySelector('#arApply').addEventListener('click', function(){
      apCfg.steps = order;
      renderApModal(Math.max(0, order.indexOf(sel)));
    });
  });
}

function openAutopilotModal(){
  if (!panos.length) return;
  apStop();
  apCfg.steps = apCfg.steps.filter(function(s){ return panoById(s.pano); });
  if (!apCfg.steps.length){
    apCfg.steps.push(apNewStep((tourStartId && panoById(tourStartId)) ? tourStartId : panos[0].id, null));
  }
  renderApModal(0);
}

// Selettore foto per un nuovo passo: mostra TUTTE le foto (anche quelle gia' usate nella sequenza)
function apPickPhoto(si){
  var steps = apCfg.steps;
  var counts = {};
  steps.forEach(function(t){ counts[t.pano] = (counts[t.pano] || 0) + 1; });
  var cells = panos.map(function(q, i){
    var n = counts[q.id] || 0;
    return '<button type="button" class="ap-pick" data-id="' + q.id + '" style="position:relative;padding:0;border:2px solid var(--border);border-radius:10px;overflow:hidden;background:#000;cursor:pointer;aspect-ratio:2/1;">'
      + '<img src="' + q.url + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">'
      + (n ? '<span style="position:absolute;top:4px;right:4px;background:var(--accent);color:var(--accent-text);border-radius:8px;padding:1px 6px;font-size:0.68rem;font-weight:700;">già nel tour' + (n > 1 ? ' ×' + n : '') + '</span>' : '')
      + '<span style="position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);color:#fff;font-size:0.7rem;padding:2px 6px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (i + 1) + ' · ' + escapeHtml(q.name) + '</span>'
      + '</button>';
  }).join('');
  var html = '<h3>➕ Nuovo passo · scegli la foto</h3>'
    + '<p class="reorder-hint" style="margin:0 0 10px 0;">Puoi scegliere anche una foto già presente nella sequenza: ogni passo è indipendente.</p>'
    + '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;max-height:60vh;overflow:auto;">' + cells + '</div>'
    + '<div class="modal-actions"><button class="modal-btn ghost" id="apPickCancel">Annulla</button></div>';
  showModal(html, function(panel){
    Array.prototype.forEach.call(panel.querySelectorAll('.ap-pick'), function(b){
      b.addEventListener('click', function(){
        var from = steps[si];
        steps.push(apNewStep(b.getAttribute('data-id'), from));
        renderApModal(steps.length - 1);
      });
    });
    panel.querySelector('#apPickCancel').addEventListener('click', function(){ renderApModal(si); });
  });
}

function renderApModal(si){
  var steps = apCfg.steps, s = steps[si], idx = indexById(s.pano);
  selectPano(idx);
  var initLon = (typeof s.lon === 'number') ? s.lon : normDeg(lon);
  var initLat = (typeof s.lat === 'number') ? s.lat : Math.max(-85, Math.min(85, Math.round(lat)));
  lon = initLon; lat = initLat;
  function opts(sel){
    return panos.map(function(q, i){
      return '<option value="' + q.id + '"' + (q.id === sel ? ' selected' : '') + '>' + (i + 1) + ' · ' + escapeHtml(q.name) + '</option>';
    }).join('');
  }
  function so(v, cur, label){ return '<option value="' + v + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + label + '</option>'; }
  var chips = steps.map(function(t, i){
    var q = panoById(t.pano);
    return '<button type="button" class="ap-chip' + (i === si ? ' on' : '') + '" data-i="' + i + '">' + (i + 1) + '. ' + escapeHtml(q ? q.name : '?') + '</button>';
  }).join('<span class="ap-arrow">›</span>')
    + '<span class="ap-arrow">›</span><button type="button" class="ap-chip" id="apAdd" title="Aggiungi passo">＋</button>'
    + '<span class="ap-arrow">›</span><span class="ap-end">' + (apCfg.end === 'stop' ? '⏹' : '↺') + '</span>';
  var isLast = (si === steps.length - 1);

  var html = ''
    + '<h3>🎬 Tour autopilot</h3>'
    + '<div class="ap-sec">Sequenza (' + steps.length + (steps.length === 1 ? ' passo' : ' passi') + ')</div><div class="ap-chips">' + chips + '</div>'
    + '<div class="reorder-tools" style="margin:2px 0 0 0;"><button type="button" class="modal-btn ghost" id="apReorder">⇅ Riordina sequenza</button></div>'
    + '<div class="ap-sec">Passo ' + (si + 1) + (si === 0 ? ' · partenza' : '') + '</div>'
    + '<label class="modal-field"><span>Foto (puoi riusare una foto già inserita)</span><select id="apPhoto">' + opts(s.pano) + '</select></label>'
    + '<label class="modal-field"><span>Inquadratura di partenza · orientamento: <b id="apLonV"></b></span><input type="range" id="apLon" min="-180" max="180" step="1" value="' + initLon + '"></label>'
    + '<label class="modal-field"><span>Altezza dello sguardo di partenza: <b id="apLatV"></b></span><input type="range" id="apLat" min="-85" max="85" step="1" value="' + initLat + '"><small>Si vede in tempo reale sullo sfondo.</small></label>'
    + '<label class="modal-field"><span>Movimento</span><select id="apMove">' + apMoveOptions(apMoveOf(s)) + '</select></label>'
    + '<label class="modal-field"><span>Velocità: <b id="apSpeedV"></b></span><input type="range" id="apSpeed" min="0.01" max="0.3" step="0.01" value="' + s.speed + '"></label>'
    + '<label class="modal-field"><span>Crop durante il movimento</span><select id="apCrop">' + apCropOptions(s.crop) + '</select></label>'
    + '<label class="modal-field" id="apCropRow"><span>Intensità crop: <b id="apCropAmtV"></b></span><input type="range" id="apCropAmt" min="0.1" max="1" step="0.05" value="' + (typeof s.cropAmt === 'number' ? s.cropAmt : 0.3) + '"><small>Crop in: dall’inquadratura normale a una più vicina. Crop out: da una vicina a quella normale. Avviene per tutto il tempo in scena.</small></label>'
    + '<label class="modal-field"><span>Tempo in questa scena (secondi)</span><input type="number" id="apDwell" min="2" max="600" step="1" value="' + s.dwell + '"></label>'
    + '<label class="modal-field"><span>Effetto di passaggio al passo successivo</span><select id="apFx">' + apFadeOptions(s.fade) + '</select></label>'
    + '<label class="modal-field"><span>Durata transizione: <b id="apFadeDurV"></b></span><input type="range" id="apFadeDur" min="0.3" max="3" step="0.1" value="' + s.fadeDur + '"></label>'
    + (steps.length > 1 ? '<button type="button" class="modal-btn ghost" id="apTry" style="width:100%;margin-bottom:6px;">⚡ Prova la transizione verso il passo successivo (dopo ~2 s)</button>' : '')
    + (steps.length > 1 ? '<button type="button" class="modal-btn ghost" id="apAll" style="width:100%;margin-bottom:4px;">Applica movimento, crop, tempo e transizione a tutti i passi</button>' : '')
    + '<div class="ap-sec">Fine riproduzione</div>'
    + '<label class="modal-field"><span>Dopo l\'ultimo passo</span><select id="apEnd">' + so('loop', apCfg.end, '↺ Ricomincia dall\'inizio') + so('stop', apCfg.end, '⏹ Si ferma') + '</select></label>'
    + '<div class="modal-actions">'
    + '<button class="modal-btn primary" id="apGoNext" style="width:100%;">' + (isLast ? 'Salva e aggiungi un altro passo ＋' : 'Salva e vai al passo successivo ›') + '</button>'
    + (steps.length > 1 ? '<button class="modal-btn danger" id="apDel">Elimina passo</button>' : '')
    + '<button class="modal-btn ghost" id="apCancel">Annulla</button>'
    + '<button class="modal-btn" id="apPrev" title="Riproduce il tour da questo passo, con i tempi impostati">▶ Anteprima da qui</button>'
    + '<button class="modal-btn primary" id="apSave">Salva</button>'
    + '</div>';

  showModal(html, function(panel){
    function g(q){ return panel.querySelector(q); }
    function commit(){
      s.pano = g('#apPhoto').value;
      s.lon = parseFloat(g('#apLon').value); s.lat = parseFloat(g('#apLat').value);
      s.move = g('#apMove').value; delete s.dir; s.speed = parseFloat(g('#apSpeed').value) || 0.04;
      s.crop = g('#apCrop').value; s.cropAmt = parseFloat(g('#apCropAmt').value) || 0.3;
      s.dwell = Math.max(2, parseFloat(g('#apDwell').value) || 8);
      s.fade = g('#apFx').value; s.fadeDur = parseFloat(g('#apFadeDur').value) || 1.2;
      apCfg.end = g('#apEnd').value;
    }
    function bindRange(id, valId, fmt, live){
      var r = g('#' + id), v = g('#' + valId);
      function upd(){ var n = parseFloat(r.value); v.textContent = fmt(n); if (live) live(n); }
      r.addEventListener('input', upd); upd();
    }
    bindRange('apLon', 'apLonV', function(n){ return n + '°'; }, function(n){ lon = n; });
    bindRange('apLat', 'apLatV', function(n){ return n + '°'; }, function(n){ lat = n; });
    bindRange('apSpeed', 'apSpeedV', function(n){ return n.toFixed(2) + ' (≈' + (n * 60).toFixed(1) + '°/s)'; });
    bindRange('apFadeDur', 'apFadeDurV', function(n){ return n.toFixed(1) + ' s'; });
    bindRange('apCropAmt', 'apCropAmtV', function(n){ return '+' + Math.round(n * 100) + '%'; });
    function syncCrop(){ g('#apCropRow').style.display = (g('#apCrop').value === 'none') ? 'none' : ''; }
    g('#apCrop').addEventListener('change', syncCrop); syncCrop();
    g('#apPhoto').addEventListener('change', function(){ commit(); s.lon = null; s.lat = null; renderApModal(si); });
    Array.prototype.forEach.call(panel.querySelectorAll('.ap-chip[data-i]'), function(b){
      b.addEventListener('click', function(){ commit(); renderApModal(parseInt(b.getAttribute('data-i'), 10)); });
    });
    g('#apAdd').addEventListener('click', function(){ commit(); apPickPhoto(si); });
    g('#apReorder').addEventListener('click', function(){ commit(); openApReorderModal(si); });
    var allBtn = g('#apAll');
    if (allBtn) allBtn.addEventListener('click', function(){
      commit();
      steps.forEach(function(t){ t.move = s.move; delete t.dir; t.crop = s.crop; t.cropAmt = s.cropAmt; t.speed = s.speed; t.dwell = s.dwell; t.fade = s.fade; t.fadeDur = s.fadeDur; });
      allBtn.textContent = '✓ Applicato a tutti i ' + steps.length + ' passi';
    });
    g('#apGoNext').addEventListener('click', function(){ commit(); if (isLast) apPickPhoto(si); else renderApModal(si + 1); });
    var del = g('#apDel');
    if (del) del.addEventListener('click', function(){ steps.splice(si, 1); renderApModal(Math.min(si, steps.length - 1)); });
    g('#apCancel').addEventListener('click', closeModal);
    g('#apSave').addEventListener('click', function(){ commit(); closeModal(); flashHint('🎬 Autopilot salvato', 2000); });
    g('#apPrev').addEventListener('click', function(){ commit(); closeModal(); apStartPreview(si, false); });
    var tryBtn = g('#apTry');
    if (tryBtn) tryBtn.addEventListener('click', function(){ commit(); closeModal(); apStartPreview(si, true); });
  });
}
