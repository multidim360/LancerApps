"use strict";

// ---------- Download immagini nel tour esportato ----------
function viewerDownloadSource(){
  var f = function(){
    var T = new Uint32Array(256);
    for (var n = 0; n < 256; n++){ var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); T[n] = c >>> 0; }
    function crc32(b){ var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
    function clean(n){ var s = String(n || '').replace(/[\\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\s+|[\s.]+$/g, ''); return s || 'immagine'; }
    function zip(entries){
      var parts = [], central = [], offset = 0, enc = new TextEncoder(), d = new Date();
      var dt = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
      var dd = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
      entries.forEach(function(e){
        var nb = enc.encode(e.name), size = e.bytes.length, crc = crc32(e.bytes);
        var lh = new DataView(new ArrayBuffer(30));
        lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
        lh.setUint16(10, dt, true); lh.setUint16(12, dd, true); lh.setUint32(14, crc, true);
        lh.setUint32(18, size, true); lh.setUint32(22, size, true); lh.setUint16(26, nb.length, true);
        parts.push(lh.buffer, nb, e.bytes);
        var cd = new DataView(new ArrayBuffer(46));
        cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true);
        cd.setUint16(8, 0x0800, true); cd.setUint16(12, dt, true); cd.setUint16(14, dd, true);
        cd.setUint32(16, crc, true); cd.setUint32(20, size, true); cd.setUint32(24, size, true);
        cd.setUint16(28, nb.length, true); cd.setUint32(42, offset, true);
        central.push(cd.buffer, nb);
        offset += 30 + nb.length + size;
      });
      var cs = 0; central.forEach(function(b){ cs += (b.byteLength !== undefined ? b.byteLength : b.length); });
      var end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
      end.setUint32(12, cs, true); end.setUint32(16, offset, true);
      return new Blob(parts.concat(central, [end.buffer]), { type: 'application/zip' });
    }
    // fetch legge sia i data URL (file unico) sia i percorsi img/… (sito web)
    function load(src){
      return fetch(src).then(function(r){
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.blob();
      }).then(function(b){
        return b.arrayBuffer().then(function(ab){
          var ext = /\.(png|webp)$/i.exec(src.slice(0, 200));
          ext = ext ? ext[0].toLowerCase() : (b.type.indexOf('png') >= 0 ? '.png' : b.type.indexOf('webp') >= 0 ? '.webp' : '.jpg');
          return { bytes: new Uint8Array(ab), ext: ext };
        });
      });
    }
    return function(list){
      var used = {}, pad = Math.max(2, String(list.length).length);
      return Promise.all(list.map(function(p){ return load(p.image || p.dataURL); })).then(function(files){
        return zip(files.map(function(r, i){
          var num = String(i + 1);
          while (num.length < pad) num = '0' + num;
          var base = num + '_' + clean(list[i].name), cand = base + r.ext, n = 2;
          while (used[cand.toLowerCase()]){ cand = base + '_' + n + r.ext; n++; }
          used[cand.toLowerCase()] = true;
          return { name: cand, bytes: r.bytes };
        }));
      });
    };
  };
  return 'var buildTourZip = (' + f.toString() + ')();';
}
