# Servizio inviti e voti

Un Worker Cloudflare (`worker.js`) e un database D1 (`schema.sql`), nel piano gratuito. Il database è nell'Unione europea.

- **Cosa salva**: nome dello spazio, nomi scritti da chi partecipa, proposte, sondaggi e voti. Niente email, telefono o posizione GPS.
- **Chi vede cosa**: chi ha il link. Gli id sono casuali di 22 caratteri, non ci sono elenchi pubblici.
- **Pulizia**: ogni notte cancella gli spazi non usati da 180 giorni. "Cancella per tutti" nell'app li elimina subito.
- **Pagine**: `/p/<id>` per votare una proposta, `/w/<id>` per l'invito, `/eventi` per inserire gli eventi, `/api/...` per l'app.

## Eventi inseriti a mano (`eventi.js`)
`/eventi` è una pagina privata: si apre con il link `https://.../eventi#k=CHIAVE`, poi il telefono la ricorda. `GET /api/events` è pubblico e lo legge `tools/collect-events.mjs` ogni ora.
La chiave non è scritta da nessuna parte: nel database c'è solo la sua impronta. Per cambiarla (il vecchio link smette di funzionare):
```
K=$(openssl rand -hex 24); H=$(printf %s "$K" | sha256sum | cut -d' ' -f1)
npx wrangler d1 execute weplans --remote --command "INSERT INTO setting(id,val) VALUES('events_key','$H') ON CONFLICT(id) DO UPDATE SET val=excluded.val"
echo "https://weplans.wolve666.workers.dev/eventi#k=$K"
```

## Pubblicare una modifica
```
cd server
npx wrangler login
npx wrangler deploy
```

### Passaggio alla 1.1.0 (Sì, No, Forse e più date)
Prima di `deploy`, una volta sola, aggiungi la colonna dei voti per data. L'app 1.1.0 va pubblicata dopo il servizio: quello vecchio rifiuta "Forse".
```
npx wrangler d1 execute weplans --remote --command "ALTER TABLE vote ADD COLUMN picks TEXT"
```
Il servizio nuovo capisce anche le app fino alla 1.0.2: di un Plan con più date vedono quella in testa, e il loro voto vale per quella.
Prova in locale di tutte le regole: `node tools/check-votes.mjs`.

## Spostarlo su un altro account Cloudflare
1. Con il vecchio account, esporta i dati: `npx wrangler d1 export weplans --remote --output dati.sql`
2. Passa al nuovo account: `npx wrangler logout`, poi `npx wrangler login`.
3. Crea il database: `npx wrangler d1 create weplans --jurisdiction eu` e copia il nuovo `database_id` in `wrangler.toml`.
4. Importa i dati: `npx wrangler d1 execute weplans --remote --file dati.sql`. Per partire da zero usa invece `schema.sql`.
5. `npx wrangler deploy`: alla fine mostra il nuovo indirizzo.
6. Scrivi il nuovo indirizzo in `WE_API` (`www/js/version.js`, lo usa anche il raccoglitore eventi) e pubblica una versione nuova dell'app.
7. Tieni acceso il vecchio servizio finché tutti hanno aggiornato. I voti dati sul vecchio dopo l'esportazione non passano al nuovo: conviene fare lo spostamento in un momento tranquillo, o far rispondere il vecchio Worker con un rinvio (codice 307) al nuovo indirizzo.

Non salvare `dati.sql` nel repository: contiene i nomi delle persone.
