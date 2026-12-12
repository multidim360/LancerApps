"use strict";

// ---------- Esporta per il web: ZIP con index.html + map.json + img/ ----------
var lastWebZipName = 'tour360-web.zip';
var lastWebTitle = 'Tour Virtuale 360°';
var lastWebMode = 'all';          // 'all' = ZIP completo, 'map' = solo map.json
var webSiteHasDownload = false;   // l'index.html pubblicato contiene il download delle immagini

// Nome file sicuro per server web e repository: senza spazi, accenti o caratteri speciali
function webSlug(name){
  return String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'immagine';
}

// Avvio della pagina web: legge map.json e passa la configurazione al visualizzatore
function bootFromMap(){
  fetch('map.json', { cache: 'no-cache' })
    .then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function(map){
      if (!map || !map.panos || !map.panos.length) throw new Error('nessuna immagine nel file');
      if (map.title) document.title = map.title;
      tourViewer(map);
    })
    .catch(function(err){
      var local = location.protocol === 'file:';
      document.getElementById('fatalT').textContent = local ? 'Serve un server web' : 'Impossibile caricare map.json';
      document.getElementById('fatalM').textContent = local
        ? 'Aprendo index.html con un doppio clic il browser blocca la lettura di map.json e delle immagini.'
        : String(err && err.message ? err.message : err);
      document.getElementById('fatalH').textContent = local
        ? 'Carica la cartella su un sito (es. GitHub Pages) oppure, per provarla sul PC, usa l\'estensione "Live Server" di VS Code o il comando: python -m http.server'
        : 'Controlla che map.json sia nella stessa cartella di index.html.';
      document.getElementById('fatal').classList.add('show');
    });
}

function webPathFor(p, i, ext){
  var num = String(i + 1), pad = Math.max(2, String(panos.length).length);
  while (num.length < pad) num = '0' + num;
  var base = num + '_' + webSlug(p.name);
  return { image: 'img/' + base + ext, thumb: 'img/thumbs/' + base + '.jpg' };
}

// Percorsi per il solo map.json: quelli già presenti sul sito; le foto nuove ne ricevono uno non ancora usato
function webMapPaths(){
  var used = {};
  panos.forEach(function(p){ if (p.webPath) used[p.webPath.image] = used[p.webPath.thumb] = true; });
  return panos.map(function(p, i){
    if (p.webPath) return p.webPath;
    var path = webPathFor(p, i, extOfPano(p)), n = 2;
    while (used[path.image] || used[path.thumb]){
      path = webPathFor({ name: p.name + ' ' + (n++) }, i, extOfPano(p));
    }
    used[path.image] = used[path.thumb] = true;
    return path;
  });
}

function buildWebMap(title, paths, allowDl){
  return Object.assign({ version: 1, title: title }, collectTourData(function(p, i){ return paths[i]; }, allowDl));
}

function webMapBlob(map){ return new Blob([JSON.stringify(map, null, 2)], { type: 'application/json' }); }

function exportMapOnly(title, allowDl){
  downloadBlob(webMapBlob(buildWebMap(title, webMapPaths(), allowDl)), 'map.json');
  flashHint('🌐 map.json pronto: sostituiscilo sul tuo sito', 5000);
}

function exportForWeb(zipName, title, mode, allowDl){
  loadingEl.classList.add('show');
  var files = [], paths = [];
  function toBlob(url){ return fetch(url).then(function(r){ return r.blob(); }); }

  prepareAllImages(mode).then(function(prepared){
    var chain = Promise.resolve();
    panos.forEach(function(p, i){
      chain = chain.then(function(){
        var r = prepared[i];
        return Promise.all([r.resized ? toBlob(r.resized) : p.file, toBlob(r.thumb)]).then(function(blobs){
          paths[i] = webPathFor(p, i, r.resized ? '.jpg' : extOfPano(p));
          files.push({ name: paths[i].image, file: blobs[0] }, { name: paths[i].thumb, file: blobs[1] });
        });
      });
    });
    return chain;
  }).then(getThreeSource).then(function(threeSrc){
    var map = buildWebMap(title, paths, allowDl);
    var html = buildViewerPage(title, threeSrc, allowDl, '(' + bootFromMap.toString() + ')();');
    var entries = [
      { name: 'index.html', file: new Blob([html], { type: 'text/html' }) },
      { name: 'map.json', file: webMapBlob(map) }
    ].concat(files);
    return buildZip(entries).then(function(blob){
      downloadBlob(blob, zipName);
      panos.forEach(function(p, i){ p.webPath = paths[i]; p.webStale = false; });
      webSiteHasDownload = !!allowDl;
      loadingEl.classList.remove('show'); setLoadingText('');
      if (!threeSrc){
        alert('Sito esportato. Nota: non è stato possibile includere la libreria 3D in index.html, che la caricherà da internet.');
      } else {
        flashHint('🌐 ZIP pronto: estrailo e carica il contenuto sul tuo sito', 5000);
      }
    });
  }).catch(function(err){
    loadingEl.classList.remove('show'); setLoadingText('');
    alert('Errore durante l\'esportazione: ' + (err && err.message ? err.message : err));
  });
}

