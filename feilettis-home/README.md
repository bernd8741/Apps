# Feilettis Home

[App öffnen](https://bernd8741.github.io/Apps/feilettis-home/)

## Datenquellen

Ohne Tabellenlink oder gespeicherte Auswahl startet die Seite mit erfundenen Beispielen. Ein persönlicher Link mit `#sheet=…` führt zur Anmeldung. Die Schaltfläche „Google verbinden“ öffnet die Kontoauswahl. Änderungen an der lokalen Vorschau speichert der Browser. Nur hierfür stehen die JSON-Sicherung und der JSON-Import zur Verfügung.

Für die eigene Datenbank gibt es zwei Lesemodi unter „Datenquelle“.

- **Google Sheets** lädt die aktuellen Werte der eingestellten Tabelle und kann sie per „Aktualisieren“ erneut abrufen. Die öffentliche Web-Client-ID ist bereits eingetragen. Nur für eine eigene Cloud-Konfiguration die Google Sheets API aktivieren, die Google Auth Platform mit den vorgesehenen Testkonten konfigurieren und eine OAuth-Webanwendung mit dem JavaScript-Ursprung `https://bernd8741.github.io` anlegen. Nur die Web-Client-ID und den Tabellenlink in der App eintragen. Das Secret wird nie benötigt. Der Google-Berechtigungsumfang spreadsheets.readonly umfasst alle zugänglichen Tabellen. Der Code liest nur die eingestellte Datei. Nur vertrauenswürdigen Code unter demselben Web-Ursprung betreiben.
- **Excel** liest einen unveränderten XLSX-Export der Google-Datenbank lokal ein. Der Stand ist statisch. Zum Aktualisieren einen neuen Export einlesen. Die historische Vorlage von 2020 hat ein anderes Schema.

Nach dem ersten erfolgreichen Lesezugriff speichert die App Client-ID und Tabellen-ID lokal im Browser. „Verbindung vergessen“ entfernt die lokale Auswahl. Der optionale Linkparameter `#sheet=…` wählt die Tabelle für diese Sitzung aus und wird beim Laden aus der Adresszeile entfernt. Keine privaten Links in öffentlichen Dateien hinterlegen.

## Schnellstart auf privaten Geräten

Der Schnellstart ist standardmäßig ausgeschaltet. Auf der Anmeldeseite oder in der verbundenen Ansicht kann man ihn aktivieren. Dann speichert die App die letzte erfolgreich geladene Ansicht mit Bildern, Preisen, Bewertungen und Links im lokalen Browserspeicher. Wer Zugriff auf dieses Browserprofil hat, kann sie ohne Anmeldung öffnen. Auch andere Skripte desselben Web-Ursprungs können auf diesen Speicher zugreifen. Kopien, die älter als 30 Tage sind, werden beim nächsten Einlesen verworfen. „Trennen“, „Verbindung vergessen“ und das Entfernen des Häkchens löschen die Kopie. Ein Abmelden bei Google löscht diese lokale Ansicht nicht.

Der schnelle Einstieg zeigt das Abrufdatum. Eine noch laufende Sitzung kann die Tabelle frisch abrufen. Der Browser kann den Hintergrundprozess jederzeit beenden. Google-Zugriffstoken bleiben im Arbeitsspeicher. Einen dauerhaften Refresh-Token gibt es hier nicht. Bei beendetem Zugriff zum Abruf „Google verbinden“ wählen. Unter „Datenquelle“ kann man das Konto gezielt auswählen.

Die aktive Seite prüft bei Rückkehr nach einer Minute und im Vordergrund alle fünf Minuten auf aktuelle Werte. Lokale Bewertungsentwürfe und Checklisten pausieren die automatische Aktualisierung. Sie bleiben nur bis zum Neuladen, manuellen Aktualisieren oder Trennen erhalten. Für dauerhafte Änderungen die Tabelle bearbeiten. Excel-Dateien und Beispieldaten verwenden den Schnellstart nicht.

## Aufbau

- index.html und styles.css enthalten Layout und Dialoge.
- app.js zeigt die Übersicht, den Vergleich und die Detailseiten.
- sheets.js übernimmt Anmeldung, Ansicht und Aktualisierung.
- session.js liest die festgelegten Tabellenblätter und unterstützt die kurzzeitige Wiederaufnahme innerhalb des App-Verzeichnisses.
- workbook.js liest die XML-Tabellen eines XLSX-Exports im Browser.
- model.js ordnet die Datensätze anhand der fachlichen IDs zu. Die Referenz wird mit dem letzten verfügbaren Index derselben Reihe auf Basis des Vertragsmonats umgerechnet. Das ist ein Kaufkraftvergleich. Die App schätzt keinen Marktwert.

Keine echten Objektdaten, Originalfotos, Belege oder Zugangsdaten ins öffentliche Repository übernehmen.

## Objektwechsel, Merkliste und Vergleich

In den Details wechseln Pfeile und Ortsauswahl das Objekt und behalten den gewählten Bereich bei. Ein Herz merkt das Objekt vor. Die Merkliste wird nur mit aktivem Schnellstart in diesem Browserprofil für die ausgewählte Datenbank gespeichert. Die Vergleichsauswahl ist davon unabhängig. Zwei bis vier Objekte lassen sich nach Bereichen oder ausschließlich nach Unterschieden vergleichen. Der ausgewiesene Abstand zum Indexwert bezieht sich auf den Kaufpreis ohne Nebenkosten.

## Private Bilder

Das optionale Tabellenblatt „Objektbilder“ enthält pro Vorschau eine Zeile. Die Anwendung lädt die Bilder über dieselbe private Sheets-Leseberechtigung. Sie durchsucht keine Drive-Ordner. Originale bleiben im privaten Objektordner. Die Original-Links werden nur beim Öffnen der Quelle aufgerufen. Personen mit Tabellenzugriff sehen die Vorschauen auch ohne Zugriff auf die Originaldatei. Bei aktivem Schnellstart gehören die Bilder zur lokalen Kopie, soweit der Speicher reicht.

Für neue Immobilien beim Einpflegen immer nach passenden Bildern im zugehörigen Objektordner, Besichtigungsbericht oder Exposé suchen. Aussagekräftige Außenansicht vor Detailfoto wählen, keine fremden Wohnungen zuordnen. Visualisierungen und historische Aufnahmen als solche benennen. Wenn kein passendes Bild vorhanden ist, bleibt eine gekennzeichnete Illustration.

- A bis F enthalten Bild_ID, Objekt_ID, Reihenfolge, Motiv, Bildtitel, Original_Link. Eine eindeutige Bild-ID verwenden und die Objekt-ID exakt aus Objekte übernehmen. Kleinste Reihenfolge zuerst, 1 für das Titelbild. Bei fehlender Reihenfolge bevorzugt die App Außenansichten und Fassaden.
- G und H enthalten WebP_1 und WebP_2 als ausgeblendete Textspalten. Für eine Kopie ohne Metadaten das Bild in WebP komprimieren, höchstens 960 Pixel Kantenlänge und 69.000 Bytes. Base64 ohne Präfix und Zeilenumbrüche nach 46.000 Zeichen aufteilen. Bei kürzeren Werten H leer lassen. Beim Sortieren immer ganze Zeilen verschieben.
- Nach dem Hinzufügen Zuordnung und Vorschau prüfen. Ältere Tabellen ohne Bildblatt funktionieren weiterhin. Zugriffsrechte der Originale und der Datenbank bleiben privat.
