# Forkout

Web app personale per la palestra (e, più avanti, per la dieta), da usare sull'iPhone come app nella schermata Home.

HTML, CSS e JavaScript senza framework e senza compilazione: i file del repository sono quelli che vanno online.

## Struttura

| Percorso | Contenuto |
|---|---|
| `index.html` | Pagina unica dell'app |
| `css/style.css` | Tutto lo stile |
| `js/app.js` | Avvio, azioni dei pulsanti, campi e moduli |
| `js/state.js` | Dati in memoria e schermata corrente |
| `js/db.js` | Letture e salvataggi su Supabase |
| `js/ui.js` | Funzioni comuni: numeri, testi, messaggi |
| `js/screens/` | Una schermata per file |
| `js/vendor/supabase.js` | Libreria supabase-js 2.120.0 |
| `database/` | Schema del database, script e diagramma |

## Provarla sul computer

Serve un piccolo server locale, perché i moduli JavaScript non partono aprendo il file con doppio clic. Con VS Code basta l'estensione Live Server, oppure:

```
python3 -m http.server 8000
```

e poi apri `http://localhost:8000`. I dati sono quelli veri: ogni modifica si salva su Supabase.

## Database

`database/gym_schema.sql` descrive lo schema già installato e non va rieseguito. Le modifiche si fanno con nuovi script.

Nel codice c'è solo la chiave pubblica di Supabase. I dati sono protetti dal login e dalle regole RLS. La chiave `secret` e la password del database non vanno mai messe qui.
