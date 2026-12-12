"use strict";

// ---------- Gestione panorami ----------
function naturalCompare(a, b){
  return String(a).localeCompare(String(b), 'it', { numeric: true, sensitivity: 'base' });
}

function loadFiles(files){
  var list = Array.prototype.slice.call(files);
  if (!list.length) return;
  // ordine deterministico: nome file con ordinamento naturale (IMG_2 prima di IMG_10)
  list.sort(function(a, b){ return naturalCompare(a.name, b.name); });
  loadingEl.classList.add('show');
  var toLoad = list.length;
  var results = new Array(list.length);

  function oneDone(){
    toLoad--;
    if (toLoad > 0) return;
    var firstNewIndex = panos.length;
    results.forEach(function(r){
      if (!r) return;
      panos.push({ id: 'p' + (panoIdSeq++), name: r.name, url: r.url, file: r.file, texture: r.texture, hotspots: [], startLon: null, startLat: null });
    });
    rebuildThumbbar();
    loadingEl.classList.remove('show');
    if (currentIndex === -1 && panos.length > firstNewIndex) selectPano(firstNewIndex);
  }

  list.forEach(function(file, i){
    var url = URL.createObjectURL(file);
    var name = file.name.replace(/\.[^/.]+$/, '');
    var loader = new THREE.TextureLoader();
    loader.load(url, function(texture){
      results[i] = { name: name, url: url, file: file, texture: texture };
      oneDone();
    }, undefined, function(){
      oneDone();
    });
  });

  emptyStateEl.style.display = 'none';
  topbarEl.style.display = 'flex';
  thumbbarWrapEl.style.display = 'block';
}

function selectPano(index){
  if (index < 0 || index >= panos.length) return;
  currentIndex = index;
  maybeShowDragHint();
  var p = panos[index];
  if (typeof p.startLon === 'number' && typeof p.startLat === 'number'){
    lon = p.startLon;
    lat = p.startLat;
  }
  mesh.material.map = p.texture;
  mesh.material.color.set(0xffffff);
  mesh.material.needsUpdate = true;
  titleBadgeEl.textContent = p.name;
  Array.prototype.forEach.call(document.querySelectorAll('.thumb'), function(t, i){
    t.classList.toggle('active', i === index);
  });
  centerActiveThumb(thumbbarEl, index);
  rebuildHotspotMarkers();
}

function addThumbnail(index){
  var p = panos[index];
  var thumb = document.createElement('div');
  thumb.className = 'thumb';
  thumb.innerHTML = '<img src="' + p.url + '" alt=""><div class="thumb-label"></div>'
    + '<div class="thumb-rename" title="Rinomina">' + lucide('pencil') + '</div>'
    + '<div class="thumb-replace" title="Sostituisci immagine">' + lucide('refresh-cw') + '</div>'
    + (p.id === tourStartId ? '<div class="thumb-start" title="Immagine di partenza del tour">' + lucide('star') + '</div>' : '')
    + '<div class="thumb-remove" title="Elimina">' + lucide('x') + '</div>';
  thumb.querySelector('.thumb-label').textContent = (index + 1) + ' · ' + p.name;
  thumb.addEventListener('click', function(e){
    if (e.target.classList.contains('thumb-remove') || e.target.classList.contains('thumb-rename') || e.target.classList.contains('thumb-replace')) return;
    apStop();
    selectPano(index);
  });
  thumb.querySelector('.thumb-remove').addEventListener('click', function(e){
    e.stopPropagation();
    removePano(index);
  });
  thumb.querySelector('.thumb-rename').addEventListener('click', function(e){
    e.stopPropagation();
    openRenameModal(index);
  });
  thumb.querySelector('.thumb-replace').addEventListener('click', function(e){
    e.stopPropagation();
    startReplace(p.id);
  });
  thumbbarEl.appendChild(thumb);
}

