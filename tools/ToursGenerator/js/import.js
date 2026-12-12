"use strict";

// ---------- Importazione tour esistente (Modifica Tour360) ----------
function dataURLtoFile(dataURL, name){
  return fetch(dataURL).then(function(r){ return r.blob(); }).then(function(blob){
    var ext = (blob.type && blob.type.split('/')[1]) ? blob.type.split('/')[1].replace('jpeg', 'jpg') : 'jpg';
    var safeName = (name || 'immagine').replace(/\.[^/.]+$/, '');
    return new File([blob], safeName + '.' + ext, { type: blob.type || 'image/jpeg' });
  });
}

// ZIP creato con "Esporta per il web": map.json + img/
function importTourFromZip(file){
  readZip(file).then(function(entries){
    var mapName = Object.keys(entries).filter(function(n){ return /(^|\/)map\.json$/.test(n); })
      .sort(function(a, b){ return a.length - b.length; })[0];
    if (!mapName) throw new Error('map.json non trovato');
    var root = mapName.slice(0, -'map.json'.length);   // lo ZIP può contenere una cartella
    return entries[mapName].text().then(function(txt){
      var data = JSON.parse(txt.replace(/^﻿/, ''));
      (data.panos || []).forEach(function(p){
        var blob = entries[root + p.image];
        if (!blob) throw new Error('immagine mancante: ' + p.image);
        var ext = (/\.[A-Za-z0-9]+$/.exec(p.image) || ['.jpg'])[0].toLowerCase();
        var type = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        p.file = new File([blob], String(p.name || 'immagine') + ext, { type: type });
      });
      if (typeof data.title === 'string') lastWebTitle = data.title;
      loadImportedData(data);
    });
  }).catch(function(err){
    alert('Impossibile importare lo ZIP: ' + (err && err.message ? err.message : err));
  });
}

function importTourFromFile(file){
  if (/\.zip$/i.test(file.name)){ importTourFromZip(file); return; }
  var reader = new FileReader();
  reader.onload = function(){
    var text = String(reader.result || '');
    var match = text.match(/var DATA\s*=\s*(\{[\s\S]*?\});\s*\n\s*var panos/);
    if (!match){
      alert('Il file selezionato non sembra un tour esportato valido.');
      return;
    }
    var data;
    try { data = JSON.parse(match[1]); }
    catch (err){ alert('Impossibile leggere i dati del tour: ' + (err && err.message ? err.message : err)); return; }
    loadImportedData(data);
  };
  reader.onerror = function(){ alert('Errore durante la lettura del file.'); };
  reader.readAsText(file);
}

function loadImportedData(data){
  if (!data || !data.panos || !data.panos.length){
    alert('Il tour selezionato non contiene immagini.');
    return;
  }
  loadingEl.classList.add('show');
  Promise.all(data.panos.map(function(raw){
    return (raw.file ? Promise.resolve(raw.file) : dataURLtoFile(raw.dataURL, raw.name)).then(function(file){ return { raw: raw, file: file }; });
  })).then(function(items){
    apStop();
    // libera la memoria del tour che viene sostituito
    panos.forEach(function(p){ URL.revokeObjectURL(p.url); if (p.texture) p.texture.dispose(); });
    currentIndex = -1;
    panos = [];
    thumbbarEl.innerHTML = '';
    var maxPanoNum = 0;
    items.forEach(function(item){
      var raw = item.raw;
      var url = URL.createObjectURL(item.file);
      var num = parseInt(String(raw.id || '').replace(/[^0-9]/g, ''), 10);
      if (!isNaN(num) && num > maxPanoNum) maxPanoNum = num;
      panos.push({
        id: raw.id || ('p' + (panoIdSeq++)),
        name: raw.name || 'Immagine',
        url: url,
        file: item.file,
        texture: null,
        startLon: (typeof raw.startLon === 'number') ? raw.startLon : null,
        startLat: (typeof raw.startLat === 'number') ? raw.startLat : null,
        // percorsi sul sito pubblicato (solo da ZIP web): servono per esportare il solo map.json
        webPath: (typeof raw.image === 'string') ? { image: raw.image, thumb: raw.thumb } : null,
        ap: (raw.ap && typeof raw.ap === 'object') ? raw.ap : null,
        hotspots: (raw.hotspots || []).map(function(h){
          return { id: 'h' + (hotspotIdSeq++), lon: h.lon, lat: h.lat, targetId: h.targetId, label: h.label || '' };
        })
      });
    });
    panoIdSeq = Math.max(panoIdSeq, maxPanoNum + 1);
    lastExportAllowDl = !!data.allowDownload;
    webSiteHasDownload = !!data.allowDownload;
    if (typeof data.autoRotateSpeed === 'number') autoRotateSpeed = data.autoRotateSpeed;
    if (data.autoRotateDir === 1 || data.autoRotateDir === -1) autoRotateDir = data.autoRotateDir;
    apCfg = { steps: [], end: 'loop' };
    vidLoad(data.video);
    if (data.autopilot){
      apCfg.end = data.autopilot.end === 'stop' ? 'stop' : 'loop';
      if (Array.isArray(data.autopilot.steps)){
        apCfg.steps = data.autopilot.steps.filter(function(s){ return s && indexById(s.pano) >= 0; });
      } else {
        var lid = data.autopilot.startId, seenIds = {};
        while (lid && !seenIds[lid] && panoById(lid)){
          seenIds[lid] = 1;
          var lp = panoById(lid), la = lp.ap || {};
          apCfg.steps.push({ pano: lid, lon: (typeof la.lon === 'number') ? la.lon : null, lat: (typeof la.lat === 'number') ? la.lat : null,
            dir: (la.dir === 0 || la.dir === -1) ? la.dir : 1, speed: la.speed || 0.04, dwell: la.dwell || 8, fade: la.fade || 'crossfade', fadeDur: la.fadeDur || 1.2 });
          lid = la.next || null;
        }
      }
    }
    var importStartId = data.startId;
    var toLoad = panos.length;
    panos.forEach(function(p){
      var loader = new THREE.TextureLoader();
      loader.load(p.url, function(tex){
        p.texture = tex;
        toLoad--;
        if (toLoad <= 0) finishImport(importStartId);
      }, undefined, function(){
        toLoad--;
        if (toLoad <= 0) finishImport(importStartId);
      });
    });
  }).catch(function(err){
    loadingEl.classList.remove('show');
    alert('Errore durante l\'importazione: ' + (err && err.message ? err.message : err));
  });
}

function finishImport(importStartId){
  loadingEl.classList.remove('show');
  emptyStateEl.style.display = 'none';
  topbarEl.style.display = 'flex';
  thumbbarWrapEl.style.display = 'block';
  tourStartId = (indexById(importStartId) >= 0) ? importStartId : null;
  rebuildThumbbar();
  if (typeof updateAutoBtnIcon === 'function') updateAutoBtnIcon();
  var startIdx = indexById(importStartId);
  selectPano(startIdx >= 0 ? startIdx : 0);
}
