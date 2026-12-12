"use strict";

// Drag & drop file sulla pagina
['dragover'].forEach(function(evt){
  window.addEventListener(evt, function(e){ e.preventDefault(); });
});
window.addEventListener('drop', function(e){
  e.preventDefault();
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length){
    loadFiles(e.dataTransfer.files);
  }
});

initThree();
