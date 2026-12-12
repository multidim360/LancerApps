"use strict";

// ---------- Stato ----------
var panos = [];        // { id, name, url, file, texture, hotspots:[{id,lon,lat,targetId,label}] }
var currentIndex = -1;
var panoIdSeq = 1;
var hotspotIdSeq = 1;
var scene, camera, renderer, mesh, raycaster;
var lon = 0, lat = 0, phi = 0, theta = 0;
var isPointerDown = false, pointerStartX = 0, pointerStartY = 0, startLon = 0, startLat = 0;
var pointerMoveDist = 0, pointerDownTime = 0;
var autoRotate = false;
var autoRotateSpeed = 0.04;
var autoRotateDir = 1;
var autoBtnHover = false;
var autoBtnClickTimer = null;
var lastExportFileName = 'tour360-export.html';
var lastExportRes = 'reduced';
var lastExportAllowDl = false;
var hotspotMode = false;
var hotspotEls = [];
var hotspotDragging = false;
var modalOverlayEl = null;
var hintTimer = null;
var threeSrcCache = null;
var tourStartId = null;       // id dell'immagine con cui parte il tour esportato
var replaceTargetId = null;   // id dell'immagine in corso di sostituzione

var viewerEl = document.getElementById('viewer');
var hotspotLayerEl = document.getElementById('hotspotLayer');
var emptyStateEl = document.getElementById('empty-state');
var topbarEl = document.getElementById('topbar');
var thumbbarWrapEl = document.getElementById('thumbbar-wrap');
var thumbbarEl = document.getElementById('thumbbar');
var hintEl = document.getElementById('hint');
var titleBadgeEl = document.getElementById('title-badge');
var loadingEl = document.getElementById('loading');
var fileInput = document.getElementById('fileInput');
var importInput = document.getElementById('importInput');
var replaceInput = document.getElementById('replaceInput');

// ---------- Pannello miniature ----------
function centerActiveThumb(bar, idx){
  var t = bar.querySelectorAll(".thumb")[idx];
  if (!t) return;
  var br = bar.getBoundingClientRect(), tr = t.getBoundingClientRect();
  var delta = (tr.top - br.top) - (bar.clientHeight - tr.height) / 2;
  bar.scrollBy({ top: delta, behavior: "smooth" });
}

// ---------- Three.js setup ----------
function initThree(){
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(75, viewWidth() / viewHeight(), 1, 1100);

  var geometry = new THREE.SphereGeometry(500, 64, 40);
  geometry.scale(-1, 1, 1);
  var material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  raycaster = new THREE.Raycaster();

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(viewWidth(), viewHeight());
  viewerEl.appendChild(renderer.domElement);

  window.addEventListener('resize', onResize);
  // la vista cambia misura anche quando compaiono la barra o il pannello delle immagini
  if (window.ResizeObserver) new ResizeObserver(onResize).observe(viewerEl);
  animate();
}

function viewWidth(){ return viewerEl.clientWidth || window.innerWidth; }
function viewHeight(){ return viewerEl.clientHeight || window.innerHeight; }
function onResize(){
  camera.aspect = viewWidth() / viewHeight();
  camera.updateProjectionMatrix();
  renderer.setSize(viewWidth(), viewHeight());
}

function animate(){
  requestAnimationFrame(animate);
  updateCamera();
  updateHotspotPositions();
  renderer.render(scene, camera);
}

function updateCamera(){
  if (autoRotate && !isPointerDown && !hotspotDragging) lon += autoRotateSpeed * autoRotateDir;
  lat = Math.max(-85, Math.min(85, lat));
  phi = THREE.MathUtils.degToRad(90 - lat);
  theta = THREE.MathUtils.degToRad(lon);
  var x = 500 * Math.sin(phi) * Math.cos(theta);
  var y = 500 * Math.cos(phi);
  var z = 500 * Math.sin(phi) * Math.sin(theta);
  camera.lookAt(x, y, z);
}

// ---------- Drag / touch ----------
function getPoint(e){
  if (e.touches && e.touches.length) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
  if (e.changedTouches && e.changedTouches.length) return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
  return { x: e.clientX, y: e.clientY };
}
function onPointerDown(e){
  if (typeof AP !== 'undefined' && AP && AP.isPlaying()) AP.pause();   // il tocco mette in pausa il tour
  isPointerDown = true;
  viewerEl.classList.add('dragging');
  var p = getPoint(e);
  pointerStartX = p.x; pointerStartY = p.y;
  startLon = lon; startLat = lat;
  pointerMoveDist = 0;
  pointerDownTime = Date.now();
  hideHint();
}
function onPointerMove(e){
  if (!isPointerDown) return;
  var p = getPoint(e);
  pointerMoveDist = Math.max(pointerMoveDist, Math.abs(p.x - pointerStartX), Math.abs(p.y - pointerStartY));
  lon = (pointerStartX - p.x) * 0.15 + startLon;
  lat = (p.y - pointerStartY) * 0.15 + startLat;
}
function onPointerUp(e){
  isPointerDown = false;
  viewerEl.classList.remove('dragging');
  if (hotspotMode && currentIndex >= 0 && pointerMoveDist < 6 && (Date.now() - pointerDownTime) < 600){
    handleHotspotPlacement(getPoint(e));
  }
}
viewerEl.addEventListener('mousedown', onPointerDown);
window.addEventListener('mousemove', onPointerMove);
window.addEventListener('mouseup', onPointerUp);
viewerEl.addEventListener('touchstart', onPointerDown, { passive: true });
viewerEl.addEventListener('touchmove', onPointerMove, { passive: true });
viewerEl.addEventListener('touchend', onPointerUp);

function hideHint(){
  hintEl.classList.add('hidden');
}
function flashHint(text, ms){
  hintEl.textContent = text;
  hintEl.classList.remove('hidden');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hideHint, ms || 4500);
}
var dragHintShown = false;
function maybeShowDragHint(){
  if (dragHintShown) return;
  dragHintShown = true;
  flashHint('👆 Trascina per guardarti intorno', 4500);
}

// ---------- Utility ----------
function escapeHtml(s){
  return String(s).replace(/[&<>"]/g, function(c){
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}
function panoById(id){
  for (var i = 0; i < panos.length; i++){ if (panos[i].id === id) return panos[i]; }
  return null;
}
function indexById(id){
  for (var i = 0; i < panos.length; i++){ if (panos[i].id === id) return i; }
  return -1;
}

// ---------- Modale generica ----------
function showModal(innerHtml, onReady){
  closeModal();
  modalOverlayEl = document.createElement('div');
  modalOverlayEl.className = 'modal-overlay';
  modalOverlayEl.innerHTML = '<div class="modal-panel">' + innerHtml + '</div>';
  modalOverlayEl.addEventListener('click', function(e){
    if (e.target === modalOverlayEl) closeModal();
  });
  document.body.appendChild(modalOverlayEl);
  if (onReady) onReady(modalOverlayEl.querySelector('.modal-panel'));
}
function closeModal(){
  if (modalOverlayEl && modalOverlayEl.parentNode){
    modalOverlayEl.parentNode.removeChild(modalOverlayEl);
  }
  modalOverlayEl = null;
}
