# Forkout

Personal web app for the gym and the diet, used on the iPhone from the Home Screen and in the browser of a computer. The layout follows the size of the window.

Plain HTML, CSS and JavaScript, with no framework and no build step: the files in this repository are the ones that go online.

Files, code, comments and database structure are in English. The interface and the stored data are in Italian.

## Structure

| Path | Content |
|---|---|
| `index.html` | The single page of the app |
| `css/style.css` | All the styles |
| `js/app.js` | Startup, button actions, fields and forms |
| `js/state.js` | Data in memory and current screen |
| `js/workout.js` | The workout in progress: sets, timers, weight changes |
| `js/diet.js` | What the buttons, fields and forms of the diet do |
| `js/food.js` | Foods as text: icon, category, amount, substitutions |
| `js/db.js` | Reads from and saves to Supabase |
| `js/storage.js` | Data kept on the phone |
| `js/theme.js` | Light and dark colors |
| `js/device.js` | Keeps the screen on, blocks the zoom, puts the page back in place after a rotation, keeps it above the keyboard |
| `js/load-drawing.js` | Drawing of plates, dumbbells and weight stack |
| `js/sidebar.js` | Menu on the left, only in wide windows |
| `js/dropdown.js` | The lists that open under a field, in place of the ones of the phone |
| `js/slide.js` | The selection that slides in the menu, in the days of the Home and in the rows of choices |
| `js/exercise-icon.js` | Round icon of each exercise |
| `js/ui.js` | Shared helpers: numbers, text, messages |
| `js/screens/` | One file per screen |
| `js/vendor/supabase.js` | supabase-js 2.120.0 |
| `sw.js` | Keeps a copy of the app files, to open it without signal. New files must be added to its list |
| `database/` | Database schema: SQL script and diagram |

## Running it locally

JavaScript modules do not load when the file is opened with a double click, so a small local server is needed. In VS Code the Live Server extension is enough, or run:

```
python3 -m http.server 8000
```

and open `http://localhost:8000`. It works on the real data: every change is saved to Supabase.

## Database

`database/gym_schema.sql` and `database/diet_schema.sql` describe the schema as it is now, already installed, and must not be run again. Later changes are kept in `database/migrations/`.

The code only contains the Supabase publishable key. Data is protected by the login and by the RLS rules. The `secret` key and the database password must never be added here.
