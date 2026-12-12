"use strict";

// ---------- Esportazione tour in un unico file HTML ----------
// Sorgente di three.js da incorporare: prima la copia locale, poi il CDN (utile se l'editor è aperto da file://)
function getThreeSource(){
  if (threeSrcCache) return Promise.resolve(threeSrcCache);
  function get(url){
    return fetch(url).then(function(r){ if (!r.ok) throw new Error('network'); return r.text(); });
  }
  return get('js/vendor/three.min.js')
    .catch(function(){ return get(THREE_CDN); })
    .then(function(txt){ threeSrcCache = txt; return txt; })
    .catch(function(){ return null; });
}
var THREE_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';

function fileToDataURL(file){
  return new Promise(function(resolve, reject){
    var reader = new FileReader();
    reader.onload = function(){ resolve(reader.result); };
    reader.onerror = function(){ reject(new Error('read error')); };
    reader.readAsDataURL(file);
  });
}

// Compone la pagina del tour; "boot" è il codice che avvia il visualizzatore
function buildViewerPage(title, threeSrc, allowDl, boot){
  var close = '<' + '/script>';
  function inline(code){ return '<script>\n' + code.split('</script').join('<\\/script') + '\n' + close; }
  var scripts = [
    threeSrc ? inline(threeSrc) : '<script src="' + THREE_CDN + '">' + close,
    inline([
      createAutopilot.toString(),
      allowDl ? viewerDownloadSource() : '',
      tourViewer.toString(),
      boot
    ].join('\n'))
  ];
  return '<!DOCTYPE html>\n<html lang="it">\n<head>\n<meta charset="UTF-8">\n'
    + '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">\n'
    + '<title>' + escapeHtml(title) + '</title>\n<style>' + VIEWER_CSS + '</style>\n</head>\n<body>'
    + VIEWER_BODY + scripts.join('\n') + '\n</body>\n</html>\n';
}

function buildExportHtml(data, threeSrc){
  var json = JSON.stringify(data).split('</script').join('<\\/script');
  // il formato "var DATA = …; var panos" serve a "Modifica Tour360" per rileggere il file
  var boot = 'var DATA = ' + json + ';\nvar panos = DATA.panos;\ntourViewer(DATA);';
  return buildViewerPage('Tour Virtuale 360°', threeSrc, data.allowDownload, boot);
}

function exportProject(filename, mode, allowDl){
  if (!panos.length){ alert('Carica almeno un\'immagine prima di esportare.'); return; }
  mode = (mode === 'max') ? 'max' : 'reduced';
  loadingEl.classList.add('show');
  var imgPromise = prepareAllImages(mode).then(function(prepared){
    return Promise.all(panos.map(function(p, i){
      return prepared[i].resized || fileToDataURL(p.file);
    })).then(function(urls){
      return collectTourData(function(p, i){ return { dataURL: urls[i], thumb: prepared[i].thumb }; }, allowDl);
    });
  });
  Promise.all([imgPromise, getThreeSource()]).then(function(res){
    var data = res[0], threeSrc = res[1];
    downloadBlob(new Blob([buildExportHtml(data, threeSrc)], { type: 'text/html' }), filename || 'tour360-export.html');
    loadingEl.classList.remove('show'); setLoadingText('');
    if (!threeSrc){
      alert('Tour esportato. Nota: non è stato possibile includere la libreria 3D nel file, quindi per aprirlo servirà una connessione a internet.');
    }
  }).catch(function(err){
    loadingEl.classList.remove('show'); setLoadingText('');
    alert('Errore durante l\'esportazione: ' + (err && err.message ? err.message : err));
  });
}

