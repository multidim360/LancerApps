// Logica del tour pubblicato. Viene copiata (tramite toString) dentro i file esportati:
// non deve usare variabili esterne, tranne THREE, createAutopilot e buildTourZip.
function tourViewer(DATA){
"use strict";
var panos = DATA.panos;
var currentIndex = -1;
var scene, camera, renderer, mesh;
var lon=0, lat=0, phi=0, theta=0;
var isPointerDown=false, pointerStartX=0, pointerStartY=0, startLon=0, startLat=0;
var autoRotate=false;
var autoRotateSpeed=(typeof DATA.autoRotateSpeed==="number")?DATA.autoRotateSpeed:0.04;
var autoRotateDir=(DATA.autoRotateDir===1||DATA.autoRotateDir===-1)?DATA.autoRotateDir:1;
var autoBtnHover=false;
var autoBtnClickTimer=null;
var hotspotEls=[];
var hintTimer=null;
var viewerEl=document.getElementById("viewer");
var hotspotLayerEl=document.getElementById("hotspotLayer");
var thumbbarEl=document.getElementById("thumbbar");
var hintEl=document.getElementById("hint");
var titleBadgeEl=document.getElementById("title-badge");
var loadingEl=document.getElementById("loading");
function setupThumbNav(bar, prev, next){
  function update(){
    var max = bar.scrollWidth - bar.clientWidth;
    var overflow = max > 2;
    prev.style.display = next.style.display = overflow ? "" : "none";
    prev.disabled = bar.scrollLeft <= 1;
    next.disabled = bar.scrollLeft >= max - 1;
  }
  function attach(btn, dir){
    var holdTimer = null, raf = null, held = false;
    function loop(){ bar.scrollLeft += dir * 12; raf = requestAnimationFrame(loop); }
    function stop(e){
      clearTimeout(holdTimer);
      if (raf){ cancelAnimationFrame(raf); raf = null; }
      if (e && e.type === "pointerup" && !held && !btn.disabled){
        bar.scrollBy({ left: dir * Math.max(80, bar.clientWidth * 0.8), behavior: "smooth" });
      }
      held = false;
    }
    btn.addEventListener("pointerdown", function(e){
      e.preventDefault(); e.stopPropagation();
      held = false;
      holdTimer = setTimeout(function(){ held = true; loop(); }, 350);
    });
    btn.addEventListener("pointerup", stop);
    btn.addEventListener("pointerleave", stop);
    btn.addEventListener("pointercancel", stop);
  }
  attach(prev, -1); attach(next, 1);
  bar.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  bar.addEventListener("wheel", function(e){
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)){ bar.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  return update;
}
function centerActiveThumb(bar, idx){
  var t = bar.querySelectorAll(".thumb")[idx];
  if (!t) return;
  var br = bar.getBoundingClientRect(), tr = t.getBoundingClientRect();
  var delta = (tr.left - br.left) - (bar.clientWidth - tr.width) / 2;
  bar.scrollBy({ left: delta, behavior: "smooth" });
}
var updateThumbNav = setupThumbNav(thumbbarEl, document.getElementById("thumbPrev"), document.getElementById("thumbNext"));
var userZoom=1, zoomTarget=1, apZoom=1, ZOOM_MIN=0.25, ZOOM_MAX=4, ZOOM_PIVOT=0.75, camDist=0;
var zoomSliderEl=document.getElementById("zoomSlider"), zoomValEl=document.getElementById("zoomVal");
function applyZoom(){
  if (!camera) return;
  var z=Math.max(0.05, userZoom*apZoom), f, dist=0;
  var f0=2*Math.atan(Math.tan(75*Math.PI/360)/ZOOM_PIVOT)*180/Math.PI;
  if (z>=ZOOM_PIVOT){
    f=Math.max(8, 2*Math.atan(Math.tan(75*Math.PI/360)/z)*180/Math.PI);
  } else {
    /* sotto 0.75x il campo visivo non basta: la camera arretra dal centro e si vede la curvatura della sfera */
    var u=Math.min(1, (ZOOM_PIVOT-z)/(ZOOM_PIVOT-ZOOM_MIN));
    f=f0+(130-f0)*u; dist=440*Math.pow(u,1.5);
  }
  camDist=dist;
  if (Math.abs(f-camera.fov)>0.001){ camera.fov=f; camera.updateProjectionMatrix(); }
}
function setZoomTarget(z, fromSlider){
  zoomTarget=Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
  if (!fromSlider) zoomSliderEl.value=Math.log(zoomTarget)/Math.log(4);
  zoomValEl.textContent=(zoomTarget<1?zoomTarget.toFixed(2):zoomTarget.toFixed(1))+"×";
}
function stepZoom(){
  var r=Math.log(zoomTarget/userZoom);
  if (Math.abs(r)<0.002){ userZoom=zoomTarget; return; }
  userZoom*=Math.exp(r*0.25);
}
function userTookControl(){ if (typeof AP!=="undefined" && AP && AP.isPlaying()) AP.pause(); }
function initThree(){
  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 1, 1100);
  var geometry=new THREE.SphereGeometry(500,64,40);
  geometry.scale(-1,1,1);
  var material=new THREE.MeshBasicMaterial({color:0xffffff});
  mesh=new THREE.Mesh(geometry, material);
  scene.add(mesh);
  renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  viewerEl.appendChild(renderer.domElement);
  var mt=(renderer.capabilities&&renderer.capabilities.maxTextureSize)||4096;
  maxTexSize=Math.min(mt, isTouchDev?4096:8192); MAX_TEX=isTouchDev?3:5;
  renderer.domElement.addEventListener("webglcontextlost", function(ev){ ev.preventDefault(); showError("Memoria grafica esaurita", "Il dispositivo ha interrotto la grafica 3D. Ricarica la pagina; se succede ancora, esporta il tour a risoluzione ridotta."); });
  window.addEventListener("resize", onResize);
  startViewer();
  animate();
}
function onResize(){
  camera.aspect=window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
function animate(){
  requestAnimationFrame(animate);
  updateCamera();
  stepZoom(); applyZoom();
  updateHotspotPositions();
  renderer.render(scene, camera);
}
function updateCamera(){
  if (autoRotate && !isPointerDown) lon += autoRotateSpeed*autoRotateDir;
  lat = Math.max(-85, Math.min(85, lat));
  phi = THREE.MathUtils.degToRad(90-lat);
  theta = THREE.MathUtils.degToRad(lon);
  var x=500*Math.sin(phi)*Math.cos(theta);
  var y=500*Math.cos(phi);
  var z=500*Math.sin(phi)*Math.sin(theta);
  var kd=camDist/500; camera.position.set(-x*kd,-y*kd,-z*kd);
  camera.lookAt(x,y,z);
}
function getPoint(e){
  if (e.touches && e.touches.length) return {x:e.touches[0].clientX,y:e.touches[0].clientY};
  if (e.changedTouches && e.changedTouches.length) return {x:e.changedTouches[0].clientX,y:e.changedTouches[0].clientY};
  return {x:e.clientX,y:e.clientY};
}
var pinching=false, pinchD0=1, pinchZ0=1;
function touchDist(e){ var a=e.touches[0], b=e.touches[1], dx=a.clientX-b.clientX, dy=a.clientY-b.clientY; return Math.sqrt(dx*dx+dy*dy); }
function onPointerDown(e){
  userTookControl();
  if (e.touches && e.touches.length>=2){
    pinching=true; isPointerDown=false; viewerEl.classList.remove("dragging");
    pinchD0=touchDist(e)||1; pinchZ0=zoomTarget; hideHint(); return;
  }
  isPointerDown=true; viewerEl.classList.add("dragging");
  var p=getPoint(e); pointerStartX=p.x; pointerStartY=p.y; startLon=lon; startLat=lat;
  hideHint();
}
function onPointerMove(e){
  if (pinching){ if (e.touches && e.touches.length>=2) setZoomTarget(pinchZ0*touchDist(e)/pinchD0); return; }
  if (!isPointerDown) return;
  var p=getPoint(e), k=Math.min(1.15, camera.fov/75);
  lon=(pointerStartX-p.x)*0.15*k+startLon;
  lat=(p.y-pointerStartY)*0.15*k+startLat;
}
function onPointerUp(e){
  if (e && e.touches){
    if (e.touches.length>=2) return;
    if (e.touches.length===1){
      var t=e.touches[0]; pinching=false;
      pointerStartX=t.clientX; pointerStartY=t.clientY; startLon=lon; startLat=lat; isPointerDown=true;
      return;
    }
  }
  pinching=false; isPointerDown=false; viewerEl.classList.remove("dragging");
}
viewerEl.addEventListener("mousedown", onPointerDown);
window.addEventListener("mousemove", onPointerMove);
window.addEventListener("mouseup", onPointerUp);
viewerEl.addEventListener("touchstart", onPointerDown, {passive:true});
viewerEl.addEventListener("touchmove", onPointerMove, {passive:true});
viewerEl.addEventListener("touchend", onPointerUp);
viewerEl.addEventListener("touchcancel", onPointerUp);
viewerEl.addEventListener("wheel", function(e){
  e.preventDefault(); userTookControl();
  var d=e.deltaY*(e.deltaMode===1?16:1);
  setZoomTarget(zoomTarget*Math.exp(-d*(e.ctrlKey?0.01:0.0015)));
}, {passive:false});
document.addEventListener("gesturestart", function(e){ e.preventDefault(); });
document.getElementById("zoomIn").addEventListener("click", function(){ userTookControl(); setZoomTarget(zoomTarget*1.25); });
document.getElementById("zoomOut").addEventListener("click", function(){ userTookControl(); setZoomTarget(zoomTarget/1.25); });
zoomSliderEl.addEventListener("input", function(){ userTookControl(); setZoomTarget(Math.pow(4, parseFloat(zoomSliderEl.value)||0), true); });
zoomValEl.addEventListener("click", function(){ userTookControl(); setZoomTarget(1); });
window.addEventListener("keydown", function(e){
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key==="+" || e.key==="="){ userTookControl(); setZoomTarget(zoomTarget*1.25); }
  else if (e.key==="-" || e.key==="_"){ userTookControl(); setZoomTarget(zoomTarget/1.25); }
  else if (e.key==="0"){ userTookControl(); setZoomTarget(1); }
});
function hideHint(){ hintEl.classList.add("hidden"); }
function flashHint(text, ms){ hintEl.textContent=text; hintEl.classList.remove("hidden"); clearTimeout(hintTimer); hintTimer=setTimeout(hideHint, ms||4500); }
flashHint("👆 Trascina per guardarti intorno · pizzica o usa la rotellina per lo zoom (allontanati per vedere la sfera) · tocca i pallini per spostarti", 5000);
function panoById(id){ for (var i=0;i<panos.length;i++){ if (panos[i].id===id) return panos[i]; } return null; }
function indexById(id){ for (var i=0;i<panos.length;i++){ if (panos[i].id===id) return i; } return -1; }
function escapeHtml(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]; }); }
var MAX_TEX=3, maxTexSize=4096, useCount=0, showToken=0, wantIdx=-1, prefetchTimer=null;
var isTouchDev=(navigator.maxTouchPoints>0)||/iPhone|iPad|iPod|Android/i.test(navigator.userAgent||"");
function showError(title, msg){
  var box=document.getElementById("errbar"); if(!box) return;
  while (box.children.length>=3) box.removeChild(box.firstChild);
  var d=document.createElement("div"); d.className="errmsg";
  var b=document.createElement("b"); b.textContent=title; d.appendChild(b);
  d.appendChild(document.createTextNode(msg||""));
  var x=document.createElement("span"); x.className="x"; x.textContent="✕";
  x.addEventListener("click", function(){ if (d.parentNode) d.parentNode.removeChild(d); });
  d.appendChild(x); box.appendChild(d);
}
function fatal(title, msg, hint){
  loadingEl.classList.remove("show");
  document.getElementById("fatalT").textContent=title;
  document.getElementById("fatalM").textContent=msg||"";
  document.getElementById("fatalH").textContent=hint||"";
  document.getElementById("fatal").classList.add("show");
}
window.addEventListener("error", function(e){
  var m=e&&e.message; if (!m || m==="Script error." || m.indexOf("ResizeObserver")===0) return;
  showError("Errore imprevisto", m);
});
window.addEventListener("unhandledrejection", function(e){
  var r=e&&e.reason; showError("Errore imprevisto", (r&&r.message)?r.message:String(r));
});
function evictIfNeeded(keepIdx){
  var loaded=[];
  panos.forEach(function(p,i){ if (p.texture) loaded.push(i); });
  while (loaded.length>MAX_TEX){
    var worst=-1, wu=Infinity;
    loaded.forEach(function(i){
      if (i===currentIndex || i===keepIdx || i===wantIdx) return;
      var u=panos[i].used||0; if (u<wu){ wu=u; worst=i; }
    });
    if (worst<0) break;
    panos[worst].texture.dispose(); panos[worst].texture=null;
    loaded.splice(loaded.indexOf(worst),1);
  }
}
function textureFailed(p, why){
  p.failed=true;
  var ws=p.waiters||[]; p.waiters=null;
  showError("Immagine non caricata: "+p.name, why+" Esporta di nuovo il tour a risoluzione ridotta (consigliata per i telefoni).");
  ws.forEach(function(cb){ cb(false); });
}
function ensureTexture(p, cb){
  if (p.texture){ cb(true); return; }
  if (p.failed){ cb(false); return; }
  if (p.waiters){ p.waiters.push(cb); return; }
  p.waiters=[cb];
  var img=new Image();
  img.onload=function(){
    var w=img.naturalWidth, h=img.naturalHeight, tex;
    if (!w || !h){ textureFailed(p, "Il dispositivo non riesce a decodificarla (troppo grande)."); return; }
    try{
      var srcImg=img;
      if (w>maxTexSize || h>maxTexSize){
        var s=Math.min(maxTexSize/w, maxTexSize/h);
        var cv=document.createElement("canvas");
        cv.width=Math.max(1,Math.floor(w*s)); cv.height=Math.max(1,Math.floor(h*s));
        cv.getContext("2d").drawImage(img,0,0,cv.width,cv.height);
        srcImg=cv;
      }
      tex=new THREE.Texture(srcImg);
      tex.generateMipmaps=false; tex.minFilter=THREE.LinearFilter;
      tex.needsUpdate=true;
    } catch(err){ textureFailed(p, "Memoria insufficiente per elaborarla."); return; }
    p.texture=tex; p.used=++useCount;
    var ws=p.waiters; p.waiters=null;
    evictIfNeeded(panos.indexOf(p));
    ws.forEach(function(cb){ cb(true); });
  };
  img.onerror=function(){ textureFailed(p, "Il file è danneggiato oppure troppo grande per questo dispositivo."); };
  img.src=p.image||p.dataURL;
}
function prefetchTexture(i){
  var p=panos[i];
  if (!p || p.texture || p.failed || p.waiters) return;
  ensureTexture(p, function(){});
}
function idlePrefetch(index){
  clearTimeout(prefetchTimer);
  prefetchTimer=setTimeout(function(){
    if (currentIndex!==index) return;
    if (typeof AP!=="undefined" && AP && AP.isPlaying()) return;
    var hs=panos[index].hotspots||[], n=0;
    for (var k=0;k<hs.length && n<MAX_TEX-1;k++){
      var ti=indexById(hs[k].targetId);
      if (ti>=0 && ti!==index && !panos[ti].texture && !panos[ti].failed){ prefetchTexture(ti); n++; }
    }
  }, 600);
}
function selectPano(index, cb){
  if (index<0||index>=panos.length) return;
  var p=panos[index];
  wantIdx=index;
  if (p.texture){ showPano(index); if (cb) cb(true); return; }
  var token=++showToken;
  loadingEl.classList.toggle("soft", currentIndex>=0);
  loadingEl.classList.add("show");
  ensureTexture(p, function(ok){
    if (token!==showToken) return;
    loadingEl.classList.remove("show");
    if (!ok){ if (cb) cb(false); return; }
    showPano(index);
    if (cb) cb(true);
  });
}
function startViewer(){
  var si=indexById(DATA.startId); if (si<0) si=0;
  panos.forEach(function(pp,ii){ addThumbnail(ii); });
  function tryStart(k){
    if (k>=panos.length){
      fatal("Nessuna immagine caricata", "Le immagini del tour non si sono caricate su questo dispositivo.", "Esporta di nuovo il tour a risoluzione ridotta (consigliata per i telefoni).");
      return;
    }
    selectPano((si+k)%panos.length, function(ok){ if (!ok) tryStart(k+1); });
  }
  var saved=readPosition(), savedIdx=saved?indexById(saved.id):-1;
  if (savedIdx<0 || panos[savedIdx].name!==saved.name){ tryStart(0); return; }
  selectPano(savedIdx, function(ok){
    if (!ok){ tryStart(0); return; }
    lon=saved.lon; lat=saved.lat;
    setZoomTarget(saved.zoom); userZoom=zoomTarget;
    savePosition();
  });
}
// Posizione di navigazione: resta in localStorage, così ricaricando la pagina (F5) si riparte da dove si era.
// La chiave contiene il percorso, per non mescolare tour diversi pubblicati sullo stesso sito.
var POS_KEY="tour360:"+location.pathname;
function savePosition(){
  if (currentIndex<0) return;
  var p=panos[currentIndex];
  try { localStorage.setItem(POS_KEY, JSON.stringify({id:p.id, name:p.name, lon:lon, lat:lat, zoom:zoomTarget})); } catch(err){}
}
function readPosition(){
  try {
    var s=JSON.parse(localStorage.getItem(POS_KEY));
    return (s && isFinite(s.lon) && isFinite(s.lat) && isFinite(s.zoom)) ? s : null;
  } catch(err){ return null; }   // memoria bloccata o dato non valido: si parte dall'inizio
}
window.addEventListener("pagehide", savePosition);
document.addEventListener("visibilitychange", function(){ if (document.visibilityState==="hidden") savePosition(); });
function showPano(index){
  if (index<0||index>=panos.length) return;
  showToken++; loadingEl.classList.remove("show");
  currentIndex=index;
  var p=panos[index];
  if (typeof p.startLon==="number" && typeof p.startLat==="number"){ lon=p.startLon; lat=p.startLat; }
  mesh.material.map=p.texture;
  mesh.material.color.set(0xffffff);
  mesh.material.needsUpdate=true;
  titleBadgeEl.textContent=p.name;
  Array.prototype.forEach.call(document.querySelectorAll(".thumb"), function(t,i){ t.classList.toggle("active", i===index); });
  centerActiveThumb(thumbbarEl, index);
  rebuildHotspotMarkers();
  p.used=++useCount; evictIfNeeded(index); idlePrefetch(index);
  savePosition();
}
function addThumbnail(index){
  var p=panos[index];
  var thumb=document.createElement("div");
  thumb.className="thumb";
  var im=document.createElement("img");
  im.alt=""; im.src=p.thumb||p.image||p.dataURL;
  thumb.appendChild(im);
  var lb=document.createElement("div"); lb.className="thumb-label"; lb.textContent=p.name;
  thumb.appendChild(lb);
  thumb.addEventListener("click", function(){ if (AP) AP.stop(); selectPano(index); });
  thumbbarEl.appendChild(thumb);
  updateThumbNav();
}
function rebuildHotspotMarkers(){
  hotspotLayerEl.innerHTML="";
  hotspotEls=[];
  if (currentIndex<0) return;
  (panos[currentIndex].hotspots||[]).forEach(function(h){
    var el=document.createElement("div");
    el.className="hotspot-marker";
    var target=panoById(h.targetId);
    var label=(h.label && h.label.trim())?h.label:(target?target.name:"—");
    el.innerHTML="<div class=\"hotspot-pin\"></div><span class=\"hotspot-tip\">"+escapeHtml(label)+"</span>";
    el.addEventListener("click", function(ev){
      ev.stopPropagation();
      var idx=indexById(h.targetId);
      if (idx>=0){ if (AP) AP.stop(); selectPano(idx); }
    });
    hotspotLayerEl.appendChild(el);
    hotspotEls.push({el:el, data:h});
  });
}
function updateHotspotPositions(){
  if (!hotspotEls.length) return;
  var w=window.innerWidth, h=window.innerHeight;
  var camDir=new THREE.Vector3();
  camera.getWorldDirection(camDir);
  hotspotEls.forEach(function(item){
    var pphi=THREE.MathUtils.degToRad(90-item.data.lat);
    var ttheta=THREE.MathUtils.degToRad(item.data.lon);
    var R=480;
    var p=new THREE.Vector3(R*Math.sin(pphi)*Math.cos(ttheta), R*Math.cos(pphi), R*Math.sin(pphi)*Math.sin(ttheta));
    var dir=p.clone().normalize();
    var dot=camDir.dot(dir);
    if (dot<=0.05){ item.el.style.display="none"; return; }
    var ndc=p.clone().project(camera);
    var x=(ndc.x*0.5+0.5)*w;
    var y=(-(ndc.y*0.5)+0.5)*h;
    item.el.style.display="";
    item.el.style.left=x+"px";
    item.el.style.top=y+"px";
    item.el.style.opacity=Math.min(1, (dot-0.05)/0.25+0.3);
  });
}
var autoBtnEl=document.getElementById("autoBtn");
function updateAutoBtnIcon(){
  if (autoBtnHover && autoRotate){ autoBtnEl.textContent="⏹"; autoBtnEl.title="Ferma rotazione automatica"; }
  else { autoBtnEl.textContent=autoRotateDir>=0?"↻":"↺"; autoBtnEl.title="Rotazione automatica (doppio click per invertire il senso)"; }
}
autoBtnEl.addEventListener("click", function(){
  if (autoBtnClickTimer) return;
  autoBtnClickTimer=setTimeout(function(){
    autoRotate=!autoRotate; if (autoRotate) userTookControl();
    autoBtnEl.classList.toggle("active", autoRotate);
    updateAutoBtnIcon();
    autoBtnClickTimer=null;
  }, 220);
});
autoBtnEl.addEventListener("dblclick", function(e){
  e.preventDefault();
  clearTimeout(autoBtnClickTimer);
  autoBtnClickTimer=null;
  autoRotateDir*=-1;
  updateAutoBtnIcon();
});
autoBtnEl.addEventListener("mouseenter", function(){ autoBtnHover=true; updateAutoBtnIcon(); });
autoBtnEl.addEventListener("mouseleave", function(){ autoBtnHover=false; updateAutoBtnIcon(); });
updateAutoBtnIcon();
document.getElementById("fsBtn").addEventListener("click", function(){
  var el=document.documentElement;
  if (!document.fullscreenElement){ (el.requestFullscreen||el.webkitRequestFullscreen||function(){}).call(el); }
  else { (document.exitFullscreen||document.webkitExitFullscreen||function(){}).call(document); }
});
if (DATA.allowDownload && typeof buildTourZip==="function"){
  var dlBtn=document.createElement("div");
  dlBtn.className="icon-btn"; dlBtn.id="dlBtn"; dlBtn.title="Scarica tutte le immagini (ZIP)"; dlBtn.textContent="\u2B07\uFE0F";
  var fsB=document.getElementById("fsBtn"); fsB.parentNode.insertBefore(dlBtn, fsB);
  dlBtn.addEventListener("click", function(){
    loadingEl.classList.add("show");
    buildTourZip(panos).then(function(blob){
      var url=URL.createObjectURL(blob), a=document.createElement("a");
      a.href=url; a.download="immagini-tour360.zip"; document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
    }).catch(function(err){ alert("Errore durante il download delle immagini: "+(err&&err.message?err.message:err)); })
      .then(function(){ loadingEl.classList.remove("show"); });
  });
}
var apCfg=DATA.autopilot||null;
var apFadeEl=document.getElementById("apFade");
var apPlayBtn=document.getElementById("apPlayBtn");
var AP=createAutopilot({
  getPanos:function(){return panos;},
  getCfg:function(){return apCfg||{steps:[],end:"loop"};},
  show:function(i,lo,la){ showPano(i); if(typeof lo==="number") lon=lo; if(typeof la==="number") lat=la; else if(typeof panos[i].startLat!=="number") lat=0; },
  prepare:function(i,cb){ wantIdx=i; ensureTexture(panos[i], cb); },
  prefetch:function(i){ prefetchTexture(i); },
  addLon:function(d){ lon+=d; },
  addLat:function(d){ lat+=d; },
  getLat:function(){ return lat; },
  setZoom:function(z){ apZoom=z; applyZoom(); },
  isDragging:function(){ return isPointerDown||pinching; },
  fadeEl:apFadeEl,
  snapshot:function(el){ updateCamera(); renderer.render(scene,camera); var c=renderer.domElement; if(el.width!==c.width||el.height!==c.height){ el.width=c.width; el.height=c.height; } var cx=el.getContext("2d"); cx.setTransform(1,0,0,1,0,0); cx.globalAlpha=1; cx.globalCompositeOperation="source-over"; cx.clearRect(0,0,el.width,el.height); cx.drawImage(c,0,0); },
  fill:function(el,col){ el.width=2; el.height=2; var x=el.getContext("2d"); x.fillStyle=col; x.fillRect(0,0,2,2); },
  onState:function(pl){ apPlayBtn.textContent=pl?"⏸":"▶"; apPlayBtn.classList.toggle("active",pl); hotspotLayerEl.style.display=pl?"none":""; if (pl) setZoomTarget(1); }
});
if(!apCfg||!apCfg.steps||!apCfg.steps.length) apPlayBtn.style.display="none";
apPlayBtn.addEventListener("click", function(){
  if (AP.isPlaying()){ AP.pause(); return; }
  if (AP.isActive()){ AP.resume(); return; }
  autoRotate=false; autoBtnEl.classList.remove("active"); updateAutoBtnIcon();
  AP.start();
});
if (typeof THREE==="undefined"){
  fatal("Libreria 3D non caricata", "Il file non riesce a caricare la libreria grafica: serve una connessione a internet, oppure il file è stato aperto in un visualizzatore che blocca gli script.", "Apri il file con Safari o Chrome, oppure riesporta il tour da un computer connesso a internet.");
} else {
  try { initThree(); } catch (err) {
    fatal("Grafica 3D non disponibile", "Impossibile avviare WebGL su questo dispositivo: "+(err&&err.message?err.message:err), "Prova con un altro browser (Safari o Chrome).");
  }
}
}