function openWebExportModal(){
  if (!panos.length){ alert('Carica almeno un\'immagine prima di esportare.'); return; }
  apStop();
  var startSel = (tourStartId && panoById(tourStartId)) ? tourStartId : (panos[currentIndex] ? panos[currentIndex].id : panos[0].id);
  var startOptions = panos.map(function(p, i){
    return '<option value="' + p.id + '"' + (p.id === startSel ? ' selected' : '') + '>' + (i + 1) + ' · ' + escapeHtml(p.name) + '</option>';
  }).join('');
  var canMapOnly = panos.some(function(p){ return p.webPath; });
  var startMode = canMapOnly ? lastWebMode : 'all';
  function radio(value, text, disabled){
    return '<label class="img-export-check' + (disabled ? ' disabled' : '') + '"><input type="radio" name="webMode" value="' + value + '"'
      + (startMode === value ? ' checked' : '') + (disabled ? ' disabled' : '') + '> <span>' + text + '</span></label>';
  }
  var html = ''
    + '<h3>🌐 Esporta per il web</h3>'
    + radio('all', '<b>Tutto (ZIP)</b>: index.html, map.json e cartella img')
    + radio('map', '<b>Solo map.json</b>: da sostituire sul sito già pubblicato', !canMapOnly)
    + '<p class="reorder-hint">' + (canMapOnly
        ? 'Il solo map.json riusa i nomi delle immagini dell\'ultimo ZIP esportato o importato.'
        : 'Per usare il solo map.json serve prima esportare tutto, oppure importare lo ZIP del tour.') + '</p>'
    + '<div class="web-warn" id="webWarn"></div>'
    + '<label class="modal-field"><span>Titolo della pagina</span><input type="text" id="webTitle" value="' + escapeHtml(lastWebTitle) + '"></label>'
    + '<label class="modal-field web-zip-only"><span>Nome del file ZIP</span><input type="text" id="webZipName" value="' + escapeHtml(lastWebZipName) + '"></label>'
    + '<label class="modal-field"><span>Immagine con cui inizia il tour</span><select id="webStartId">' + startOptions + '</select></label>'
    + '<label class="modal-field web-zip-only"><span>Risoluzione delle immagini</span><select id="webRes">'
      + '<option value="reduced"' + (lastExportRes === 'reduced' ? ' selected' : '') + '>Ridotta, max 4096 px (consigliata per i telefoni)</option>'
      + '<option value="max"' + (lastExportRes === 'max' ? ' selected' : '') + '>Massima risoluzione (file originali)</option>'
      + '</select></label>'
    + '<label class="img-export-check"><input type="checkbox" id="webAllowDl"' + (lastExportAllowDl ? ' checked' : '') + '> Permetti ai visitatori di scaricare tutte le immagini (ZIP)</label>'
    + '<div class="modal-actions">'
    + '<button class="modal-btn ghost" id="webCancel">Annulla</button>'
    + '<button class="modal-btn primary" id="webConfirm">Scarica ZIP</button>'
    + '</div>';
  showModal(html, function(panel){
    function g(q){ return panel.querySelector(q); }
    function selectedMode(){ return g('input[name="webMode"]:checked').value; }
    function update(){
      var mapOnly = selectedMode() === 'map', warn = [];
      Array.prototype.forEach.call(panel.querySelectorAll('.web-zip-only'), function(el){ el.style.display = mapOnly ? 'none' : ''; });
      g('#webConfirm').textContent = mapOnly ? 'Scarica map.json' : 'Scarica ZIP';
      if (mapOnly){
        var names = function(list){ return list.map(function(p){ return '«' + escapeHtml(p.name) + '»'; }).join(', '); };
        var added = panos.filter(function(p){ return !p.webPath; });
        var replaced = panos.filter(function(p){ return p.webPath && p.webStale; });
        if (added.length) warn.push('<b>Foto nuove</b>, non presenti sul sito: ' + names(added) + '. Senza le immagini non si vedranno.');
        if (replaced.length) warn.push('<b>Foto sostituite</b>: ' + names(replaced) + '. Il sito mostrerà ancora l\'immagine precedente.');
        if (added.length || replaced.length) warn.push('Per caricare le immagini usa «Tutto (ZIP)».');
        if (g('#webAllowDl').checked && !webSiteHasDownload) warn.push('Il download delle immagini si attiva solo con «Tutto (ZIP)».');
      }
      g('#webWarn').innerHTML = warn.join('<br>');
    }
    Array.prototype.forEach.call(panel.querySelectorAll('input[name="webMode"]'), function(el){ el.addEventListener('change', update); });
    g('#webAllowDl').addEventListener('change', update);
    update();
    g('#webCancel').addEventListener('click', closeModal);
    g('#webConfirm').addEventListener('click', function(){
      lastWebMode = selectedMode();
      lastWebTitle = g('#webTitle').value.trim() || 'Tour Virtuale 360°';
      lastWebZipName = sanitizeFileName(g('#webZipName').value.trim().replace(/\.zip$/i, '') || 'tour360-web') + '.zip';
      tourStartId = g('#webStartId').value;
      lastExportRes = g('#webRes').value;
      lastExportAllowDl = g('#webAllowDl').checked;
      rebuildThumbbar();
      closeModal();
      if (lastWebMode === 'map') exportMapOnly(lastWebTitle, lastExportAllowDl);
      else exportForWeb(lastWebZipName, lastWebTitle, lastExportRes, lastExportAllowDl);
    });
  });
}

document.getElementById('webExportBtn').addEventListener('click', openWebExportModal);
