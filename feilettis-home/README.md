# Feilettis Home

[App öffnen](https://bernd8741.github.io/Apps/feilettis-home/)

## Datenquellen

Ohne Tabellenlink oder gespeicherte Auswahl startet die Seite mit erfundenen Beispielen. Ein persönlicher Link mit `#sheet=…` führt zur Anmeldung. Die Schaltfläche „Google verbinden“ öffnet die Kontoauswahl. Änderungen an der lokalen Vorschau speichert der Browser. Nur hierfür stehen die JSON-Sicherung und der JSON-Import zur Verfügung.

Für die eigene Datenbank gibt es zwei Lesemodi unter „Datenquelle“.

- **Google Sheets** lädt die aktuellen Werte der eingestellten Tabelle und kann sie per „Aktualisieren“ erneut abrufen. Die öffentliche Web-Client-ID ist bereits eingetragen. Nur für eine eigene Cloud-Konfiguration die Google Sheets API aktivieren, die Google Auth Platform mit den vorgesehenen Testkonten konfigurieren und eine OAuth-Webanwendung mit dem JavaScript-Ursprung `https://bernd8741.github.io` anlegen. Nur die Web-Client-ID und den Tabellenlink in der App eintragen. Das Secret wird nie benötigt. Der Google-Berechtigungsumfang spreadsheets.readonly umfasst alle zugänglichen Tabellen. Der Code liest nur die eingestellte Datei. Nur vertrauenswürdigen Code unter demselben Web-Ursprung betreiben.
- **Excel** liest einen unveränderten XLSX-Export der Google-Datenbank lokal ein. Der Stand ist statisch. Zum Aktualisieren einen neuen Export einlesen. Die historische Vorlage von 2020 hat ein anderes Schema.

Nach dem ersten erfolgreichen Lesezugriff speichert die App Client-ID und Tabellen-ID lokal im Browser. „Verbindung vergessen“ entfernt die lokale Auswahl. Der optionale Linkparameter `#sheet=…` wählt die Tabelle für diese Sitzung aus und wird beim Laden aus der Adresszeile entfernt. Keine privaten Links in öffentlichen Dateien hinterlegen.

## Schnellstart auf privaten Geräten

Der Schnellstart ist standardmäßig ausgeschaltet. Auf der Anmeldeseite oder in der verbundenen Ansicht kann man ihn aktivieren. Dann speichert die App die letzte erfolgreich geladene Ansicht mit Bildern, Plänen, Kontaktdaten, Verlauf, Preisen, Bewertungen und Links im lokalen Browserspeicher. Wer Zugriff auf dieses Browserprofil hat, kann sie ohne Anmeldung öffnen. Auch andere Skripte desselben Web-Ursprungs können auf diesen Speicher zugreifen. Kopien, die älter als 30 Tage sind, werden beim nächsten Einlesen verworfen. „Trennen“, „Verbindung vergessen“ und das Entfernen des Häkchens löschen die Kopie. Ein Abmelden bei Google löscht diese lokale Ansicht nicht.

Der schnelle Einstieg zeigt das Abrufdatum. Eine noch laufende Sitzung kann die Tabelle frisch abrufen. Der Browser kann den Hintergrundprozess jederzeit beenden. Google-Zugriffstoken bleiben im Arbeitsspeicher. Einen dauerhaften Refresh-Token gibt es hier nicht. Bei beendetem Zugriff zum Abruf „Google verbinden“ wählen. Unter „Datenquelle“ kann man das Konto gezielt auswählen.

Die aktive Seite prüft bei Rückkehr nach einer Minute und im Vordergrund alle fünf Minuten auf aktuelle Werte. In der Google-Ansicht und im Schnellstart bleiben unbestätigte Häkchen als Entwurf im Browser erhalten. „Verbindung vergessen“ entfernt auch diese lokalen Häkchen. In der Excel-Vorschau gelten sie nur in der laufenden Sitzung. Excel-Dateien und Beispieldaten verwenden den Schnellstart nicht.

## Aufbau

- index.html und styles.css enthalten Layout und Dialoge.
- app.js zeigt die Übersicht, die Detailseiten und die zentralen Rating-Einstellungen. compare.js zeigt den Vergleich.
- ratings.js speichert persönliche Änderungen im Browser und bietet einen optionalen Google-Abgleich.
- sheets.js übernimmt Anmeldung, Ansicht und Aktualisierung.
- session.js liest die festgelegten Tabellenblätter und unterstützt die kurzzeitige Wiederaufnahme innerhalb des App-Verzeichnisses.
- workbook.js liest die XML-Tabellen eines XLSX-Exports im Browser.
- model.js ordnet die Datensätze anhand der fachlichen IDs zu. Die Referenz wird mit dem letzten verfügbaren Index derselben Reihe auf Basis des Vertragsmonats umgerechnet. Das ist ein Kaufkraftvergleich. Die App schätzt keinen Marktwert.

Keine echten Objektdaten, Originalfotos, Belege oder Zugangsdaten ins öffentliche Repository übernehmen.

## Objektwechsel, Merkliste und Vergleich

In den Details wechseln Pfeile und Ortsauswahl das Objekt und behalten den gewählten Bereich bei. Ein Herz merkt das Objekt vor. Die Merkliste wird nur mit aktivem Schnellstart in diesem Browserprofil für die ausgewählte Datenbank gespeichert. Die Vergleichsauswahl ist davon unabhängig. Beim Einstieg sind bis zu zwei aktive Immobilien ausgewählt, bevorzugt aus der engeren Auswahl. Bei weniger als zwei kommt die Referenz hinzu. Ein Wechsel zwischen Übersicht, Detail und Vergleich behält Auswahl und Reihenfolge bei. Im Vergleich können bis zu vier Kaufobjekte und zusätzlich die Referenz gewählt werden. „Auswahl“ erlaubt Sortieren und Zurücksetzen, „Wechseln“ tauscht einzelne Spalten aus. In der schmalen Ansicht zeigen Wischen oder Pfeile weitere Spalten. Vollbild blendet die App-Navigation aus. Kompakt zeigt die Kernwerte, Detail alle verfügbaren Kriterien und Unterschiede nur abweichende Zeilen. Der gemeinsame Wert mittelt beide persönlichen Ratings zu gleichen Teilen, sobald beide vorhanden sind. Farben kennzeichnen bei geeigneten Kriterien den besten und ab 15 % Abstand den ungünstigsten Einzelwert im gesamten Vergleich. Die eigene Vergleichsseite scrollt als Ganzes. Beim Kaufpreis je Wohn-m² gilt die reine Wohnfläche, direkt darunter steht der bereinigte Betrag je gewichtetem m².

## Private Bilder

Das optionale Tabellenblatt „Objektbilder“ enthält pro Vorschau eine Zeile. Die Anwendung lädt die Bilder über dieselbe private Sheets-Leseberechtigung. Sie durchsucht keine Drive-Ordner. Originale bleiben im privaten Objektordner. Die Original-Links werden nur beim Öffnen der Quelle aufgerufen. Personen mit Tabellenzugriff sehen die Vorschauen auch ohne Zugriff auf die Originaldatei. Bei aktivem Schnellstart gehören die Bilder zur lokalen Kopie, soweit der Speicher reicht.

Für neue Immobilien beim Einpflegen immer nach passenden Bildern im zugehörigen Objektordner, Besichtigungsbericht oder Exposé suchen. Aussagekräftige Außenansicht vor Detailfoto wählen, keine fremden Wohnungen zuordnen. Visualisierungen und historische Aufnahmen als solche benennen. Wenn kein passendes Bild vorhanden ist, bleibt eine gekennzeichnete Illustration.

- A bis F enthalten Bild_ID, Objekt_ID, Reihenfolge, Motiv, Bildtitel, Original_Link. Eine eindeutige Bild-ID verwenden und die Objekt-ID exakt aus Objekte übernehmen. Kleinste Reihenfolge zuerst, 1 für das Titelbild. Bei fehlender Reihenfolge bevorzugt die App Außenansichten und Fassaden.
- G und H enthalten WebP_1 und WebP_2 als ausgeblendete Textspalten. Für eine Kopie ohne Metadaten das Bild in WebP komprimieren, höchstens 960 Pixel Kantenlänge und 69.000 Bytes. Base64 ohne Präfix und Zeilenumbrüche nach 46.000 Zeichen aufteilen. Bei kürzeren Werten H leer lassen. Beim Sortieren immer ganze Zeilen verschieben.
- Nach dem Hinzufügen Zuordnung und Vorschau prüfen. Ältere Tabellen ohne Bildblatt funktionieren weiterhin. Zugriffsrechte der Originale und der Datenbank bleiben privat.

## Persönliche Regler

In der Google-Ansicht und im Schnellstart speichert die App jede Wertung sofort pro Tabelle, Profil, Kategorie und Immobilie im Browser. Gewichte gelten für das jeweilige Profil über alle Immobilien hinweg. Auch das Zurücksetzen mit × bleibt erhalten. Eigene Werte überlagern die gelesenen Werte beim nächsten Öffnen. Das funktioniert unabhängig vom Schnellstart. „Trennen“ behält diese Änderungen. „Verbindung vergessen“ und das Löschen der Websitedaten entfernen sie. Nur auf privaten Browserprofilen nutzen.

Die Gewichtung pro Profil steht zentral unter „Einstellungen“ → „Rating“. Die App berechnet die Anteile aus den Gewichten und verwendet für den Punkteschnitt nur bewertete Kategorien. Auf der Objektseite stehen nur die persönlichen Wertungen von 1 bis 10.

Unter „Einstellungen“ → „Rating“ → „Speicherort und Google-Abgleich“ kann man für die laufende Sitzung die Synchronisierung aktivieren. Der zusätzliche OAuth-Bereich `spreadsheets` erlaubt die Bearbeitung aller zugänglichen Tabellen. Die App schreibt ausschließlich in die ausgewählte Datei und hält die gesonderte Schreibberechtigung nur im Arbeitsspeicher der Seite. Der Abgleich überträgt ausstehende und neue Änderungen beider Profile nach kurzer Eingabepause. Nach Ablauf oder Neuladen bleibt die lokale Speicherung aktiv.

Vor dem Schreiben prüft die App die beiden Tabellenblätter, die eindeutige Zuordnung und den bisherigen Wert. Abweichungen bleiben lokal. Gleichzeitige Änderungen zwischen Prüfung und Schreiben sind möglich. „Tabellenstand übernehmen“ verwirft nach Bestätigung alle ausstehenden Änderungen beider Profile. Die App ändert in vorhandenen Zeilen nur die Wertung bzw. das persönliche Gewicht (Spalte E, Gewichte als Bruchteil). Neue Wertungen werden mit eigener ID angehängt. Beim Zurücksetzen wird nur der Wert geleert.

## Besichtigungen

„Kontakt & Termine“ enthält die Besichtigung und liest die Einträge der Immobilie anhand der Objekt_ID. Pro Termin im Blatt „Besichtigungen“ eine eindeutige Termin_ID verwenden. Die App bevorzugt den nächsten zu bearbeitenden Termin vor früheren Berichten. Pro Objekt erscheinen alle verknüpften Berichte auch unter „Quellen“.

- Vor dem Termin im Feld „Prüfpunkte“ (I) konkrete Aufgaben eintragen, eine pro Zeile. „Kurztitel · Aufgabe“ zeigt eine eigene Überschrift. Ohne eigene Liste leitet die App Vorschläge aus offenen Fragen, Minuspunkten, Flächen und Zimmern ab.
- Nach dem Termin den HTTPS-Link zum fertigen Besichtigungsbericht in „Bericht_Link“ (J) hinterlegen und den Terminstatus aktualisieren. Die App erkennt außerdem Besichtigungsberichte und Besichtigungsprotokolle aus dem Blatt „Quellen“ anhand von Titel oder Quellentyp. Vorbereitungsunterlagen sind kein Abschlussbericht.
- „Besichtigungschecks“ enthält in A bis G Check_ID, Objekt_ID, Prüfpunkt_ID, Erledigt (Wahrheitswert), Einheit, Zeitpunkt_UTC und Vorgänger_ID. Die Prüfpunkt_ID leitet sich aus Objekt, Termin und Prüftext ab. Geänderte Fragen gelten als neue Punkte.
- Unter „Kontakt & Termine“ zeigt die Besichtigung nur den Entwurf des aktuellen Objekts. Sobald die App Schreibzugriff erhält, prüft sie offene Besichtigungschecks aller Objekte dieser Tabelle und synchronisiert sie automatisch. Danach werden Änderungen während der Freigabe automatisch angehängt. Die geöffnete Liste gleicht sich im Vordergrund alle 30 Sekunden ab. Beide Google-Konten brauchen Tabellenzugriff und gegebenenfalls OAuth-Testzugang. Alte lokale Häkchen lassen sich auf Wunsch für bisher unbearbeitete Punkte übernehmen.
- Die Links bleiben in der privaten Datenbank. Die Berechtigungen der Dokumente gelten unverändert.

## App-Symbol

Das Vektorzeichen in fh.svg ist im Kopfbereich und als Favicon eingebunden. site.webmanifest, die PNG-Symbole und das Apple-Touch-Icon verwenden dieselbe Form. Die Startadresse enthält keine private Tabellen-ID.

## Überblick, Grundrisse und Kontaktverlauf

Die vier zusätzlichen Blätter werden über die Objekt_ID zugeordnet. Beim Einpflegen neuer Objekte und bei jeder abgeschlossenen Auswertung die zugehörigen Einträge in der privaten Tabelle ergänzen. Der Browser liest weder Postfächer noch die ChatGPT-Bibliothek aus.

- „Kaufprüfung“ enthält pro Objekt und Modul eine Prüfung_ID, das Modul mit Nummer, Prüfdatum (JJJJ-MM-TT), Einordnung, Kurzfazit und Prüfbericht_Link. Im Überblick steht unter dem Objektnamen nur der neueste verlinkte Gesamtbericht (Modul 10, Gesamtbericht oder Gesamtbewertung). Einzelmodule bleiben in der Tabelle. Ohne gültigen HTTPS-Link zum Gesamtbericht entfällt die Schaltfläche. Bei gleicher Datumsangabe gilt die letzte Zeile. Teilprüfungen einzeln kennzeichnen und den Link nur zum tatsächlich geprüften Bericht setzen. Originalberichte erfordern eine eigene Zugriffsberechtigung. Persönliche Bewertungen bleiben getrennt.
- „Grundrisse“ enthält pro Ebene eine Grundriss_ID, Objekt_ID, Reihenfolge, Ebene, Planstand, Original_Link und vier ausgeblendete JPEG-Spalten. Nur Originalpläne der richtigen Einheit aus dem Exposé oder den Vertragsunterlagen verwenden. Als korrekt ausgerichtete JPEG-Vorschau ohne Metadaten exportieren und den Base64-Inhalt in bis zu vier Teile mit je maximal 46.000 Zeichen aufteilen. Bei fehlender Vorschau bleibt der Dokumentlink sichtbar.
- „Kontakte“ enthält die Kontakt_ID, Objekt_ID, Kontaktname, Firma, Rolle, Telefon und E-Mail. Mehrere Kontakte pro Objekt sind möglich. Die optionale Kontaktkarte ist nur für die Tabellenansicht.
- „Kontaktverlauf“ enthält je Vorgang eine Verlauf_ID, Objekt_ID, Datum (JJJJ-MM-TT), Uhrzeit (HH:MM), Kanal, Richtung, Kurztext, Kontaktstatus, Nächster Schritt, Quelle_Link und Kontakt_ID. Bei weitergeleiteten E-Mails den Zeitpunkt der ursprünglichen Nachricht nehmen. Keine vollständigen Mailtexte übernehmen. Die App fügt Besichtigungen aus dem Terminblatt hinzu.
- „+ Eintrag“ nutzt die gemeinsame Google-Schreibfreigabe. Die App prüft die Spalten und hängt nur einen Datensatz im gewählten Kontaktverlauf an. Die Freigabe umfasst alle zugänglichen Tabellen. Keine Nachricht wird versendet. Der Kontaktstatus ändert weder Kaufentscheidung noch Besichtigungstermine.


## Kaufkosten · Version 11

Bei jedem Objekt mit Preisangaben in Kurzbewertung, Broschüre, Vergleich und Kostenmodul zuerst den Inseratspreis und direkt darunter „All-in beim Kauf“ in Euro zeigen. Die Summe als Schätzung, Teilrechnung oder abgerechneten Betrag kennzeichnen. Bei einem Abschluss den Vertragspreis als Basis angeben und das Inserat zum Vergleich erhalten.

Pflichtzukäufe genau einmal berücksichtigen. Grunderwerbsteuer, Grundbuch für Eigentum, Eingabe, Käuferprovision inkl. USt., Vertrag mit Notar oder Anwalt, Treuhand, Beglaubigung und sonstige Auslagen einzeln prüfen. Aktuelle amtliche Regeln, Bemessungsgrundlage, Befreiungen und Datum belegen. Vorrang haben konkrete Bruttobeträge und belegte Nullkosten. Keine Pauschalen auf bereits enthaltene Leistungen aufschlagen.

Bei einem üblichen österreichischen Kauf als vorläufige Annahme mit der App abgleichen. Stand 20.12.2026 gelten im Modell 3,5 % Grunderwerbsteuer, 1,1 % Eigentumseintragung, 85 € je Eingabe und bei unklarer Vermittlung der zulässige Provisionshöchstsatz inkl. USt. Für Vertrag, Treuhand und Beglaubigung zusammen 2 % brutto als Planwert ansetzen, kein Fixhonorar. Quelle und Aktualitätsprüfung unter https://www.oesterreich.gv.at/de/themen/bauen_und_wohnen/wohnen/8/Seite.210150

Optionale Zukäufe mit Preisfolge zeigen. Finanzierung und Sofortinvestitionen bleiben außerhalb der Kauf- und Vergleichsrechnung. Offene Posten benennen. Historische Käufe nach den damaligen Unterlagen als Teilrechnung behandeln, wenn die Abrechnung fehlt.

### Datenpflege

Im Blatt „Preise & Kosten“ je Objekt in EUR mit ISO-Datum, Quelle und Datenstatus ergänzen. Die App verwendet den jüngsten passenden Eintrag. Neue Preisstände als neue Zeile mit eigener Eintrag_ID führen. Mit jeder Preisänderung die Gültigkeit aller Beträge prüfen.

- Basis sind „Inseratspreis“ oder „Kaufpreis“, vorrangig „Vertraglicher Kaufpreis“, plus „Pflichtzukäufe gesamt“, soweit noch nicht enthalten. Separate Extras heißen „Option · Bezeichnung“. Bei einer Pflicht die entsprechende Option entfernen oder historisieren. Das Extraszenario wird nur bei unveränderten Standardsätzen berechnet.
- „Erwerbsnebenkosten gesamt“ hat Vorrang vor „Erwerbskosten – Teilrechnung“. Beide enthalten ausschließlich Kaufnebenkosten. Einzelposten werden nie zusätzlich auf eine Gesamtsumme addiert. Ist kein Gesamtbetrag hinterlegt, setzen bei Angeboten folgende Zeilen die Annahmen außer Kraft: „Grunderwerbsteuer“, „Grundbuch Eigentum“, „Eingabengebühr“, „Maklerprovision“, „Vertrag & Treuhand“, „Beglaubigung“ und „Sonstige Erwerbskosten gesamt“. Bei separat vereinbarten Auslagen nur überschneidungsfreie Beträge eintragen. 0 bedeutet bestätigt kostenfrei. „Maklerprovision – Rechenwert“ ist eine Schätzung zum Datum des Angebots.
- Monatliche Vorschreibung getrennt anzeigen. Historische Finanzierungs- und Investitionsdaten bleiben im Datenbestand.

### Preisänderungen und Verlauf · Version 12

- Preisstände im Format JJJJ-MM-TT, bei mehreren Preisänderungen am selben Tag die jüngste unten ergänzen. Ältere als Schätzung, Annahme, Rechenwert, Planwert, Hochrechnung oder vorläufig gekennzeichnete Kaufnebenkosten werden bei neuen Angeboten neu kalkuliert. Die Originalzeilen bleiben erhalten. Belegte Beträge einschließlich 0 € behalten Vorrang. Preisabhängige Festbeträge und Pflichtzukäufe mit jeder Preisänderung fachlich prüfen. Historische Abrechnungen bleiben unverändert.
- Solange keine ausdrückliche Maklerprovision hinterlegt ist, zeigt „Kosten“ zusätzlich das Vergleichsszenario ohne Provision. Der Hauptbetrag bleibt inklusive der geschätzten Provision.
- Kontaktverlauf mit „In Google Sheets speichern“ bestätigen. Die App prüft die komplette zurückgegebene Zeile und liest bei unvollständiger Bestätigung erneut. Bei einem Verbindungsabbruch im selben Formular erneut versuchen. Die Kennung bleibt bis zum Schließen des Formulars erhalten. Bei einer abweichenden bereits gespeicherten Fassung die Notiz sichern und die Ansicht aktualisieren.

### Version 15 · Objektstatus und vergleichbare Preise

- In der Übersicht steht je Objekt der jüngste verlinkte Gesamtbericht. Die einzelnen Unterlagen bleiben in den Quellen.
- Vier Objektstatus stehen zur Wahl. „Offen“ und „Engere Auswahl“ erscheinen oben, „Abgesagt“ und „Nicht mehr verfügbar“ abgesetzt am Ende. Die feste Referenz steht vor den Angeboten. Frühere Statusbezeichnungen werden beim Lesen zugeordnet.
- In der verbundenen App speichert die Auswahl im Statusfeld eine interne Zeile im Kontaktverlauf. Der letzte angehängte gültige Eintrag mit Kanal „Objektstatus“ und Richtung „Intern“ hat Vorrang vor dem Ausgangsstatus in „Objekte“. Die Reihenfolge dieser Zeilen beibehalten. Änderungen desselben Objekts seit dem Laden werden vor dem Anhängen geprüft. Gleichzeitige Schreibvorgänge nach der Prüfung können sich überschneiden. Der Kontaktstatus wird getrennt ermittelt.
- Bereinigter Betrag = All-in beim Kauf − Zeitwerte der enthaltenen Extras. Optionale Zukäufe erhöhen den Szenariopreis. Ihr voller Betrag wird als Zeitwert gegengerechnet, geschätzte anteilige Nebenkosten bleiben. Diese werden im Verhältnis der ausgewiesenen Positionen für Steuer, Grundbuch, Makler und Vertrag zur Kaufbasis geschätzt. Jede Ausgabe nur einmal ansetzen. Die Referenz verwendet den VPI-Faktor für den gesamten historischen Vergleichsbetrag.
- Vergleichsfläche = Wohnfläche plus gewichtete Außenflächen. Modellannahmen unter Einstellungen → Rating für die gesamte Datenbank ändern. Vorgabe für überdachte und offene Terrasse 50 und 35 %, Balkon 30 %, Garten abschnittsweise 10, 5 und 2 % bis 100, bis 300 und darüber. „Excel 2020“ überträgt den damaligen Balkonfaktor von 50 % auch auf Terrassen und setzt 25 % für den gesamten Garten an. Die Faktoren sind persönliche Annahmen. Bezirkswerte beziehen sich nur auf den Kaufpreis pro Wohnquadratmeter. Der Zielpreis beeinflusst persönliche Bewertungen erst nach ausdrücklicher Übernahme.
- Google-Vorgaben für Außenflächen in „Angaben“ mit „Terrasse“ inklusive „Terrasse überdacht“, „Balkon“ und „Gartenanteil“. In „Preise & Kosten“ stehen positive Eurobeträge mit Art „Vergleich · Küche“, „Vergleich · Badezimmer“, „Vergleich · Parken“, „Vergleich · Sauna“, „Vergleich · Photovoltaik“, „Vergleich · Sonstiges“, oder „Vergleich · Bezirkspreis“ (€/m² Wohnfläche). Nur bestätigte oder ausdrücklich als Schätzung dokumentierte Werte verwenden.

### Version 19 · Gemeinsamer Preisvergleich

Beide Profile lesen dieselben Flächen, Faktoren, Zeitwerte, Optionen, Prüfvermerke, Bezirkswerte und Zielpreise. Die Freigabe der privaten Google-Tabelle bestimmt, wer diese Daten lesen und bearbeiten kann. Das öffentliche Repository enthält keine dieser persönlichen Eingaben.

- Leserechte genügen für die Anzeige. Eine gemeinsame Änderung löst die Schreibfreigabe aus. Kosten, Checklisten, Status und bestätigte Kontakteinträge werden bis zur Bestätigung durch Google lokal vorgemerkt. Nach Ablauf der Freigabe auf „Google erneut freigeben“ tippen. Vor dem Löschen von Browserdaten alle offenen Änderungen prüfen.
- Nach einer Eingabepause speichert die App die geänderten Felder automatisch. Während der Übertragung, bei fehlender Verbindung und bei Konflikten zeigt sie den aktuellen Stand. Die aktive App prüft die Preisannahmen alle 30 Sekunden und bei Rückkehr zum Tab. „Aktualisieren“ liest die gesamte Datenbank neu. Die letzte Schnellstartkopie kann offline veraltet sein.
- Die App ergänzt im Blatt „Preisvergleich“ Zeilen mit Vergleich_ID, Bereich, Feld, Wert, Einheit, Zeitpunkt_UTC und Vorgänger_ID in A bis G. Bereich „Alle“ gilt global, sonst die Objekt-ID. Die Reihenfolge beibehalten. Jede Änderung verweist auf die vorige gültige Zeile desselben Felds oder auf „–“ beim ersten Eintrag. Bei gleichzeitigen Änderungen desselben Felds gilt die erste gültige Nachfolgezeile. Ein anderer Wert wird gemeldet. Die App prüft den Stand nach dem Schreiben.
- Gemeinsame Angaben haben Vorrang vor den Originalwerten. Ein leeres Eingabefeld setzt die Angabe mit „Standard“ auf ihren Ausgangswert zurück. Leere Zusatzwerte zählen vorläufig als 0. Die lokale Excel-Vorschau und die Demo bleiben getrennt.
- Frühere lokale Szenarien aus Version 15 können nach der Schreibfreigabe mit „Frühere lokale Angaben übernehmen“ in noch unbearbeitete Felder übernommen werden. Ohne Bestätigung bleiben sie unberücksichtigt. Ausstehende Eingaben bleiben bis zur Bestätigung oder zum Verwerfen als Entwurf im Browser. „Verbindung vergessen“ entfernt auch diese lokalen Entwürfe.


Flächen sind schreibgeschützt. Die App zeigt Originalfläche und gewichtete Fläche zeilenweise nebeneinander. Frühere manuelle Flächen, fehlende Ausstattung und Sofortinvestitionen werden ignoriert.

Fehlt ein Zeitwert, setzt die App bei ausdrücklich enthaltener Einbauküche und bei dokumentierter Anzahl von Badezimmern grobe Vergleichswerte an. Anschlüsse allein genügen nicht. Als Schätzung markierte Werte können beide Profile bei gemeinsamer Bearbeitung ändern. Sie mindern nur den Vergleichsbetrag. Der Kaufpreis und das All-in bleiben unverändert.

Eurobeträge der Ausstattung akzeptieren die Schreibweisen 10000, 10.000 und 10.000,50. Die Anzeige formatiert den Betrag beim Verlassen des Felds.

„Vergleichswerte neu laden“ behält lokale Entwürfe bei und aktualisiert die gemeinsamen Annahmen auch bei einem unvollständigen Schnellstart. Bei abgelaufener Sitzung kann man die Google-Freigabe direkt unter „Ausstattung anpassen“ erneuern. Die Hauptaktion „Aktualisieren“ liest außerdem die Objekt- und Marktdaten neu.

### Regionale Angebotsspanne

Das optionale Blatt „Angebotsvergleich“ enthält in A bis G die Felder Markt_ID, Ort/Gemeinde, Segment, Wohnfläche_m2, Angebot_EUR, Abruf (Text im Format JJJJ-MM-TT) und Original_Link. Eine Zeile je Vergleichsangebot. Ort/Gemeinde entspricht genau dem Objekt, Segment ist Wohnung oder Haus. Für einen neuen Stand alle Angebote eines Orts und Segments mit demselben Abrufdatum ergänzen. Für jede Stichprobe fremde, vergleichbare Angebote auswählen, eigene Inserate und Dubletten ausschließen. Neue Stichproben verlinken auf das konkrete Inserat. Der Suchagent soll pro Lauf die Referenz und aktive Orte und Segmente prüfen, Quellenlücken protokollieren und vollständige Stichproben ergänzen.

Die Skala zeigt Minimum und Maximum aus mindestens drei unterschiedlichen Angeboten des jüngsten vollständigen Stands. Bei Lücken bleibt der letzte brauchbare Stand sichtbar. Ab einem Alter von zwei Wochen erscheint ein Hinweis. Die Markierung verwendet den Inseratspreis, ersatzweise den Kaufpreis, je reiner Wohnfläche. Bei der Referenz wird der historische Kaufpreis per VPI hochgerechnet. Preise außerhalb der Spanne sind beschriftet. Der Datenstand ist eine Stichprobe, keine automatische Live-Abfrage oder Verkehrswertermittlung.

## Schreibfreigabe in Version 32

Die App fragt beim Verbinden zunächst Lesezugriff an. Bei einer Bearbeitung teilen sich Suchagent, Preise, Besichtigungschecks, Bewertungen, Kontaktverlauf und Objektstatus eine gültige Schreibfreigabe für dieselbe Tabelle und Client-ID im selben Tab. Die Freigabe endet bei Trennung, Neuanmeldung, Neuladen oder Ablauf. Die App speichert sie ausschließlich im Arbeitsspeicher. Den Abgleich persönlicher Bewertungen aktiviert ihr weiterhin separat.

## Suchagent in Version 32

Im privaten Blatt „Suchsteuerung“ muss genau eine Zeile mit „Nachschub“ in A und anfangs „BEREIT“ in B stehen. „Bis zu 5 neue anfordern“ liest den aktuellen Stand und ersetzt nur den zuvor gelesenen Wert in dieser Zelle durch OFFEN und eine zufällige Auftrags-ID. Mehrere Geräte können denselben Auftrag öffnen.

„In ChatGPT starten“ öffnet eine vorbereitete Nachricht. Falls nötig dort absenden oder „Auftrag kopieren“ verwenden. Dazu das ChatGPT-Konto mit der bestehenden Immobiliensuche und Zugriff auf die private Tabelle verwenden. Der Link enthält den Starttext mit der zufälligen ID. Tabellenlink, Profil, Adressen, Inserate und Google-Zugangsdaten bleiben außerhalb des Links. Die App verschickt keine E-Mail. Ohne manuellen Start bleibt der Auftrag für den nächsten planmäßigen Lauf vorgemerkt.

Während der Suche enthält die Notiz des letzten Suchlaufs „Läuft · ISO-Zeit in UTC · Arbeitsschritt“. In „Suchdetails“ ordnet die Lauf_ID gespeicherte Treffer zu. Nach 30 Minuten ohne Fortschritt oder bei „Unterbrochen“ lässt sich der bestehende Lauf über ChatGPT prüfen und fortsetzen. Die App erstellt dabei keinen zweiten Auftrag. Bei älteren Läufen ohne Zeitstempel in der Notiz gilt der Startzeitpunkt in Wien, ersatzweise die Beobachtungszeit im geöffneten Tab.

Nach Abschluss erwartet die App „ERLEDIGT“ mit derselben Auftrags-ID und einer Zahl von 0 bis 5. Beim Zurückkehren in die Ansicht werden die Daten abgeglichen. Der aktive Suchagent prüft während eines Auftrags alle 45 Sekunden auf Änderungen. Ein geöffneter Dialog oder aufgeklappter Starttext pausiert den regelmäßigen Abruf. Bei Verbindungsabbrüchen werden nur Leseanfragen automatisch wiederholt.

Die lokalen Tests im App-Verzeichnis laufen mit Node.js 22 oder neuer über `node scout-check.cjs` und `node sync-check.cjs`. Beide verwenden Beispieldaten ohne Netzwerkzugriff.

## Vollbildkarte in Version 34

Über „Karte“ wechseln Übersicht und Suchagent in dieselbe Vollbildkarte. Die erste Ansicht umfasst alle Objekte und Treffer. Übernommene Einträge erscheinen unter ihrer Objektkennung, die Referenz ersetzt den eigenen Bezugspunkt. „Immobilien“ führt zurück.

- Über die Schaltfläche „Nummer“ lassen sich Inseratspreis, All-in, Passung und die drei Fahrtzeiten einblenden. Die Preise sind auf der Karte gekürzt. In der Vorschau stehen die vollen Beträge.
- Ein heller Kreis steht für „Zu prüfen“, Gold für „Vorgemerkt“, Dunkelgrün für „Übernommen“, Grau für „Aussortiert“. Das Ebenensymbol mit Zahl fasst benachbarte Angebote zusammen. Gleiche Positionen öffnen eine Auswahlliste. Die Trefferzahl oben öffnet auch Angebote ohne gültige Koordinaten.
- Ein gestrichelter Rand und ≈ kennzeichnen eine ungefähre Lage. Der Rand stellt keine Entfernungsangabe dar. Kurze gepunktete Linien verbinden versetzte Bezugspunkte mit ihrer Position. Die Hintergrundkarte lädt sichtbare Kacheln bei OpenStreetMap. Die Standortdaten stammen aus der privaten Tabelle.
- Antippen öffnet die Vorschau. Auf den Objektdaten wechselt seitliches Wischen zwischen Treffern. Im Bild wechselt es zwischen Fotos. Hochwischen oder „Details ansehen“ öffnet die vollständige Karteikarte. Am oberen Rand nach unten wischen verkleinert bzw. schließt sie. Über die Ebenen lassen sich Bezugspunkte und die Platzierung von Suchgebieten steuern.

Der Browser-Test in `tests/map.html` verwendet ausschließlich erfundene Beispiele. Er prüft mobile und breite Layouts ohne Google-Anmeldung oder Datenbankzugriff. Die Hintergrundkarte erfordert Internet.

## Änderungen ab Version 35

- Im Vergleich stehen Kompakt und Detail zur Wahl. Abgesagte Objekte bleiben im Bestand und auf der Karte. Die Auswahl im Vergleich wird bei jeder Statusänderung geprüft.
- Die Referenz verwendet den aktuellsten verfügbaren VPI derselben Reihe. Kaufpreis, Nebenkosten und bereinigter Wert werden jeweils einmal hochgerechnet. Historische Belege bleiben erhalten.
- „Suchdetails“ kann in U „Grundriss_Links_JSON“ enthalten. Pro Treffer ein JSON-Array direkter HTTPS-Links auf echte Grundrisse hinterlegen. Bei übernommenen Objekten haben die Pläne aus „Grundrisse“ Vorrang.
- „Angaben“ unterstützt „Standortstatus“, „Breite“ und „Länge“. Bei vorhandenem Standortstatus öffnet nur „Exakt bestätigt“ mit Hausnummer den Maps-Link. Die Genauigkeit des Pins ist unabhängig davon.
- Die persönlichen Profile bleiben getrennt. Bei Konflikten in Kosten und Checklisten zwischen Tabellenwert und eigenem Entwurf wählen. Zugriffstoken werden nie in Entwürfen abgelegt.

## Änderungen ab Version 36

- Regler und Notizen im Suchagent werden pro Treffer gemeinsam gespeichert. Beim Schließen mit × wird der Abgleich sofort angestoßen. Bis zur Bestätigung bleiben Entwürfe auf diesem Gerät. Nur die ausdrückliche Auswahl von Übernehmen, Vormerken oder Aussortieren ändert den Status.
- Im Blatt „Suchfeedback“ steht in H1 „Felder_JSON“. Ältere Zeilen ohne Feldliste sind vollständige Bewertungen. Neue AUTO-Zeilen enthalten den Stand zum Schreibzeitpunkt und in H die geänderten Felder. Zum Zusammenführen in Anfügereihenfolge nur diese Felder anwenden, doppelte Feedback_ID ignorieren und das Urteil bei AUTO-Zeilen beibehalten. Bei konkurrierenden Änderungen desselben Felds zählt der zuletzt angehängte Wert. Die vorherigen Einträge bleiben erhalten.
- „Weitblick“ ist im Suchagent gemeinsam. Bei den Objekten erhält jede Person einen eigenen Regler und in „Bewertungseinstellungen“ eine eigene Zeile mit Gewichtsvorschlag 0.
- Die Kurzansicht zeigt Fotos, Preise, Zimmer, Flächen und drei Wege. Bei unbekannter Dauer den Routenlink aufklappen. Der Startpunkt kann ein Näherungswert sein.
- Der Browser-Test unter tests/feedback.html simuliert zwei Ansichten, Google-Schreibfreigabe und Tabellenantworten. Auf beiden echten Geräten anschließend denselben Treffer bewerten, sofort mit × schließen, nach der Speicherbestätigung neu laden und in beide Richtungen prüfen. Bei abgelaufener Freigabe den lokalen Entwurf und nach erneuter Freigabe die Bestätigung prüfen.
