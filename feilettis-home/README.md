# Feilettis Home

[App öffnen](https://bernd8741.github.io/Apps/feilettis-home/)

## Datenquellen

Ohne Tabellenlink oder gespeicherte Auswahl startet die Seite mit erfundenen Beispielen. Ein persönlicher Link mit `#sheet=…` führt zur Anmeldung. Die Schaltfläche „Google verbinden“ öffnet die Kontoauswahl. Änderungen an der lokalen Vorschau speichert der Browser. Nur hierfür stehen die JSON-Sicherung und der JSON-Import zur Verfügung.

Für die eigene Datenbank gibt es zwei Lesemodi unter „Datenquelle“.

- **Google Sheets** lädt die aktuellen Werte der eingestellten Tabelle und kann sie per „Aktualisieren“ erneut abrufen. Die öffentliche Web-Client-ID ist bereits eingetragen. Nur für eine eigene Cloud-Konfiguration die Google Sheets API aktivieren, die Google Auth Platform mit den vorgesehenen Testkonten konfigurieren und eine OAuth-Webanwendung mit dem JavaScript-Ursprung `https://bernd8741.github.io` anlegen. Nur die Web-Client-ID und den Tabellenlink in der App eintragen. Das Secret wird nie benötigt. Der Google-Berechtigungsumfang spreadsheets.readonly umfasst alle zugänglichen Tabellen. Der Code liest nur die eingestellte Datei. Nur vertrauenswürdigen Code unter demselben Web-Ursprung betreiben.
- **Excel** liest einen unveränderten XLSX-Export der Google-Datenbank lokal ein. Der Stand ist statisch. Zum Aktualisieren einen neuen Export einlesen. Die historische Vorlage von 2020 hat ein anderes Schema.

Nach dem ersten erfolgreichen Lesezugriff speichert die App Client-ID und Tabellen-ID lokal im Browser. „Verbindung vergessen“ entfernt die lokale Auswahl. Der optionale Linkparameter `#sheet=…` wählt die Tabelle für diese Sitzung aus und wird beim Laden aus der Adresszeile entfernt. Keine privaten Links in öffentlichen Dateien hinterlegen.

Zugriffstoken, eingelesene Daten sowie Änderungen an Gewichten, Bewertungen und Checklisten bleiben in diesen beiden Ansichten nur im Arbeitsspeicher. Für dauerhafte Änderungen die Tabelle bearbeiten. „Trennen“ verwirft die Ansicht und kehrt zur lokalen Vorschau zurück.

## Aufbau

- index.html und styles.css enthalten Layout und Dialoge.
- app.js zeigt die Übersicht, den Vergleich und die Detailseiten.
- sheets.js übernimmt Anmeldung und Lesezugriff.
- workbook.js liest die XML-Tabellen eines XLSX-Exports im Browser.
- model.js ordnet die Datensätze anhand der fachlichen IDs zu. Die Referenz wird mit dem letzten verfügbaren Index derselben Reihe auf Basis des Vertragsmonats umgerechnet. Das ist ein Kaufkraftvergleich. Die App schätzt keinen Marktwert.

Keine echten Objektdaten, Originalfotos, Belege oder Zugangsdaten ins öffentliche Repository übernehmen.
