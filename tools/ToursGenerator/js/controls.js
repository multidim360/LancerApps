"use strict";

// ---------- Controlli UI ----------
document.getElementById('newTourBtn').addEventListener('click', function(){ fileInput.click(); });
document.getElementById('editTourBtn').addEventListener('click', function(){ importInput.click(); });
document.getElementById('openBtn').addEventListener('click', function(){ importInput.click(); });
document.getElementById('addBtn').addEventListener('click', function(){ fileInput.click(); });
document.getElementById('reorderBtn').addEventListener('click', openReorderModal);
document.getElementById('replaceBtn').addEventListener('click', function(){
  if (currentIndex < 0 || !panos[currentIndex]) return;
  startReplace(panos[currentIndex].id);
});
replaceInput.addEventListener('change', function(e){
  var f = e.target.files[0];
  replaceInput.value = '';
  var id = replaceTargetId;
  replaceTargetId = null;
  if (f && id) replacePanoImage(id, f);
});
fileInput.addEventListener('change', function(e){ loadFiles(e.target.files); fileInput.value = ''; });
importInput.addEventListener('change', function(e){
  var f = e.target.files[0];
  importInput.value = '';
  if (!f) return;
  if (panos.length && !confirm('Aprire «' + f.name + '»? Il tour attuale viene chiuso: le modifiche non esportate andranno perse.')) return;
  importTourFromFile(f);
});

document.getElementById('hotspotBtn').addEventListener('click', function(){
  hotspotMode = !hotspotMode;
  this.classList.toggle('active', hotspotMode);
  document.body.classList.toggle('hotspot-mode', hotspotMode);
  rebuildHotspotMarkers();
  flashHint(hotspotMode ? '📍 Tocca per creare un hotspot · trascina un pallino per spostarlo' : '👆 Trascina per guardarti intorno', 3500);
});

var autoBtnEl = document.getElementById('autoBtn');
var autoBtnIcoEl = autoBtnEl.querySelector('.ico');
function updateAutoBtnIcon(){
  if (autoBtnHover && autoRotate){
    autoBtnIcoEl.innerHTML = lucide('square');
    autoBtnEl.title = 'Ferma rotazione automatica';
  } else {
    autoBtnIcoEl.innerHTML = lucide(autoRotateDir >= 0 ? 'rotate-cw' : 'rotate-ccw');
    autoBtnEl.title = 'Rotazione automatica (doppio click per invertire il senso)';
  }
}
autoBtnEl.addEventListener('click', function(){
  if (autoBtnClickTimer) return;
  autoBtnClickTimer = setTimeout(function(){
    autoRotate = !autoRotate;
    autoBtnEl.classList.toggle('active', autoRotate);
    updateAutoBtnIcon();
    autoBtnClickTimer = null;
  }, 220);
});
autoBtnEl.addEventListener('dblclick', function(e){
  e.preventDefault();
  clearTimeout(autoBtnClickTimer);
  autoBtnClickTimer = null;
  autoRotateDir *= -1;
  updateAutoBtnIcon();
});
autoBtnEl.addEventListener('mouseenter', function(){ autoBtnHover = true; updateAutoBtnIcon(); });
autoBtnEl.addEventListener('mouseleave', function(){ autoBtnHover = false; updateAutoBtnIcon(); });
updateAutoBtnIcon();

document.getElementById('startViewBtn').addEventListener('click', function(){
  if (currentIndex < 0) return;
  panos[currentIndex].startLon = lon;
  panos[currentIndex].startLat = lat;
  flashHint('🎯 Inquadratura di partenza impostata per «' + panos[currentIndex].name + '»', 3000);
});

document.getElementById('panelBtn').addEventListener('click', function(){
  var closed = document.body.classList.toggle('panel-closed');
  this.classList.toggle('active', !closed);
  if (!closed && currentIndex >= 0) centerActiveThumb(thumbbarEl, currentIndex);
});

document.getElementById('speedBtn').addEventListener('click', openSpeedModal);

function openSpeedModal(){
  var html = ''
    + '<h3>Velocità rotazione automatica</h3>'
    + '<label class="modal-field"><span>Velocità: <span id="speedVal">' + autoRotateSpeed.toFixed(2) + '</span></span>'
    + '<input type="range" id="speedRange" min="0.01" max="0.3" step="0.01" value="' + autoRotateSpeed + '" style="width:100%;"></label>'
    + '<div class="modal-actions">'
    + '<button class="modal-btn ghost" id="speedCancel">Annulla</button>'
    + '<button class="modal-btn primary" id="speedSave">Salva</button>'
    + '</div>';
  showModal(html, function(panel){
    var range = panel.querySelector('#speedRange');
    var val = panel.querySelector('#speedVal');
    range.addEventListener('input', function(){ val.textContent = parseFloat(range.value).toFixed(2); });
    panel.querySelector('#speedCancel').addEventListener('click', closeModal);
    panel.querySelector('#speedSave').addEventListener('click', function(){
      autoRotateSpeed = parseFloat(range.value) || 0.04;
      closeModal();
    });
  });
}

document.getElementById('fsBtn').addEventListener('click', function(){
  var el = document.documentElement;
  if (!document.fullscreenElement){
    (el.requestFullscreen || el.webkitRequestFullscreen || function(){}).call(el);
  } else {
    (document.exitFullscreen || document.webkitExitFullscreen || function(){}).call(document);
  }
});