function openExportModal(){
  if (!panos.length){ alert('Carica almeno un\'immagine prima di esportare.'); return; }
  var defaultName = (lastExportFileName || 'tour360-export.html');
  var startSel = (tourStartId && panoById(tourStartId)) ? tourStartId : (panos[currentIndex] ? panos[currentIndex].id : panos[0].id);
  var startOptions = panos.map(function(p, i){
    return '<option value="' + p.id + '"' + (p.id === startSel ? ' selected' : '') + '>' + (i + 1) + ' · ' + escapeHtml(p.name) + '</option>';
  }).join('');
  var rows = panos.map(function(p, i){
    return '<label class="modal-field"><span>Immagine ' + (i + 1) + '</span><input type="text" class="export-name-input" data-index="' + i + '" value="' + escapeHtml(p.name) + '"></label>';
  }).join('');
  var html = ''
    + '<h3>Esporta tour HTML</h3>'
    + '<label class="modal-field"><span>Nome del file</span><input type="text" id="exportFileName" value="' + escapeHtml(defaultName) + '"></label>'
    + '<label class="modal-field"><span>Immagine con cui inizia il tour</span><select id="exportStartId">' + startOptions + '</select></label>'
    + '<label class="modal-field"><span>Risoluzione delle immagini</span><select id="exportRes">'
      + '<option value="reduced"' + (lastExportRes === 'reduced' ? ' selected' : '') + '>Ridotta (consigliata per telefoni e WhatsApp)</option>'
      + '<option value="max"' + (lastExportRes === 'max' ? ' selected' : '') + '>Massima risoluzione (file originali)</option>'
      + '</select><small id="exportResInfo"></small></label>'
    + '<label class="img-export-check"><input type="checkbox" id="exportAllowDl"' + (lastExportAllowDl ? ' checked' : '') + '> Permetti a chi riceve il tour di scaricare tutte le immagini (ZIP)</label>'
    + rows
    + '<div class="modal-actions">'
    + '<button class="modal-btn ghost" id="exportCancel">Annulla</button>'
    + '<button class="modal-btn primary" id="exportConfirm">Esporta</button>'
    + '</div>';
  showModal(html, function(panel){
    var fnInput = panel.querySelector('#exportFileName');
    fnInput.focus(); fnInput.select();
    var totalMB = panos.reduce(function(a, p){ return a + (p.file ? p.file.size : 0); }, 0) / (1024 * 1024);
    function updRes(){
      var v = panel.querySelector('#exportRes').value;
      panel.querySelector('#exportResInfo').textContent = (v === 'reduced')
        ? 'Lato lungo massimo 4096 px, JPEG di alta qualità: file molto più leggero e adatto a iPhone e Android. Foto originali: ' + totalMB.toFixed(0) + ' MB.'
        : 'Foto originali senza modifiche (' + totalMB.toFixed(0) + ' MB in totale). File pesante: sui telefoni il visualizzatore le riduce da solo a 4096 px e, se sono molto grandi, l’iPhone potrebbe non riuscire a caricarle.';
    }
    panel.querySelector('#exportRes').addEventListener('change', updRes); updRes();
    panel.querySelector('#exportCancel').addEventListener('click', closeModal);
    panel.querySelector('#exportConfirm').addEventListener('click', function(){
      var inputs = panel.querySelectorAll('.export-name-input');
      Array.prototype.forEach.call(inputs, function(inp){
        var idx = parseInt(inp.getAttribute('data-index'), 10);
        var v = inp.value.trim();
        if (v && panos[idx]) panos[idx].name = v;
      });
      var chosenStart = panel.querySelector('#exportStartId').value;
      if (panoById(chosenStart)) tourStartId = chosenStart;
      rebuildThumbbar();
      if (currentIndex >= 0 && panos[currentIndex]) titleBadgeEl.textContent = panos[currentIndex].name;
      lastExportRes = panel.querySelector('#exportRes').value;
      lastExportAllowDl = panel.querySelector('#exportAllowDl').checked;
      var fname = (fnInput.value || '').trim();
      if (!fname) fname = 'tour360-export.html';
      if (!/\.html?$/i.test(fname)) fname += '.html';
      lastExportFileName = fname;
      closeModal();
      exportProject(fname, lastExportRes, lastExportAllowDl);
    });
  });
}

document.getElementById('exportBtn').addEventListener('click', openExportModal);
