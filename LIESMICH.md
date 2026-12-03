# 5amClub Cañadas – Web-App

Die App für deinen Club: Mitglieder reservieren Klassen, sehen das Training des Tages, tragen Ergebnisse ein, sammeln Punkte im Ranking und schreiben in der Community. Als Coach verwaltest du Anwesenheit, Zahlungen, Neuanmeldungen, Events und Nachrichten.

Die App ist auf Spanisch, weil sie für deine Mitglieder ist.

## So funktioniert sie

| Bereich | Mitglieder | Coach (Emilio) |
|---|---|---|
| **Hoy** | nächste Klasse, Training, Ergebnis eintragen, Wochen-Serie, Club-Ziel | – |
| **Agenda** | Mo/Mi/Fr + 1. Samstag Yoga, 15 Plätze, Warteliste, Buchen bis 22 Uhr am Vortag | – |
| **Eventos** | Events, Teilnahme, Geburtstage | Events anlegen, alle Geburtstage |
| **Ranking** | Woche/Monat (Check-in +10, Ergebnis +5, 3 Klassen/Woche +20, nicht erschienen −5) | – |
| **Comunidad** | Pinnwand mit Fotos, Fragen, Chat mit Emilio | Fragen beantworten, Chats mit allen, Beiträge anheften |
| **Perfil** | Bezahlstatus, Abzeichen, Geburtstag, Körpermaße (privat) | – |
| **Clase** | – | Anwesenheit, Training veröffentlichen |
| **Pagos** | – | Zahlung eintragen (12 Klassen), Erinnerung kopieren |
| **Altas** | – | Neuanmeldungen annehmen oder ablehnen |
| **Miembros** | – | Übersicht, Monatsstatistik, Club-Ziel |

**Regeln:** Ein Paket umfasst 12 Klassen (Mo/Mi/Fr), sie verfallen auch, wenn man nicht kommt. Danach gibt es 3 Kulanzklassen, anschließend ist Buchen gesperrt, bis du die nächste Zahlung einträgst. Die Datenbank prüft diese Regeln selbst, sie lassen sich also nicht umgehen.

**Anmeldung:** ohne Passwort. Man gibt die E-Mail-Adresse ein und bekommt einen 6-stelligen Code. Neue Personen füllen danach ein kurzes Formular aus und erscheinen bei dir unter „Altas“.

## Demo-Modus

Solange in `js/config.js` keine Supabase-Daten stehen, läuft die App im Demo-Modus mit Beispieldaten, die nur auf dem jeweiligen Gerät gespeichert werden. Oben kann man zwischen „Ana · Mitglied“, „Emilio · Coach“ und „neue Person“ wechseln.

## Online stellen (einmalig, ca. 20 Minuten)

### 1. Supabase (Datenbank und Login)
1. Auf <https://supabase.com> ein kostenloses Konto anlegen und dann **New project** wählen (Region z. B. *East US*, ein Datenbank-Passwort vergeben und gut aufbewahren).
2. **SQL Editor → New query** öffnen. Den Inhalt von `supabase/schema.sql` einfügen.
   **Wichtig:** Ganz unten `CORREO_DEL_COACH@ejemplo.com` durch die E-Mail-Adresse ersetzen, mit der du dich als Coach anmeldest. Dann **Run** drücken.
3. **Authentication → Email Templates → Magic Link**: Im Text `{{ .Token }}` ergänzen, damit der 6-stellige Code in der E-Mail steht. Beispiel:
   `<h2>Tu código para entrar al 5amClub</h2><p style="font-size:28px"><b>{{ .Token }}</b></p><p>O toca este enlace: <a href="{{ .ConfirmationURL }}">Entrar</a></p>`
   Das ist wichtig für iPhones: Eine App auf dem Home-Bildschirm öffnet Links aus E-Mails sonst in Safari statt in der App.
4. **Authentication → URL Configuration**: Bei *Site URL* die Adresse der App eintragen (siehe Schritt 2, z. B. `https://DEINNAME.github.io/5amclub-app/`).
5. **Project Settings → API**: *Project URL* und den *anon public* Key in `js/config.js` eintragen. Der anon-Key darf öffentlich sein, die Daten schützen die Regeln in der Datenbank.

> Der kostenlose Supabase-Versand schickt nur wenige Login-E-Mails pro Stunde. Für einen Club mit rund 20 Mitgliedern reicht das meistens. Für mehr kann man unter *Authentication → SMTP* einen eigenen Mail-Versand eintragen.

### 2. GitHub Pages (die Adresse der App)
1. Ein Repository `5amclub-app` anlegen und diesen Ordner hochladen.
2. **Settings → Pages → Source: Deploy from branch → main / root**.
3. Nach ein bis zwei Minuten läuft die App unter `https://DEINNAME.github.io/5amclub-app/`.

### 3. Erste Schritte
1. Öffne die App und melde dich mit deiner Coach-E-Mail an. Du landest direkt im Coach-Bereich.
2. Schicke den Link an deine Mitglieder. Sie melden sich an, füllen das Formular aus und erscheinen bei dir unter **Altas**.
3. Nimm sie dort an und trage ihre erste Zahlung ein. Danach können sie buchen.

## Auf dem Handy installieren
- **iPhone (Safari):** Teilen → „Zum Home-Bildschirm“
- **Android (Chrome):** Menü ⋮ → „App installieren“

## Dateien
- `index.html`, `css/app.css`, `js/app.js`: die App selbst
- `js/rules.js`: Club-Regeln (Plätze, Paket, Kulanzklassen, Uhrzeiten)
- `js/config.js`: Supabase-Zugang und Kontaktdaten
- `js/api-supabase.js` / `js/api-demo.js`: echte Daten bzw. Demo-Daten
- `supabase/schema.sql`: Datenbank mit Sicherheitsregeln
- `sw.js`, `manifest.webmanifest`, `icons/`: Installation auf dem Handy und Offline-Start

Wenn du die Regeln änderst (z. B. 20 statt 15 Plätze), müssen `js/rules.js` **und** `supabase/schema.sql` angepasst werden (`n < 15` in `book_class`).
