# WE/PLAN/S

**Vivi il weekend, salta il caos.** App Android per organizzare i programmi del weekend (e non solo), pensata per relazioni a distanza e gruppi di amici.

## Cosa fa (v1.0.0)
- **Il tuo WE**: lo spazio della coppia o del gruppo. L'invito è un link da mandare su WhatsApp.
- **Plan Swipe e Match**: si propone un'idea, si vota con uno swipe, se ci stanno tutti finisce in agenda.
- **Flash Poll**: sondaggi veloci a scadenza.
- **Voto senza app**: il link si apre nel browser e si vota senza registrarsi.
- **Radar Caos**: semaforo su ogni Plan, con scioperi italiani ed eventi. Treni e strade svizzere non sono ancora collegati.
- **Pianifica stile Airbnb**: Chi, Dove, Quando, Che mood. Per le coppie a distanza e gli amici sparsi trova la città d'incontro più equa.
- **Piano armonioso**: un'agenda per giorno (mattina, pomeriggio, sera) senza due tappe uguali di fila, con budget e interessi.
- **Intorno a te**: la posizione GPS è il punto di partenza; eventi, zone calde e posti tranquilli entro un raggio di 50 km, estendibile da 5 a 500 km.
- **Radar "dove c'è casino"**: mappa delle zone calde (concerti, partite, fiere) con raggio da evitare e rifugi tranquilli lontani dalla folla.
- **Scioperi**: feed ufficiale del Calendario Scioperi MIT, incrociato con le tue date ("finisce il..., dal giorno dopo si viaggia regolari").
- **Seguiti e richiami**: segui artisti, locali, profili; salva la locandina vista su Instagram, ricevi il promemoria e giralo al gruppo, anche a chi Instagram non ce l'ha.
- **Free / Premium**: 5 ricerche gratuite al mese; piani Singolo, Coppia, Gruppo, Famiglia (prezzi indicativi, pagamenti in arrivo).

## Eventi reali
`tools/collect-events.mjs` gira ogni mattina (workflow *Aggiorna eventi*) e scrive `data/events.json`, che l'app scarica da sola:
- **Serie A**: calendario open data openfootball (gratis)
- **Super League svizzera**: calendario pubblico ESPN (gratis)
- **Concerti, spettacoli, sport** in Italia e Svizzera: Ticketmaster Discovery API, attiva quando c'è il secret `TM_API_KEY` (chiave gratuita su developer.ticketmaster.com)
- **Eventfrog** (Svizzera: feste di paese, jazz, mostre): attivo con il secret `EVENTFROG_API_KEY`
- **Community**: chi usa l'app segnala sagre ed eventi con il modulo *Segnala un evento* (issue GitHub). Diventano pubblici quando metti l'etichetta **approvato** all'issue; il luogo viene geolocalizzato con OpenStreetMap.
- **Pagina privata `/eventi`** del servizio: gli eventi inseriti a mano dal telefono, letti ogni ora (vedi [server/README.md](server/README.md))
- **`data/curated.json`**: eventi aggiunti a mano (fiere, maratone, cortei annunciati)

La folla è stimata dalla capienza del luogo. Se l'app non ha mai scaricato gli eventi, mostra quelli DEMO con il bollino.

## Struttura
- `www/`: l'app (HTML, CSS, JS). `js/planner.js` è il motore dei piani, `js/data.js` il catalogo, `js/version.js` la versione.
- `server/`: il servizio degli inviti e dei voti (Cloudflare Workers + D1). L'indirizzo che usa l'app è uno solo, `WE_API` in `www/js/version.js`. Per spostarlo: [server/README.md](server/README.md).
- `store/logo/`: logo e icona in SVG e PNG.
- `android/`: progetto Capacitor. `ApkUpdaterPlugin.java` gestisce gli aggiornamenti interni (APK solo nella cache privata, un file alla volta, cancellato a installazione avvenuta o se il download fallisce).
- `.github/workflows/build.yml`: build dell'APK. Con i secrets `KEYSTORE_B64` e `KEYSTORE_PASS` firma l'APK e pubblica una Release con `weplans.apk` e `latest.json`.

## Nuova versione
1. Aggiorna `APP_VERSION` in `www/js/version.js` e `versionCode`/`versionName` in `android/app/build.gradle` (0.0.1 fix, 0.1.0 novità, 1.0.0 rivoluzioni).
2. Push su `main`: il workflow crea la Release e l'app la propone da sola.
