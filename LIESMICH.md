# 5amClub Cañadas – Web-App

Die App für deinen Club: Mitglieder reservieren Klassen, sehen das Training des Tages, tragen Ergebnisse ein, sammeln Punkte im Ranking und schreiben in der Community. Als Coach verwaltest du Anwesenheit, Zahlungen, Neuanmeldungen, Events und Nachrichten.

Die App ist auf Spanisch, weil sie für deine Mitglieder ist.

## So funktioniert sie

| Bereich | Mitglieder | Coach (Emilio) |
|---|---|---|
| **Hoy** | nächste Klasse, Training, Ergebnis eintragen, Wochen-Serie, Club-Ziel | – |
| **Agenda** | Mo/Mi/Fr + 1. Samstag Pilates y estiramiento, 15 Plätze, Warteliste, Buchen bis 22 Uhr am Vortag | – |
| **Eventos** | Events, Teilnahme, Geburtstage | Events anlegen, alle Geburtstage |
| **Ranking** | Woche/Monat (Check-in +10, Ergebnis +5, nicht erschienen −5, Racha-Bonus für Klassen in Folge: ab der 3. +2, ab der 6. +4, ab der 9. +6, ab der 12. +10) | – |
| **Comunidad** | Pinnwand mit Fotos, Fragen, Chat mit Emilio | Fragen beantworten, Chats mit allen, Beiträge anheften |
| **Perfil** | Bezahlstatus, Abzeichen, Geburtstag, Körpermaße (privat) | – |
| **Clase** | – | Anwesenheit, Training veröffentlichen |
| **Pagos** | – | Zahlung eintragen (12 Klassen), Erinnerung kopieren |
| **Altas** | – | Neuanmeldungen annehmen oder ablehnen |
| **Miembros** | – | Übersicht, Monatsstatistik, Club-Ziel |

**Regeln:** Ein Paket umfasst 12 Klassen (Mo/Mi/Fr), sie verfallen auch, wenn man nicht kommt. Danach gibt es 3 Kulanzklassen, anschließend ist Buchen gesperrt, bis du die nächste Zahlung einträgst. Die Datenbank prüft diese Regeln selbst, sie lassen sich also nicht umgehen.

**Anmeldung:** mit E-Mail und Passwort. Neue Personen tippen auf „Soy nuevo“, legen ein Konto an, füllen ein kurzes Formular aus und erscheinen bei dir unter „Altas“. Wer sein Passwort vergisst, bekommt von dir unter **Miembros → Contraseña** ein neues. Die App kopiert dir dabei gleich eine WhatsApp-Nachricht mit dem neuen Passwort. Im Perfil kann jedes Mitglied sein Passwort selbst ändern.

## Demo-Modus

Solange in `js/config.js` keine Supabase-Daten stehen, läuft die App im Demo-Modus mit Beispieldaten, die nur auf dem jeweiligen Gerät gespeichert werden. Oben kann man zwischen „Ana · Mitglied“, „Emilio · Coach“ und „neue Person“ wechseln.

## Online stellen (einmalig, ca. 20 Minuten)

### 1. Supabase (Datenbank und Login)
1. Auf <https://supabase.com> ein kostenloses Konto anlegen und dann **New project** wählen (Region z. B. *East US*, ein Datenbank-Passwort vergeben und gut aufbewahren).
2. **SQL Editor → New query** öffnen. Den Inhalt von `supabase/schema.sql` einfügen.
   **Wichtig:** Ganz unten `CORREO_DEL_COACH@ejemplo.com` durch die E-Mail-Adresse ersetzen, mit der du dich als Coach anmeldest. Dann **Run** drücken.
3. Im **SQL Editor** in neuen Abfragen zusätzlich `supabase/02_passwort.sql` (Passwörter zurücksetzen) , `supabase/03_permisos.sql` (Zugriffsrechte für angemeldete Nutzer) , `supabase/05_emergencia.sql` (Notfallkontakte: Mitglieder tragen sie im Perfil ein, sichtbar nur für sie selbst und den Coach) , `supabase/06_mensajes.sql` (gelesen/ungelesen bei Nachrichten) `supabase/07_cumpleanos.sql` (Coach trägt Geburtstage ein) `supabase/08_entreno_programado.sql` (Workout vorab einstellen, Mitglieder sehen es erst ab der gewählten Uhrzeit) `supabase/09_reloj.sql` (Puls, Kalorien und Minuten von der Uhr, nur für das Mitglied selbst sichtbar) `supabase/10_coach_invitado.sql` (Klasse wird von einem anderen Coach gegeben) `supabase/11_fuera.sql` (Workout woanders machen mit Video, belegt keinen Platz) `supabase/12_pago_transferencia.sql` (CLABE für Überweisungen, Mitglieder schicken den Beleg per WhatsApp) `supabase/13_apodo.sql` (Spitzname, den alle in Reservierungen und Ranking sehen) `supabase/14_registro_resultado.sql` (Coach legt fest, was die Mitglieder am Ende eintragen) `supabase/15_dias_especiales.sql` (Sondertage: Di 22.12. Klasse, Fr 25.12. keine) `supabase/16_plan_basico.sql` (Paket Básico: 8 Klassen, ohne Video) und `supabase/17_aplausos_invitados_benchmark.sql` (Applaus 🔥, Gäste mit Einladung, Benchmark-Workouts) `supabase/21_benchmark_hecho.sql` (Coach bestätigt, dass ein Benchmark wiederholt wurde) `supabase/22_fin_de_ano.sql` (28.–30.12. normale Klassen, 1.1. keine) `supabase/23_lugar_clase.sql` (Ort jeder Klasse) `supabase/24_carta_responsiva.sql` (Carta responsiva in der App ausfüllen und unterschreiben) `supabase/25_ciclo_fijo.sql` (alle Mitglieder auf denselben Zahlungszyklus 21.12.–15.1. setzen) und `supabase/26_borrar_miembro.sql` (Coach kann Mitglieder endgültig löschen) ausführen.
4. **Authentication → Sign In / Providers → Email**: **Confirm email** ausschalten und speichern. Supabase verschickt ohne eigenen Mailserver keine E-Mails an deine Mitglieder, deshalb läuft die Anmeldung ohne Bestätigungs-E-Mail.
5. **Project Settings → API Keys**: *Project URL* und den *anon public* Key in `js/config.js` eintragen. Der anon-Key darf öffentlich sein, die Daten schützen die Regeln in der Datenbank.

### 2. GitHub Pages (die Adresse der App)
1. Ein Repository `5amclub-app` anlegen und diesen Ordner hochladen.
2. **Settings → Pages → Source: Deploy from branch → main / root**.
3. Nach ein bis zwei Minuten läuft die App unter `https://emilio4044.github.io/5amClub-App/`.

### 3. Erste Schritte
1. Öffne die App, tippe auf **Soy nuevo** und lege ein Konto mit deiner Coach-E-Mail an. Du landest direkt im Coach-Bereich.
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