function removePano(index){
  var removedId = panos[index].id;
  var wasCurrent = index === currentIndex;
  if (removedId === tourStartId) tourStartId = null;
  apStop();
  apCfg.steps = apCfg.steps.filter(function(s){ return s.pano !== removedId; });
  URL.revokeObjectURL(panos[index].url);
  panos[index].texture.dispose();
  panos.splice(index, 1);
  // rimuove gli hotspot che puntavano all'immagine eliminata
  panos.forEach(function(p){
    p.hotspots = p.hotspots.filter(function(h){ return h.targetId !== removedId; });
  });
  rebuildThumbbar();
  if (!panos.length){
    currentIndex = -1;
    mesh.material.map = null;
    mesh.material.needsUpdate = true;
    emptyStateEl.style.display = 'flex';
    topbarEl.style.display = 'none';
    thumbbarWrapEl.style.display = 'none';
    rebuildHotspotMarkers();
  } else if (wasCurrent) {
    selectPano(Math.max(0, index - 1));
  } else if (index < currentIndex) {
    currentIndex--;
    selectPano(currentIndex);
  } else {
    rebuildHotspotMarkers();
  }
}

function rebuildThumbbar(){
  var keepScroll = thumbbarEl.scrollTop;
  thumbbarEl.innerHTML = '';
  panos.forEach(function(p, i){ addThumbnail(i); });
  if (currentIndex >= 0 && currentIndex < panos.length){
    var thumbs = document.querySelectorAll('.thumb');
    if (thumbs[currentIndex]) thumbs[currentIndex].classList.add('active');
  }
  thumbbarEl.scrollTop = keepScroll;
}

function openRenameModal(index){
  var p = panos[index];
  var html = ''
    + '<h3>Rinomina immagine</h3>'
    + '<label class="modal-field"><span>Nome</span><input type="text" id="renameInput" value="' + escapeHtml(p.name) + '"></label>'
    + '<div class="modal-actions">'
    + '<button class="modal-btn ghost" id="renameCancel">Annulla</button>'
    + '<button class="modal-btn primary" id="renameSave">Salva</button>'
    + '</div>';
  showModal(html, function(panel){
    var input = panel.querySelector('#renameInput');
    input.focus(); input.select();
    panel.querySelector('#renameCancel').addEventListener('click', closeModal);
    var save = panel.querySelector('#renameSave');
    save.addEventListener('click', function(){
      var v = input.value.trim();
      if (v){
        p.name = v;
        if (index === currentIndex) titleBadgeEl.textContent = p.name;
        rebuildThumbbar();
        rebuildHotspotMarkers();
      }
      closeModal();
    });
    input.addEventListener('keydown', function(e){ if (e.key === 'Enter') save.click(); });
  });
}

// ---------- Sostituzione immagine ----------
// Cambia solo il file dell'immagine: id, nome, hotspot (in uscita e in arrivo)
// e inquadratura di partenza restano esattamente come nel progetto.
function startReplace(id){
  if (!panoById(id)) return;
  replaceTargetId = id;
  replaceInput.click();
}

function replacePanoImage(id, file){
  if (!panoById(id) || !file) return;
  loadingEl.classList.add('show');
  var url = URL.createObjectURL(file);
  new THREE.TextureLoader().load(url, function(tex){
    var p = panoById(id); // potrebbe essere stata eliminata nel frattempo
    if (!p){
      URL.revokeObjectURL(url);
      tex.dispose();
      loadingEl.classList.remove('show');
      return;
    }
    var oldUrl = p.url, oldTex = p.texture;
    p.url = url;
    p.file = file;
    p.texture = tex;
    p.webStale = true;   // sul sito pubblicato c'è ancora l'immagine precedente
    if (oldTex) oldTex.dispose();
    if (oldUrl) URL.revokeObjectURL(oldUrl);
    rebuildThumbbar();
    if (currentIndex >= 0 && panos[currentIndex] && panos[currentIndex].id === id){
      mesh.material.map = tex;
      mesh.material.needsUpdate = true;
    }
    loadingEl.classList.remove('show');
    flashHint('🔄 Immagine sostituita: «' + p.name + '» (nome e hotspot invariati)', 3500);
  }, undefined, function(){
    URL.revokeObjectURL(url);
    loadingEl.classList.remove('show');
    alert('Impossibile leggere il file selezionato come immagine.');
  });
}

