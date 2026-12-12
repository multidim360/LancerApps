# Tour Virtuale 360°

Editor di tour virtuali a 360° che funziona nel browser, senza installazione né compilazione.

## Uso

Apri `index.html` (o pubblica la cartella, per esempio con GitHub Pages), carica le foto
equirettangolari (2:1), aggiungi gli hotspot e premi **🌐 Esporta per il web**.

Si può esportare **tutto (ZIP)** oppure, per un sito già pubblicato, **solo `map.json`**.
Lo ZIP scaricato contiene:

| File | Contenuto |
|---|---|
| `index.html` | visualizzatore del tour (include three.js) |
| `map.json` | configurazione: foto, hotspot, inquadrature, autopilot |
| `img/` | panorami e miniature (`img/thumbs/`) |

Il sito esportato va servito da un server web: con un doppio clic su `index.html` il browser
blocca la lettura di `map.json`. Per provarlo in locale: `python -m http.server`, poi apri
http://localhost:8000.

Per modificare in seguito un tour, usa **✏️ Modifica Tour360** e scegli lo ZIP (o il file HTML).

## Struttura

    index.html        editor
    css/              stile dell'editor
    js/               logica dell'editor (un file per funzione)
    js/vendor/        three.js r128 (licenza MIT)
    viewer/           visualizzatore copiato dentro i tour esportati
