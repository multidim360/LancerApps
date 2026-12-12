"use strict";

var CRC_TABLE = (function(){
  var t = new Uint32Array(256);
  for (var n = 0; n < 256; n++){
    var c = n;
    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf){
  var c = 0xFFFFFFFF;
  for (var i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// ZIP senza compressione (le immagini sono già compresse), nomi in UTF-8
function buildZip(entries){
  var parts = [], central = [], offset = 0;
  var enc = new TextEncoder();
  var d = new Date();
  var dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  var dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  var chain = Promise.resolve();
  entries.forEach(function(e){
    chain = chain.then(function(){ return e.file.arrayBuffer(); }).then(function(ab){
      var data = new Uint8Array(ab);
      var crc = crc32(data);
      var nameBytes = enc.encode(e.name);
      var size = data.length;
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true);
      lh.setUint16(26, nameBytes.length, true); lh.setUint16(28, 0, true);
      parts.push(lh.buffer, nameBytes, e.file);
      var cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true);
      cd.setUint16(8, 0x0800, true); cd.setUint16(10, 0, true); cd.setUint16(12, dosTime, true);
      cd.setUint16(14, dosDate, true); cd.setUint32(16, crc, true); cd.setUint32(20, size, true);
      cd.setUint32(24, size, true); cd.setUint16(28, nameBytes.length, true);
      cd.setUint32(42, offset, true);
      central.push(cd.buffer, nameBytes);
      offset += 30 + nameBytes.length + size;
    });
  });
  return chain.then(function(){
    var cdSize = 0;
    central.forEach(function(b){ cdSize += (b.byteLength !== undefined ? b.byteLength : b.length); });
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [end.buffer]), { type: 'application/zip' });
  });
}

// Lettura di uno ZIP (voci non compresse o compresse "deflate"): restituisce { nome: Blob }
function readZip(blob){
  return blob.arrayBuffer().then(function(ab){
    var dv = new DataView(ab), dec = new TextDecoder(), end = -1;
    for (var i = ab.byteLength - 22; i >= 0 && i >= ab.byteLength - 65557; i--){
      if (dv.getUint32(i, true) === 0x06054b50){ end = i; break; }
    }
    if (end < 0) throw new Error('file ZIP non valido');
    var count = dv.getUint16(end + 10, true), pos = dv.getUint32(end + 16, true);
    var out = {}, jobs = [];
    for (var n = 0; n < count; n++){
      var method = dv.getUint16(pos + 10, true), size = dv.getUint32(pos + 20, true);
      var nameLen = dv.getUint16(pos + 28, true), extraLen = dv.getUint16(pos + 30, true), commentLen = dv.getUint16(pos + 32, true);
      var local = dv.getUint32(pos + 42, true);
      var name = dec.decode(new Uint8Array(ab, pos + 46, nameLen)).replace(/\\/g, '/');
      var start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      var raw = new Blob([new Uint8Array(ab, start, size)]);
      pos += 46 + nameLen + extraLen + commentLen;
      (function(name, raw, method){
        if (method === 0){ out[name] = raw; return; }
        if (method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('compressione ZIP non supportata');
        jobs.push(new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
          .then(function(b){ out[name] = b; }));
      })(name, raw, method);
    }
    return Promise.all(jobs).then(function(){ return out; });
  });
}
