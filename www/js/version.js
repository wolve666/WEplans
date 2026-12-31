// Versione dell'app (formato 0.0.0) e indirizzo del file che descrive l'ultima versione disponibile.
// latest.json viene pubblicato dal workflow GitHub a ogni nuova Release: {"version":"0.2.0","apk":"https://.../weplans.apk","notes":"..."}
const APP_VERSION = '1.0.2';
const UPDATE_URL = 'https://github.com/wolve666/WEplans/releases/latest/download/latest.json';
const FREE_SEARCHES = 5; // ricerche gratuite al mese nella versione free
// Servizio inviti e voti condivisi (cartella server/). Unico punto da cambiare se si sposta su un altro account; '' = tutto solo sul telefono.
const WE_API = 'https://weplans.wolve666.workers.dev';
