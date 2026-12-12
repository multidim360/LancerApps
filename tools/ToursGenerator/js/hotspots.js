"use strict";

// ---------- Hotspot ----------
function screenToLonLat(p){
  var rect = renderer.domElement.getBoundingClientRect();
  var ndc = new THREE.Vector2(
    ((p.x - rect.left) / rect.width) * 2 - 1,
    -((p.y - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(ndc, camera);
  var hits = raycaster.intersectObject(mesh);
  if (!hits.length) return null;
  var dir = hits[0].point.clone().normalize();
  return {
    lat: 90 - THREE.MathUtils.radToDeg(Math.acos(Math.max(-1, Math.min(1, dir.y)))),
    lon: THREE.MathUtils.radToDeg(Math.atan2(dir.z, dir.x))
  };
}

function handleHotspotPlacement(p){
  var ll = screenToLonLat(p);
  if (!ll) return;
  openHotspotModal('create', { lon: ll.lon, lat: ll.lat });
}

function openHotspotModal(mode, data){
  if (currentIndex < 0) return;
  var otherPanos = panos.filter(function(p){ return p.id !== panos[currentIndex].id; });
  if (mode === 'create' && !otherPanos.length){
    alert('Aggiungi almeno un\'altra immagine prima di creare un collegamento.');
    return;
  }
  var options = otherPanos.map(function(p){
    var sel = (mode === 'edit' && p.id === data.targetId) ? ' selected' : '';
    return '<option value="' + p.id + '"' + sel + '>' + escapeHtml(p.name) + '</option>';
  }).join('');
  var labelVal = mode === 'edit' ? (data.label || '') : '';
  var html = ''
    + '<h3>' + (mode === 'edit' ? 'Modifica hotspot' : 'Nuovo hotspot') + '</h3>'
    + '<label class="modal-field"><span>Vai a</span><select id="hsTarget">' + options + '</select></label>'
    + '<label class="modal-field"><span>Etichetta (opzionale)</span><input type="text" id="hsLabel" placeholder="Usa il nome dell\'immagine" value="' + escapeHtml(labelVal) + '"></label>'
    + '<div class="modal-actions">'
    + (mode === 'edit' ? '<button class="modal-btn danger" id="hsDelete">Elimina</button>' : '')
    + '<button class="modal-btn ghost" id="hsCancel">Annulla</button>'
    + '<button class="modal-btn primary" id="hsSave">Salva</button>'
    + '</div>';
  showModal(html, function(panel){
    panel.querySelector('#hsCancel').addEventListener('click', closeModal);
    if (mode === 'edit'){
      panel.querySelector('#hsDelete').addEventListener('click', function(){
        deleteHotspot(data.id);
        closeModal();
      });
    }
    panel.querySelector('#hsSave').addEventListener('click', function(){
      var targetId = panel.querySelector('#hsTarget').value;
      var label = panel.querySelector('#hsLabel').value.trim();
      if (!targetId) return;
      if (mode === 'edit'){
        data.targetId = targetId;
        data.label = label;
      } else {
        panos[currentIndex].hotspots.push({ id: 'h' + (hotspotIdSeq++), lon: data.lon, lat: data.lat, targetId: targetId, label: label });
      }
      rebuildHotspotMarkers();
      closeModal();
    });
  });
}

function deleteHotspot(id){
  if (currentIndex < 0) return;
  panos[currentIndex].hotspots = panos[currentIndex].hotspots.filter(function(h){ return h.id !== id; });
  rebuildHotspotMarkers();
}

function goToHotspot(h){
  var idx = indexById(h.targetId);
  if (idx === -1) return;
  apStop();
  selectPano(idx);
}

function rebuildHotspotMarkers(){
  hotspotLayerEl.innerHTML = '';
  hotspotEls = [];
  if (currentIndex < 0) return;
  panos[currentIndex].hotspots.forEach(function(h){
    var el = document.createElement('div');
    el.className = 'hotspot-marker';
    var target = panoById(h.targetId);
    var label = (h.label && h.label.trim()) ? h.label : (target ? target.name : '—');
    el.innerHTML = '<div class="hotspot-pin"></div><span class="hotspot-tip">' + escapeHtml(label) + '</span>' + (hotspotMode ? '<div class="hotspot-del">✕</div>' : '');
    // In modalità hotspot: trascina il pallino per spostarlo (un semplice tocco apre la modifica)
    el.addEventListener('pointerdown', function(ev){
      if (!hotspotMode) return;
      if (ev.target.classList.contains('hotspot-del')) return;
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      ev.stopPropagation();
      ev.preventDefault();
      var sx = ev.clientX, sy = ev.clientY, moved = false;
      try { el.setPointerCapture(ev.pointerId); } catch (err) {}
      function onMove(e){
        if (!moved && Math.abs(e.clientX - sx) < 6 && Math.abs(e.clientY - sy) < 6) return;
        if (!moved){ moved = true; hotspotDragging = true; el.classList.add('moving'); hideHint(); }
        var ll = screenToLonLat({ x: e.clientX, y: e.clientY });
        if (ll){ h.lon = ll.lon; h.lat = ll.lat; }
      }
      function onUp(){
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp);
        el.removeEventListener('pointercancel', onUp);
        el.classList.remove('moving');
        hotspotDragging = false;
        if (moved){
          el._justDragged = true;
          setTimeout(function(){ el._justDragged = false; }, 60);
        }
      }
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onUp);
    });
    el.addEventListener('click', function(ev){
      ev.stopPropagation();
      if (el._justDragged){ el._justDragged = false; return; }
      if (hotspotMode){
        if (ev.target.classList.contains('hotspot-del')){ deleteHotspot(h.id); return; }
        openHotspotModal('edit', h);
      } else {
        goToHotspot(h);
      }
    });
    hotspotLayerEl.appendChild(el);
    hotspotEls.push({ el: el, data: h });
  });
}

function updateHotspotPositions(){
  if (!hotspotEls.length) return;
  var w = viewWidth(), h = viewHeight();
  var camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  hotspotEls.forEach(function(item){
    var pphi = THREE.MathUtils.degToRad(90 - item.data.lat);
    var ttheta = THREE.MathUtils.degToRad(item.data.lon);
    var R = 480;
    var p = new THREE.Vector3(
      R * Math.sin(pphi) * Math.cos(ttheta),
      R * Math.cos(pphi),
      R * Math.sin(pphi) * Math.sin(ttheta)
    );
    var dir = p.clone().normalize();
    var dot = camDir.dot(dir);
    if (dot <= 0.05){ item.el.style.display = 'none'; return; }
    var ndc = p.clone().project(camera);
    var x = (ndc.x * 0.5 + 0.5) * w;
    var y = (-(ndc.y * 0.5) + 0.5) * h;
    item.el.style.display = '';
    item.el.style.left = x + 'px';
    item.el.style.top = y + 'px';
    item.el.style.opacity = Math.min(1, (dot - 0.05) / 0.25 + 0.3);
  });
}
