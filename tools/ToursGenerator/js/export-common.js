"use strict";

var EXPORT_MAX_DIM = 4096, EXPORT_JPEG_Q = 0.86, THUMB_W = 256, THUMB_H = 128;

function setLoadingText(t){ var el = document.getElementById('loadingText'); if (el) el.textContent = t || ''; }

function loadImageFile(file){
  return new Promise(function(resolve, reject){
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function(){ resolve({ img: img, url: url }); };
    img.onerror = function(){ URL.revokeObjectURL(url); reject(new Error('Impossibile leggere l\'immagine "' + (file.name || '') + '".')); };
    img.src = url;
  });
}
function canvasJpeg(img, w, h, q){
  var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  var cx = cv.getContext('2d');
  cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h);
  cx.imageSmoothingQuality = 'high'; cx.drawImage(img, 0, 0, w, h);
  var out = cv.toDataURL('image/jpeg', q);
  cv.width = cv.height = 0;
  return out;
}
function thumbJpeg(img){
  var w = img.naturalWidth, h = img.naturalHeight;
  var cv = document.createElement('canvas'); cv.width = THUMB_W; cv.height = THUMB_H;
  var cx = cv.getContext('2d');
  var s = Math.max(THUMB_W / w, THUMB_H / h), dw = w * s, dh = h * s;
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(img, (THUMB_W - dw) / 2, (THUMB_H - dh) / 2, dw, dh);
  var out = cv.toDataURL('image/jpeg', 0.72);
  cv.width = cv.height = 0;
  return out;
}
// Prepara l'immagine da incorporare: originale oppure ridotta (lato lungo max 4096 px) + miniatura leggera
function prepareExportImage(p, mode){
  return loadImageFile(p.file).then(function(L){
    var img = L.img, w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h){ URL.revokeObjectURL(L.url); throw new Error('Immagine non valida: "' + p.name + '".'); }
    var thumb = thumbJpeg(img), dataURL = null;
    if (mode === 'reduced'){
      var s = Math.min(1, EXPORT_MAX_DIM / Math.max(w, h));
      var heavyNonJpeg = (p.file.type !== 'image/jpeg' && p.file.size > 3 * 1024 * 1024);
      if (s < 1 || heavyNonJpeg){
        dataURL = canvasJpeg(img, Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)), EXPORT_JPEG_Q);
      }
    }
    URL.revokeObjectURL(L.url);
    // resized = null: va usato il file originale
    return { resized: dataURL, thumb: thumb };
  });
}

// Prepara tutte le immagini una alla volta (per non esaurire la memoria)
function prepareAllImages(mode){
  var prepared = [], chain = Promise.resolve();
  panos.forEach(function(p, i){
    chain = chain.then(function(){
      setLoadingText('Preparo le immagini… ' + (i + 1) + ' / ' + panos.length);
      return prepareExportImage(p, mode).then(function(r){ prepared[i] = r; });
    });
  });
  return chain.then(function(){ return prepared; });
}

// Configurazione del tour; "images(p, i)" restituisce i campi immagine di ogni foto
function collectTourData(images, allowDl){
  var startId = (tourStartId && panoById(tourStartId)) ? tourStartId : (panos[currentIndex] ? panos[currentIndex].id : panos[0].id);
  vidSync();
  return {
    panos: panos.map(function(p, i){
      return Object.assign({ id: p.id, name: p.name }, images(p, i), {
        startLon: (typeof p.startLon === 'number') ? p.startLon : null,
        startLat: (typeof p.startLat === 'number') ? p.startLat : null,
        hotspots: p.hotspots.map(function(h){
          return { lon: h.lon, lat: h.lat, targetId: h.targetId, label: h.label || '' };
        })
      });
    }),
    startId: startId, autoRotateSpeed: autoRotateSpeed, autoRotateDir: autoRotateDir,
    autopilot: apCfg.steps.length ? { steps: apCfg.steps, end: apCfg.end } : null,
    video: vidCfg, allowDownload: !!allowDl
  };
}

function downloadBlob(blob, filename){
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
}
