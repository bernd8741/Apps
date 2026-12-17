# Feilettis Home

Interaktive Vorschau mit Design an die Broschürenfamilie angelehnt. GitHub enthält ausschließlich generischen Code und erfundene Demodaten.

## Google Sheets verbinden

1. In der Google Cloud Console ein Projekt wählen, Google Sheets API aktivieren und die OAuth-Zustimmungsseite konfigurieren.
2. Einen OAuth-Client vom Typ Webanwendung anlegen. Als autorisierten JavaScript-Ursprung `https://bernd8741.github.io` eintragen. Im Testmodus die vorgesehenen Google-Konten als Testnutzer hinzufügen.
3. In der App auf „Einrichten“ klicken und die Web-Client-ID sowie die URL der privaten Immobiliendatenbank eingeben. Kein Client-Secret verwenden.
4. „Google verbinden“ wählen und den Lesezugriff freigeben. Die App lädt die Tabellen über die Google Sheets API. Die Freigabe erlaubt lesenden Zugriff auf die für das Konto zugänglichen Tabellen. Die App fragt nur die eingestellte Tabelle ab.

Konfiguration bleibt im lokalen Browser. Tokens und geladene Daten bleiben im Arbeitsspeicher. Nach Ablauf erneut anmelden. Änderungen in der verbundenen Vorschau werden nicht in Google Sheets gespeichert und gehen beim Aktualisieren verloren. Eine Schreibanbindung ist noch nicht enthalten.

## Dateien
- index.html – Einstieg und Dialoge
- styles.css – Gestaltung
- app.js – Ansichten, Vergleich und lokale Demodaten
- sheets.js – Google-Anmeldung, Tabellenabruf und Zuordnung

Keine persönlichen Daten oder Zugangsdaten in dieses öffentliche Repository einchecken.
