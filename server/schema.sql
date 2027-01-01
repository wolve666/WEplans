-- Database D1 di WE/PLAN/S: spazi condivisi, membri, proposte (plan e sondaggi) e voti.
CREATE TABLE IF NOT EXISTS space (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS member (space TEXT NOT NULL REFERENCES space(id) ON DELETE CASCADE, id TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (space, id));
CREATE TABLE IF NOT EXISTS item (id TEXT PRIMARY KEY, space TEXT NOT NULL REFERENCES space(id) ON DELETE CASCADE, type TEXT NOT NULL, data TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, ends INTEGER);
CREATE INDEX IF NOT EXISTS item_space ON item(space);
CREATE TABLE IF NOT EXISTS vote (item TEXT NOT NULL REFERENCES item(id) ON DELETE CASCADE, member TEXT NOT NULL, val INTEGER NOT NULL, picks TEXT, at INTEGER NOT NULL, PRIMARY KEY (item, member));
CREATE INDEX IF NOT EXISTS space_seen ON space(seen);
-- picks: solo per i Plan con più date, una cifra per data (1 sì, 0 no, 2 forse, - senza risposta).
-- Eventi inseriti a mano dalla pagina privata /eventi (until = ultimo giorno) e impronta della chiave di accesso.
CREATE TABLE IF NOT EXISTS event (id TEXT PRIMARY KEY, data TEXT NOT NULL, until TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS event_until ON event(until);
CREATE TABLE IF NOT EXISTS setting (id TEXT PRIMARY KEY, val TEXT NOT NULL);
