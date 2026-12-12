# CLAUDE.md

Guida per lavorare su questo progetto con Claude Code.

## Cos'è

Editor di tour virtuali a 360° (foto equirettangolari 2:1) che gira nel browser.
HTML, CSS e JavaScript senza framework, senza npm e senza compilazione.
Librerie, in `js/vendor/`: three.js r128 e le icone Lucide usate dall'editor (`lucide-icons.js`).

Lingua: interfaccia, commenti e messaggi sono in italiano.

## Avvio

    python -m http.server        # poi http://localhost:8000

L'editor funziona anche aprendo `index.html` con un doppio clic (`file://`): va mantenuto così.
Il sito prodotto da "Esporta per il web" richiede invece un server, perché legge `map.json`.

## Struttura

| Percorso | Contenuto |
|---|---|
| `index.html` | pagina dell'editor; l'ordine degli `<script>` è significativo |
| `css/editor.css` | stile dell'editor (non del tour esportato) |
| `js/core.js` | stato globale, riferimenti DOM, three.js, trascinamento, finestre modali |
| `js/panos.js` | caricamento, selezione, rinomina, sostituzione, riordino delle foto |
| `js/hotspots.js` | creazione, spostamento e disegno degli hotspot |
| `js/controls.js` | pulsanti della barra, rotazione automatica, schermo intero |
| `js/autopilot.js` | motore `createAutopilot`, usato da editor e tour esportato |
| `js/autopilot-ui.js` | configurazione della sequenza autopilot |
| `js/import.js` | "Modifica Tour360": legge HTML o ZIP web |
| `js/export-common.js` | preparazione immagini e dati del tour |
| `js/export-html.js` | tour in un unico file HTML; `buildViewerPage` |
| `js/export-web.js` | "Esporta per il web": ZIP con `index.html`, `map.json`, `img/` |
| `js/export-images.js` | ZIP delle sole immagini |
| `js/vendor/lucide-icons.js` | icone Lucide: `data-icon="nome"` nell'HTML o `lucide('nome')` |
| `js/zip.js` | scrittura e lettura ZIP |
| `js/video.js` | video del tour (MP4/WebM) |
| `js/main.js` | drag & drop e avvio (ultimo script) |
| `viewer/viewer-template.js` | CSS e HTML del tour esportato (`VIEWER_CSS`, `VIEWER_BODY`) |
| `viewer/viewer.js` | logica del tour esportato (`tourViewer`) |
| `viewer/download.js` | download delle immagini dal tour esportato |

## Regole da non rompere

- **Script classici, non moduli ES.** I file condividono lo scope globale; `import`/`export`
  non funzionerebbero da `file://`. Attenzione ai nomi duplicati tra file.
- **Codice copiato con `toString()`.** `tourViewer`, `createAutopilot`, `bootFromMap` e la
  funzione interna di `viewerDownloadSource` finiscono come testo nel tour esportato: non possono
  usare variabili o funzioni dell'editor. Possono usare solo il proprio contenuto, le API del
  browser, `THREE`, `createAutopilot`, `tourViewer` e `buildTourZip`.
- **Il visualizzatore ha copie proprie** di alcune funzioni dell'editor (miniature, hotspot,
  camera). Una modifica al comportamento va spesso fatta in entrambi.
- **Compatibilità con i tour già creati.** Il file unico deve contenere
  `var DATA = {…};` seguito da `var panos`: `js/import.js` lo cerca con una regex.
  I campi nuovi di configurazione devono avere un valore predefinito se mancano.
- Il visualizzatore deve restare usabile su telefono (touch, pizzico per lo zoom, memoria
  grafica limitata: le texture oltre il necessario vengono scaricate).

## Formato di `map.json`

    {
      "version": 1,
      "title": "…",
      "startId": "p1",
      "autoRotateSpeed": 0.04,
      "autoRotateDir": 1,
      "allowDownload": false,
      "autopilot": null,            // oppure { "steps": [...], "end": "loop" | "stop" }
      "video": { … },               // impostazioni del pannello video
      "panos": [{
        "id": "p1",
        "name": "Ingresso",
        "image": "img/01_ingresso.jpg",
        "thumb": "img/thumbs/01_ingresso.jpg",
        "startLon": 0, "startLat": 0,   // null se non impostati
        "hotspots": [{ "lon": 0, "lat": 0, "targetId": "p2", "label": "" }]
      }]
    }

Nel file HTML unico, al posto di `image` c'è `dataURL` e `thumb` è un data URL.
Il visualizzatore accetta entrambi (`p.image || p.dataURL`).

## Verifica dopo una modifica

Non ci sono test automatici. Controllare a mano:

1. caricare almeno due foto, creare un hotspot e una sequenza autopilot;
2. "Esporta per il web", estrarre lo ZIP, servirlo con `python -m http.server`;
3. esportare il file HTML unico e aprirlo;
4. reimportare entrambi con "Modifica Tour360".
