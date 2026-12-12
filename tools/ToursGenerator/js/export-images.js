"use strict";

function sanitizeFileName(name){
  var s = String(name || '').replace(/[\\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\s+|[\s.]+$/g, '');
  return s || 'immagine';
}
function extOfPano(p){
  var m = /\.[A-Za-z0-9]{1,5}$/.exec(p.file && p.file.name ? p.file.name : '');
  if (m) return m[0].toLowerCase();
  var t = (p.file && p.file.type) || '';
  if (t.indexOf('png') >= 0) return '.png';
  if (t.indexOf('webp') >= 0) return '.webp';
  return '.jpg';
}
function getImageExportEntries(prefixNum){
  var used = {};
  var pad = Math.max(2, String(panos.length).length);
  return panos.map(function(p, i){
    var base = sanitizeFileName(p.name);
    if (prefixNum){
      var num = String(i + 1);
      while (num.length < pad) num = '0' + num;
      base = num + '_' + base;
    }
    var ext = extOfPano(p);
    var candidate = base + ext, n = 2;
    while (used[candidate.toLowerCase()]){ candidate = base + '_' + n + ext; n++; }
    used[candidate.toLowerCase()] = true;
    return { name: candidate, file: p.file };
  });
}

function openExportImagesModal(){
  if (!panos.length){ alert('Carica almeno un\'immagine prima di esportare.'); return; }
  var html = ''
    + '<h3>Esporta immagini</h3>'
    + '<label class="modal-field"><span>Nome del file ZIP</span><input type="text" id="imgZipName" value="' + escapeHtml(lastImagesZipName) + '"></label>'
    + '<label class="img-export-check"><input type="checkbox" id="imgPrefix"> Aggiungi numero d\'ordine davanti (01_, 02_…)</label>'
    + '<div class="reorder-hint">Anteprima dei file (' + panos.length + '):</div>'
    + '<div class="img-export-list" id="imgPreview"></div>'
    + '<div class="modal-actions">'
    + '<button class="modal-btn ghost" id="imgCancel">Annulla</button>'
    + '<button class="modal-btn primary" id="imgConfirm">Esporta</button>'
    + '</div>';
  showModal(html, function(panel){
    var prefixEl = panel.querySelector('#imgPrefix');
    var previewEl = panel.querySelector('#imgPreview');
    function renderPreview(){
      previewEl.innerHTML = '';
      getImageExportEntries(prefixEl.checked).forEach(function(e){
        var row = document.createElement('div');
        row.textContent = e.name;
        previewEl.appendChild(row);
      });
    }
    renderPreview();
    prefixEl.addEventListener('change', renderPreview);
    panel.querySelector('#imgCancel').addEventListener('click', closeModal);
    panel.querySelector('#imgConfirm').addEventListener('click', function(){
      var zname = sanitizeFileName(panel.querySelector('#imgZipName').value.replace(/\.zip$/i, '')) + '.zip';
      var entries = getImageExportEntries(prefixEl.checked);
      lastImagesZipName = zname;
      closeModal();
      loadingEl.classList.add('show');
      buildZip(entries).then(function(blob){
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = zname;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
        loadingEl.classList.remove('show');
      }).catch(function(err){
        loadingEl.classList.remove('show');
        alert('Errore durante l\'esportazione delle immagini: ' + (err && err.message ? err.message : err));
      });
    });
  });
}
var lastImagesZipName = 'immagini-tour360.zip';

document.getElementById('exportImgBtn').addEventListener('click', openExportImagesModal);