// ---------- Riordina immagini ----------
function openReorderModal(){
  if (panos.length < 2){ alert('Servono almeno due immagini per poterle riordinare.'); return; }
  var byId = {};
  panos.forEach(function(p){ byId[p.id] = p; });
  var order = panos.map(function(p){ return p.id; }); // copia di lavoro

  var html = ''
    + '<h3>Riordina immagini</h3>'
    + '<p class="reorder-hint">Trascina ⠿ oppure usa le frecce ▲ ▼. L\'ordine vale anche per il tour esportato.</p>'
    + '<div class="reorder-tools">'
    + '<button class="modal-btn ghost" id="roAZ">Nome A → Z</button>'
    + '<button class="modal-btn ghost" id="roZA">Nome Z → A</button>'
    + '<button class="modal-btn ghost" id="roRev">Inverti</button>'
    + '</div>'
    + '<div class="reorder-list" id="roList"></div>'
    + '<div class="modal-actions">'
    + '<button class="modal-btn ghost" id="roCancel">Annulla</button>'
    + '<button class="modal-btn primary" id="roApply">Applica</button>'
    + '</div>';

  showModal(html, function(panel){
    var listEl = panel.querySelector('#roList');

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
      order.forEach(function(id, i){
        var p = byId[id];
        var row = document.createElement('div');
        row.className = 'reorder-row';
        row.innerHTML = '<div class="ro-handle" title="Trascina">⠿</div><div class="ro-num"></div>'
          + '<img class="ro-img" alt=""><div class="ro-name"></div>'
          + '<div class="ro-btns"><button class="ro-up" title="Su">▲</button><button class="ro-down" title="Giù">▼</button></div>';
        row.querySelector('.ro-img').src = p.url;
        row.querySelector('.ro-name').textContent = p.name;
        row.querySelector('.ro-up').addEventListener('click', function(){ move(order.indexOf(id), order.indexOf(id) - 1); });
        row.querySelector('.ro-down').addEventListener('click', function(){ move(order.indexOf(id), order.indexOf(id) + 1); });

        var handle = row.querySelector('.ro-handle');
        handle.addEventListener('pointerdown', function(e){
          e.preventDefault();
          var dragIdx = order.indexOf(id);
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

    panel.querySelector('#roAZ').addEventListener('click', function(){
      order.sort(function(a, b){ return naturalCompare(byId[a].name, byId[b].name); });
      render(); listEl.scrollTop = 0;
    });
    panel.querySelector('#roZA').addEventListener('click', function(){
      order.sort(function(a, b){ return naturalCompare(byId[b].name, byId[a].name); });
      render(); listEl.scrollTop = 0;
    });
    panel.querySelector('#roRev').addEventListener('click', function(){
      order.reverse(); render(); listEl.scrollTop = 0;
    });
    panel.querySelector('#roCancel').addEventListener('click', closeModal);
    panel.querySelector('#roApply').addEventListener('click', function(){
      var curId = (currentIndex >= 0 && panos[currentIndex]) ? panos[currentIndex].id : null;
      panos = order.map(function(id){ return byId[id]; });
      currentIndex = curId ? indexById(curId) : -1;
      rebuildThumbbar();
      if (currentIndex >= 0){
        titleBadgeEl.textContent = panos[currentIndex].name;
        var th = document.querySelectorAll('.thumb')[currentIndex];
        if (th && th.scrollIntoView){ try { th.scrollIntoView({ block: 'nearest' }); } catch (err) {} }
      }
      closeModal();
    });
  });
}
