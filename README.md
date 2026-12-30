# Siemens Project File MCP

**SPS-Projekte im eigenen KI-Client untersuchen, ohne TIA Portal zu installieren.**

Ein lokaler MCP-Server in C# für TIA Portal, STEP 7 Classic und STEP 5. Er durchsucht Projektdateien und liest Programme und Signale direkt aus konfigurierten Steuerungen. Der KI-Client stellt die Fragen, ruft die Werkzeuge auf und formuliert die Antwort.

**Entwicklungsvorschau · .NET 10 · stdio · macOS / Linux / Windows**

[Einrichten](#start) · [Werkzeuge](#werkzeuge) · [Online-Zugriff](#online-zugriff) · [Tests](#tests) · [Produktseite](https://jfk-solutions.github.io/siemens-project-file-mcp/)

> „Wo wird Tank.Level am HMI angezeigt? Zeig mir die zugehörige Variable, den Bildnamen und die Fundstelle im Projekt.“
>
> „Vergleiche die Eingangsparameter von FB41 in den beiden STEP-7-Archiven.“
>
> „Welche Messwerte enthält die letzte gespeicherte Aufzeichnung, und wann hat der Trigger ausgelöst?“

## Was lässt sich auslesen?

| Quelle | Inhalt | Plattform |
| --- | --- | --- |
| TIA-Projekt oder Archiv | Bausteine, Variablentabellen, WinCC-Bilder, Skripte und Textlisten, weitere Objektmetadaten | macOS, Linux, Windows |
| STEP 7 Classic | Bausteine, DBs und Symbole aus einem Projekt oder ZIP | macOS, Linux, Windows |
| STEP 5 | Bausteine, DB-Zeilen und verfügbare Symbole aus S5D oder ZIP | macOS, Linux, Windows |
| S7-1500 | Online-Bausteine, symbolische Signale, Trigger, gespeicherte Traces | macOS, Linux, Windows |
| S7-300 / S7-400 | Online-MC7-Bausteine und absolute Signaladressen | Windows mit nativer DLL |

Die Tabelle zeigt die vorgesehenen Plattformen. Auf macOS arm64 wurden der MCP-Transport, ein TIA-V20-Projekt als Archiv und entpackt, STEP 7 und synthetische STEP-5-Daten geprüft. Tests mit realen CPUs stehen aus. Die verfügbaren Inhalte hängen von Projektversion, Konverter, CPU-Rechten und geladenen Daten ab. Online-Bausteine enthalten nur die auf der Steuerung verfügbaren Informationen. Ein vollständiges Engineering-Projekt einschließlich HMI lässt sich daraus nicht wiederherstellen.

## Start

Für veröffentlichte Versionen das Paket `SiemensProjectFileMCP.zip` aus den [GitHub Releases](https://github.com/jfk-solutions/siemens-project-file-mcp/releases) entpacken. Es enthält die Anwendung und ihre Bibliotheken für alle Zielsysteme. Die .NET-10-Runtime separat installieren, `settings.example.json` als `settings.json` kopieren und den absoluten DLL-Pfad im Client verwenden. Lizenz und Projekte gehören nicht zum Download.

Für einen eigenen Build das .NET-10-SDK installieren und im Repository ausführen.

```sh
dotnet publish SiemensMcp -c Release -o publish
cp settings.example.json settings.json
```

In PowerShell funktioniert die Kopie mit `Copy-Item settings.example.json settings.json`. In der Konfiguration nur benötigte Quellen behalten. Ein einzelnes Projekt reicht für den Start.

```json
{
  "linie1": { "kind": "step7", "file": "projects/Linie1.zip" }
}
```

Dateipfade gelten relativ zur Konfigurationsdatei. Bei einem entpackten Projekt den vollständigen Projektordner erhalten und die Projektdatei angeben. Für TIA funktionieren auch Projektordner mit `System/PEData.plf`.
### Lizenz

Beim Start prüft der Server für alle Quellen die Lizenz über den Lizenzanbieter von TiaFileFormat. Die gültige Datei als `tiafileformat.license` neben `SiemensMcp.dll` bereitstellen. Für lokale Tests kann ein symbolischer Link auf die externe Datei verwendet werden. Die Lizenz wird weder in den Build eingebettet noch von der Anwendung hochgeladen. Bei fehlender oder ungültiger Lizenz beendet sich der Prozess vor dem MCP-Handshake mit Exitcode 3.

Für den eigenständigen Server kannst du eine [Jahreslizenz pro Gerät anfragen](https://jfk-solutions.github.io/siemens-project-file-mcp/#lizenz). Die Lizenzdatei wird separat bereitgestellt. Ein Aktivierungscode des PLC Project Viewer lässt sich nicht direkt als Lizenzdatei einsetzen.

Aktuell schaltet jede vom Anbieter akzeptierte TiaFileFormat-Lizenz den gesamten Server frei. Eine separate MCP-Produktberechtigung wird nicht ausgewertet.

### MCP-Client


Den Server als lokalen stdio-Prozess im MCP-Client eintragen. Das folgende Beispiel nutzt das verbreitete JSON-Format. Die absoluten Pfade anpassen.

```json
{
  "mcpServers": {
    "siemens": {
      "command": "dotnet",
      "args": ["/opt/siemens-mcp/publish/SiemensMcp.dll"],
      "env": {
        "SIEMENS_MCP_CONFIG": "/opt/siemens-mcp/settings.json"
      }
    }
  }
}
```

Wenn eine Desktop-App den SDK-Pfad nicht kennt, den absoluten Pfad zu `dotnet` verwenden. Der Server startet ohne Fenster. Er öffnet keinen HTTP-Port und verbindet sich erst beim ersten Zugriff mit einer CPU. Ohne Umgebungsvariable sucht er im Arbeitsverzeichnis nach `settings.json`.

## Werkzeuge

| Tool | Zweck |
| --- | --- |
| `list_sources` | Quellen, Plattformverfügbarkeit und Schreibstatus auflisten |
| `describe_source` | Objektanzahl je Typ im Projekt oder Online-Programm ermitteln |
| `search_objects` | Namen und Pfade durchsuchen, optional Inhalte und Typ filtern |
| `read_object` | XML, AWL, HMI-JSON, Skriptcode, Datenzeilen oder Metadaten seitenweise lesen |
| `close_source` | Cache freigeben, Verbindung schließen und beim nächsten Zugriff neu laden |
| `browse_signals` | Symbolische Namen auf einer S7-1500 suchen |
| `read_signals` | 1 bis 64 Signale gemeinsam lesen |
| `wait_for_trigger` | Wertänderung oder boolesche Flanke durch Abfragen erkennen |
| `list_traces` | Installierte S7-1500-Traces, Triggermodi und gespeicherte Messungen auflisten |
| `read_trace` | Zeitpunkte, Messreihen und Triggerindex einer gespeicherten Messung lesen |
| `write_signal` | Einen freigegebenen skalaren Wert nach Vorprüfung schreiben und zurücklesen |

### Vom Suchbegriff zum Beleg

1. Mit `list_sources` den Alias finden und mit `describe_source` die verfügbaren Typen ermitteln.
2. `search_objects` mit `{"source":"linie1","kind":"FB","query":"COM_RST","fullText":true}` aufrufen. Ohne `fullText` bleibt die Suche auf Namen und Pfade beschränkt. Der Suchtext ist eine Zeichenfolge ohne Beachtung der Großschreibung.
3. Die gefundene `id` an `read_object` übergeben, etwa `{"source":"linie1","id":0,"offset":0,"limit":4000}`. Für weitere Seiten `nextOffset` übernehmen. Suchseiten enthalten bis zu 100 Treffer, Leseseiten bis zu 32.000 UTF-16-Codeeinheiten. `unreadable` nennt offline übersprungene IDs.
4. In der Antwort Quelle, Pfad und Baustein oder Bild nennen. Texttreffer allein beweisen keine funktionale Abhängigkeit.

### Geschwindigkeit und Aktualität

Jede Quelle hat eine eigene Sitzung. Für entpackte TIA-Projekte nutzt der Adapter einen unterstützten `PEData.idx` und sucht gezielt nach den Typen der verfügbaren Konverter. Archive werden direkt gelesen. Mit `"includeMetadata": true` werden zusätzlich benannte Datenbankobjekte erfasst. Das kostet Speicher und Ladezeit.

Die erste Abfrage baut das Verzeichnis auf. Inhalte werden bei Bedarf konvertiert und im Prozess gehalten. Die Volltextsuche scannt diese Inhalte und kann online viele Bausteinabfragen auslösen. Bei großen Projekten zuerst nach Typ eingrenzen. Nach Projektänderungen oder einem CPU-Download `close_source` verwenden und IDs neu ermitteln. Live-Signalwerte werden bei jedem Abruf gelesen. Bei einer Änderung der Konfiguration den Server neu starten.

## Online-Zugriff

**Standardmäßig sind Schreibzugriffe gesperrt.** Nur vertrauenswürdige Projekte und autorisierte Ziele konfigurieren. Die Quelldatei ist die lokale Freigabeliste. Ein Client mit Zugriff auf den Server kann alle dort eingerichteten Quellen lesen. Welche Inhalte an externe KI-Dienste übertragen werden, hängt vom Client ab.

- Für eine S7-1500 sind `kind: s71500` und `address` erforderlich. Der Server verwendet TLS. Zur Prüfung der CPU-Identität den unabhängig verifizierten SHA-256-Fingerabdruck des DER-Serverzertifikats als `certificateSha256` mit 64 Hexzeichen setzen. Ohne Pin wird die Gegenstelle nicht authentifiziert. Für Passwort oder Schreibfreigabe ist der Pin Pflicht. `username` ist optional, `passwordEnv` nennt eine Umgebungsvariable.
- Für `s7300` und `s7400` unter Windows Rack und Slot der realen CPU angeben. Vorgaben sind 0 und 2. Der Treiber verwendet ISO-over-TCP. Die Windows-DLLs aus dem Publish-Ordner mitliefern.
- `wait_for_trigger` unterstützt `change`, `rising` und `falling`. Das Intervall beträgt mindestens 100 ms, das Beobachtungsfenster höchstens 30 Sekunden zuzüglich Kommunikation. Währenddessen wartet die nächste Anfrage an dieselbe Quelle. Kurze Impulse können verloren gehen. Für aufgezeichnete Verläufe auf der S7-1500 vorhandene Traces nutzen. Der Server installiert oder aktiviert keine CPU-Traces.

### Schreiben im freigegebenen Testbetrieb

Nur für eine isolierte, freigegebene Testumgebung einrichten. Pro CPU enthält `writes` die exakten Signalnamen und zulässigen Zielwerte als Zeichenfolgen. Ein Beispiel für einen simulierten Zähler ist `"writes": { "Lab.Counter": ["0", "1"] }`. Für boolesche Werte gelten `"True"` und `"False"`, für Zahlen der Dezimalpunkt.

Vor jedem einzelnen Schreibaufruf im Client die Freigabe durch den Bediener einfordern. `confirm: true` ist ein Tool-Parameter und kein Nachweis einer menschlichen Zustimmung. Der Server vergleicht den aktuellen Wert mit `expected`, schreibt `value` und meldet das Ergebnis des Rücklesens in `verified`. Zwischen Prüfung, Schreiben und Rücklesen kann sich der Prozess ändern. Bei Abbruch oder Fehler den Zustand unabhängig prüfen und keinen automatischen Wiederholungsversuch auslösen. Keine sicherheitsrelevanten Signale freigeben.

## Tests

```sh
dotnet build -c Release
python3 tests/license.py
python3 tests/smoke.py
```

Die CI prüft die Ablehnung fehlender, leerer und ungültiger Lizenzen. Für den lokalen Funktionstest mit gültiger Lizenz die Datei neben der DLL in `SiemensMcp/bin/Release/net10.0` bereitstellen oder `MCP_TEST_DLL` auf die DLL in einem lizenzierten Testordner setzen.

Der Funktionstest erzeugt eine STEP-5-Datei und ein ZIP, startet den echten stdio-Prozess und prüft unter anderem die Schreibsperre ohne Netzwerkzugriff. Für STEP 7 optional das [Testprojekt der Toolbox](https://github.com/dotnetprojects/DotNetSiemensPLCToolBoxLibrary/blob/4c88354b4a98f82cd9aa78038d04df3c1fdd6876/ToolBoxLibUnitTests/S7Blocks/UnitTest%20Simatic%20Project.zip) als ZIP oder entpackte `.s7p` als weitere Argumente übergeben.

Mit `MCP_TEST_TIA` als Pfad zu einem lokalen TIA-Projekt prüft der Funktionstest zusätzlich die Konvertierung aller verfügbaren SPS-Bausteine, HMI-Bilder und WinCC-Skripte. Projekt und Lizenz bleiben lokal.

Mit der Umgebungsvariable `MCP_BENCHMARK=1` misst der Test für jedes STEP-7-Beispiel den erneuten Indexaufbau, die erste Volltextsuche nach `COM_RST` und 100 weitere Suchanfragen über stdio. Die Zeit für den Prozessstart ist ausgeschlossen. Median und 95. Perzentil beziehen sich auf den warmen Cache.

## Architektur und Pakete

- [Tools.cs](SiemensMcp/Tools.cs) definiert die MCP-Schnittstelle mit dem [offiziellen C# SDK](https://github.com/modelcontextprotocol/csharp-sdk).
- [Workspace.cs](SiemensMcp/Workspace.cs) verwaltet Quellen, Sperren, Cache und Lebensdauer.
- [Offline.cs](SiemensMcp/Offline.cs) verwendet [TiaFileFormat](https://www.nuget.org/packages/jfk-solutions.TiaFileFormat/) und die [DotNetSiemensPLCToolBoxLibrary](https://github.com/dotnetprojects/DotNetSiemensPLCToolBoxLibrary).
- [Cpu.cs](SiemensMcp/Cpu.cs) verbindet [S7CommPlusDriver](https://github.com/dotnetprojects/S7CommPlusDriver) mit [TiaFileFormat.S7CommPlus](https://www.nuget.org/packages/jfk-solutions.TiaFileFormat.S7CommPlus/) und kapselt den Windows-Treiber für S7 Classic.

## Produktseite

Die statische Seite in [docs](docs/) lässt sich direkt im Browser öffnen. Für GitHub Pages im Repository „GitHub Actions“ als Quelle auswählen und den manuellen Workflow „Publish product page“ auf `main` starten. Nur der Inhalt von `docs/` wird veröffentlicht.

JFK Solutions · Unabhängiges Produkt. Siemens, SIMATIC, STEP 7 und TIA Portal sind Marken ihrer jeweiligen Inhaber.

### ECar-Messung der Produktseite

Mit einer gültigen lokalen Lizenz und dem Siemens-ECar-Demoarchiv V20 lässt sich die Abfrage der beiden Roboterbilder wiederholen.

```sh
python3 tests/ecar.py /pfad/zur/ECar-Demo.zap20
python3 tests/ecar.py /pfad/zur/ECar-Demo.zap20 --plc
```

Der Test öffnet fünf Serverprozesse nacheinander. Er sucht die Roboterbilder per MCP, liest alle Seiten beider Objekte und vergleicht die Namen der Schweißpunktvariablen. Mit `--plc` liest er stattdessen den Baustein `01_BodyShop` und folgt in Netzwerk 2 den vier Kontakten von der Stromschiene bis zur Spule `statConveyor`. Pro Prozess folgen 25 Wiederholungen mit warmem Projektcache. Die Zeiten schließen den Handshake, die KI-Antwort und den Prozessstart aus. Das Archiv ist nicht im Repository enthalten.

## Release erstellen

Beim Veröffentlichen eines Releases oder Pre-Releases erstellt der Workflow [Package MCP](.github/workflows/release.yml) aus dem zugehörigen Commit ein portables ZIP und eine SHA-256-Prüfsumme. Der Workflow testet das entpackte Programm und hängt beide Dateien an das Release an. Für einen Probelauf in GitHub Actions „Run workflow“ wählen. Dabei entsteht nur ein Actions-Artefakt. Lokal erzeugt `python3 scripts/package.py` dieselben Dateien in `artifacts/`.
