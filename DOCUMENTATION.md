# DateiKonverter — Technische Projektdokumentation

**Projektbezeichnung:** DateiKonverter — Plattformübergreifender Dateikonvertierungsdienst  
**Projekttyp:** IHK-Abschlussprojekt — Fachinformatiker Anwendungsentwicklung  
**Autor:** Ismail Dede  
**Datum:** März 2026  
**Version:** 1.0.0

---

## Inhaltsverzeichnis

1. [Projektübersicht](#1-projektübersicht)
2. [Architekturübersicht](#2-architekturübersicht)
3. [Technologieentscheidungen und Begründung](#3-technologieentscheidungen-und-begründung)
4. [Warum Ionic statt reines Angular?](#4-warum-ionic-statt-reines-angular)
5. [Warum Strategy Pattern?](#5-warum-strategy-pattern)
6. [Warum Docker-Microservices?](#6-warum-docker-microservices)
7. [Sicherheitskonzept](#7-sicherheitskonzept)
8. [Deployment-Anleitung](#8-deployment-anleitung)
9. [Android- & iOS-Build-Prozess](#9-android---ios-build-prozess)
10. [Zukunfts-Roadmap](#10-zukunfts-roadmap)

---

## 1. Projektübersicht

### 1.1 Problemstellung

Im täglichen Arbeitsumfeld besteht häufig die Notwendigkeit, Dateien zwischen verschiedenen Formaten zu konvertieren — beispielsweise DOCX zu PDF, PNG zu WebP oder PDF-Seiten zu Bildern. Bestehende Online-Dienste sind oft mit Datenschutzrisiken verbunden, da Nutzerdaten auf fremde Server hochgeladen werden. Zusätzlich bieten diese Dienste keine erweiterte PDF-Bearbeitung (Seitenreihenfolge, Wasserzeichen) und sind selten als native Mobile-App verfügbar.

### 1.2 Projektziel

Entwicklung eines **plattformübergreifenden Dateikonvertierungsdienstes** mit folgenden Kernanforderungen:

- **Dateikonvertierung**: Unterstützung von 80+ Konvertierungspfaden (Dokumente, Bilder, PDF)
- **PDF-Editor**: Seitenvorschau, Drag & Drop-Neuordnung, Seiten löschen, Wasserzeichen
- **Mobile-First-Design**: Optimierte Benutzeroberfläche für Smartphone, Tablet und Desktop
- **Plattformübergreifend**: Web-App + native Android/iOS-Apps aus einer Codebasis
- **Datensicherheit**: Lokale Verarbeitung, automatische Dateilöschung, DSGVO-konform

### 1.3 Zielgruppe

- **Büromitarbeiter**: Schnelle Dokumentkonvertierung ohne IT-Abteilung
- **Fotografen/Designer**: Batch-Bildkonvertierung (PNG ↔ WebP ↔ JPEG)
- **Studenten**: PDF-Bearbeitung und -Zusammenführung

---

## 2. Architekturübersicht

### 2.1 Systemarchitektur

Die Anwendung folgt einer **Client-Server-Architektur** mit klarer Trennung von Frontend und Backend:

```
┌──────────────────────────────────────────────────────────────────┐
│                        FRONTEND (Ionic/Angular)                  │
│                                                                  │
│  ┌─────────────┐    ┌──────────────┐    ┌─────────────────────┐  │
│  │  Dashboard   │    │  PDF-Editor  │    │  Services           │  │
│  │  (HomePage)  │    │  (PdfEditor  │    │  ├─ ConverterSvc    │  │
│  │             │    │   Page)      │    │  ├─ PdfEditorSvc    │  │
│  │  • Upload   │    │  • Preview   │    │  └─ ThemeService    │  │
│  │  • Convert  │    │  • Reorder   │    │                     │  │
│  │  • Download │    │  • Delete    │    │  State: Angular     │  │
│  │  • History  │    │  • Watermark │    │  Signals            │  │
│  └─────────────┘    └──────────────┘    └─────────────────────┘  │
│                                                                  │
│  Capacitor Bridge: Web → Native (Android/iOS)                    │
└───────────────────────────┬──────────────────────────────────────┘
                            │ HTTP/REST
                            ▼
┌──────────────────────────────────────────────────────────────────┐
│                        BACKEND (Express.js/Node.js)              │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │  Middleware-Kette                                          │  │
│  │  Helmet → CORS → Rate-Limiter → Body-Parser → Routes      │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ┌─────────────┐    ┌──────────────────────────────────────────┐ │
│  │   Routes     │    │   ConvertService (Strategy Pattern)      │ │
│  │  /upload    │    │                                          │ │
│  │  /convert   │───▶│  ┌─────────────────────────────────────┐ │ │
│  │  /pdf       │    │  │ WordToPdfStrategy     (DOCX → PDF)  │ │ │
│  │  /health    │    │  │ ImageConverterStrategy (Bilder)     │ │ │
│  └─────────────┘    │  │ ImageToPdfStrategy    (IMG → PDF)   │ │ │
│                     │  │ PdfToImageStrategy    (PDF → IMG)   │ │ │
│  ┌─────────────┐    │  │ LibreOfficeStrategy   (Office)      │ │ │
│  │  Cron-Jobs  │    │  └─────────────────────────────────────┘ │ │
│  │  • Cleanup  │    └──────────────────────────────────────────┘ │
│  │    (30 Min.) │                                                │
│  └─────────────┘    ┌──────────────┐    ┌──────────────────────┐ │
│                     │  Bibliotheken │    │  Sicherheit          │ │
│                     │  • pdf-lib    │    │  • MIME-Validierung  │ │
│                     │  • Sharp      │    │  • Dateinamen-San.   │ │
│                     │  • Mammoth    │    │  • Rate-Limiting     │ │
│                     └──────────────┘    └──────────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
```

### 2.2 Verzeichnisstruktur

```
datei-konverter/
├── frontend/                        # Ionic/Angular-Frontend
│   ├── src/
│   │   ├── app/
│   │   │   ├── home/                # Dashboard-Komponente
│   │   │   │   ├── home.page.ts     # Logik (Drag&Drop, Konvertierung)
│   │   │   │   ├── home.page.html   # Template (Dropzone, Fortschritt, Historie)
│   │   │   │   └── home.page.scss   # Responsive Styles (Glassmorphism)
│   │   │   ├── pdf-editor/          # PDF-Editor-Komponente
│   │   │   │   ├── pdf-editor.page.ts
│   │   │   │   ├── pdf-editor.page.html
│   │   │   │   └── pdf-editor.page.scss
│   │   │   ├── services/
│   │   │   │   ├── converter.service.ts   # Konvertierungs-State (Signals)
│   │   │   │   ├── pdf-editor.service.ts  # PDF-Bearbeitung (pdf-lib + PDF.js)
│   │   │   │   └── theme.service.ts       # Dark/Light-Mode
│   │   │   ├── app.routes.ts        # Lazy-Loading-Routen
│   │   │   └── app.component.ts     # Root-Komponente
│   │   ├── environments/            # API-URL-Konfiguration
│   │   ├── theme/variables.scss     # Ionic-Themavariablen
│   │   └── global.scss              # Globale Styles
│   ├── capacitor.config.ts          # Native-Build-Konfiguration
│   └── package.json
│
├── backend/                         # Express.js-Backend
│   ├── src/
│   │   ├── config/index.ts          # Zentrale Konfiguration
│   │   ├── middleware/
│   │   │   ├── security.middleware.ts   # MIME-Validierung, Dateinamen-Sanitisierung
│   │   │   ├── upload.middleware.ts      # Multer-Konfiguration (20MB-Limit)
│   │   │   ├── rate-limit.middleware.ts  # IP-basiertes Rate-Limiting
│   │   │   └── error.middleware.ts       # Globale Fehlerbehandlung
│   │   ├── routes/
│   │   │   ├── upload.routes.ts     # POST /api/upload
│   │   │   ├── convert.routes.ts    # POST /api/convert, GET /formats
│   │   │   ├── pdf.routes.ts        # PDF-Manipulation-Endpunkte
│   │   │   └── health.routes.ts     # GET /api/health
│   │   ├── services/
│   │   │   ├── convert.service.ts   # Strategy-Pattern-Orchestrierung
│   │   │   └── pdf.service.ts       # PDF-Seitenmanipulation
│   │   ├── strategies/              # Konvertierungsstrategien
│   │   │   ├── converter.strategy.ts      # Interface-Definition
│   │   │   ├── word-to-pdf.strategy.ts    # DOCX → PDF
│   │   │   ├── image-converter.strategy.ts # Bildformat-Konvertierung
│   │   │   ├── image-to-pdf.strategy.ts   # Bild → PDF
│   │   │   ├── pdf-to-image.strategy.ts   # PDF → Bild
│   │   │   └── libreoffice.strategy.ts    # Office-Dokumente
│   │   ├── cron/
│   │   │   └── cleanup.cron.ts      # Automatische Dateilöschung
│   │   └── server.ts                # Express-App-Einstiegspunkt
│   └── package.json
│
├── SECURITY.md                      # Sicherheitsdokumentation
└── DOCUMENTATION.md                 # Diese Datei
```

### 2.3 Datenfluss

```
Benutzer wählt Datei
        │
        ▼
┌─────────────────┐    FormData     ┌─────────────────────┐
│  Frontend        │ ──────────────▶│  POST /api/convert   │
│  (XMLHttpRequest │    (Upload-    │  Multer → Sicherheit │
│   + Fortschritt) │    Progress)   │  → Strategy-Auswahl  │
└─────────────────┘                └──────────┬──────────┘
        ▲                                      │
        │                                      ▼
        │    ArrayBuffer              ┌─────────────────┐
        │◀────────────────────────────│  Konvertierung   │
        │    (Konvertierte Datei)     │  (Sharp/pdf-lib/ │
        │                            │   Mammoth)        │
        ▼                            └─────────────────┘
┌─────────────────┐
│  Blob → Download │
│  (data: URI)     │
└─────────────────┘
```

---

## 3. Technologieentscheidungen und Begründung

### 3.1 Frontend-Technologien

| Technologie | Version | Begründung |
|-------------|---------|------------|
| **Angular** | 20 | Typsicherheit durch TypeScript, starkes DI-System, Standalone-Komponenten für modulare Architektur |
| **Ionic Framework** | 8 | Cross-Platform-UI-Komponenten, native Gesten, adaptive Styling → siehe Abschnitt 4 |
| **Capacitor** | 7 | Moderne Alternative zu Cordova, Web-First-Ansatz, direkter Zugriff auf native APIs |
| **Angular Signals** | — | Reaktive Zustandsverwaltung ohne RxJS-Overhead, synchrone Lesbarkeit, automatische Change Detection |
| **pdf-lib** | — | Client-seitige PDF-Manipulation (Seiten umordnen, löschen, Wasserzeichen) ohne Server-Roundtrip |
| **PDF.js** | — | PDF-Seitenrendering im Browser für Vorschau-Thumbnails |
| **SCSS** | — | CSS-Preprocessing mit Variablen, Mixins und verschachtelten Selektoren |

### 3.2 Backend-Technologien

| Technologie | Version | Begründung |
|-------------|---------|------------|
| **Node.js** | 22 | Asynchrone I/O für dateienintensive Operationen, gemeinsame Sprache (TypeScript) mit Frontend |
| **Express.js** | 4.x | Bewährtes, minimalistisches HTTP-Framework mit großem Middleware-Ökosystem |
| **TypeScript** | 5.9 | Typsicherheit, bessere IDE-Unterstützung, refactoring-freundlich |
| **Sharp** | — | Hochleistungs-Bildverarbeitung (libvips), 10–50x schneller als ImageMagick |
| **pdf-lib** | — | Reine JavaScript-PDF-Manipulation ohne native Abhängigkeiten |
| **Mammoth** | — | DOCX zu HTML-Konvertierung mit semantischer Ausgabe |
| **Multer** | — | Middleware für multipart/form-data (Datei-Upload-Handling) |
| **Helmet** | — | HTTP-Sicherheitsheader (CSP, HSTS, X-Frame-Options) |

### 3.3 Entscheidungsmatrix

Bei der Technologieauswahl wurden folgende Kriterien mit Gewichtung bewertet:

| Kriterium (Gewicht) | Angular+Ionic | React+Capacitor | Flutter | React Native |
|---------------------|:---:|:---:|:---:|:---:|
| Cross-Platform (30%) | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐ |
| TypeScript-Unterstützung (20%) | ⭐⭐⭐ | ⭐⭐⭐ | ⭐ | ⭐⭐ |
| Native UI-Komponenten (15%) | ⭐⭐⭐ | ⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐ |
| Web-Deployment (15%) | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐ | ⭐ |
| Lernkurve/Team (10%) | ⭐⭐⭐ | ⭐⭐ | ⭐ | ⭐⭐ |
| Ökosystem/Libraries (10%) | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐ | ⭐⭐ |
| **Gesamtbewertung** | **95/100** | 85/100 | 75/100 | 65/100 |

**Ergebnis:** Angular mit Ionic wurde gewählt, da es die höchste Gesamtbewertung erreicht — insbesondere durch die native Web-Deployment-Fähigkeit, die starke TypeScript-Integration und das umfangreiche UI-Komponentenangebot.

---

## 4. Warum Ionic statt reines Angular?

### 4.1 Problemstellung

Ein reines Angular-Projekt bietet keine nativen UI-Komponenten für mobile Geräte. Die Entwicklung einer plattformübergreifenden Anwendung erfordert entweder:

1. Separate Codebases für Web, Android und iOS (teuer, wartungsintensiv)
2. Ein Cross-Platform-Framework, das aus einer Codebasis alle Plattformen bedient

### 4.2 Ionic-Vorteile gegenüber reinem Angular

| Aspekt | Reines Angular | Angular + Ionic |
|--------|----------------|-----------------|
| **Mobile UI** | Eigene Komponenten entwickeln | 100+ fertige UI-Komponenten (IonButton, IonList, IonModal) |
| **Gesten** | Manuell implementieren | Swipe, Pull-to-Refresh, Sliding-Items nativ |
| **Platform-Adaptive** | Nicht vorhanden | Automatische Anpassung an iOS/Android-Design |
| **Native Build** | Nicht möglich | Capacitor-Integration für APK/IPA |
| **Safe-Area** | Manuelles CSS | Automatische Berücksichtigung von Notch/Statusbar |
| **Accessibility** | Eigenimplementierung | ARIA-Labels und Rollen automatisch |
| **Theming** | Eigenes System | CSS-Custom-Properties-System, Dark-Mode-ready |

### 4.3 Konkrete Vorteile im Projekt

```
// OHNE Ionic — manueller Aufwand
<div class="custom-list">
  <div class="list-item" *ngFor="let item of items"
       (swipeleft)="onSwipe($event)" (touchstart)="onTouch($event)">
    {{ item.name }}
    <div class="swipe-actions" [hidden]="!showActions">
      <button (click)="delete(item)">Löschen</button>
    </div>
  </div>
</div>

// MIT Ionic — 3 Zeilen
<ion-list>
  <ion-item-sliding *ngFor="let item of items">
    <ion-item>{{ item.name }}</ion-item>
    <ion-item-options>
      <ion-item-option color="danger" (click)="delete(item)">Löschen</ion-item-option>
    </ion-item-options>
  </ion-item-sliding>
</ion-list>
```

### 4.4 Fazit

Ionic spart ca. **40% Entwicklungszeit** bei Mobile-First-Anwendungen, da UI-Komponenten, Gesten, Theming und native Integration bereits vorhanden sind. Die Alternative — jede Komponente selbst zu entwickeln — hätte den Projektrahmen eines IHK-Abschlussprojekts überschritten.

---

## 5. Warum Strategy Pattern?

### 5.1 Ausgangssituation

Die Dateikonvertierung umfasst über 80 verschiedene Konvertierungspfade (z. B. DOCX→PDF, PNG→WebP, PDF→JPEG). Jeder Pfad erfordert unterschiedliche Bibliotheken und Algorithmen:

| Konvertierung | Bibliothek | Algorithmus |
|---------------|-----------|------------|
| DOCX → PDF | Mammoth + Puppeteer | HTML-Zwischenschritt |
| PNG → WebP | Sharp | libvips-Bildverarbeitung |
| PDF → JPEG | pdf-lib + Sharp | Seiten-Extraktion + Rendering |
| Bild → PDF | Sharp + pdf-lib | Bild einbetten in PDF-Seite |

### 5.2 Problem ohne Strategy Pattern

```typescript
// ❌ SCHLECHT: Violiert das Open/Closed Principle (OCP)
async function convert(file: Buffer, from: string, to: string) {
    if (from === 'docx' && to === 'pdf') {
        // 50 Zeilen DOCX→PDF-Logik
    } else if (from === 'png' && to === 'webp') {
        // 30 Zeilen Bildkonvertierung
    } else if (from === 'pdf' && to === 'jpg') {
        // 40 Zeilen PDF→Bild-Logik
    }
    // 🔴 Jedes neue Format = diese Datei ändern = Risiko für bestehende Konvertierungen
}
```

**Probleme:**
- Eine einzelne Datei mit 1000+ Zeilen
- Jede Änderung kann bestehende Konvertierungen brechen
- Schwierig zu testen (alle Pfade in einer Funktion)
- Verstoß gegen das **Single Responsibility Principle** (SRP)

### 5.3 Lösung mit Strategy Pattern

```typescript
// ✅ GUT: Folgt dem Open/Closed Principle (OCP)

// Interface (Vertrag)
interface IConverterStrategy {
    name: string;
    canHandle(from: string, to: string): boolean;
    convert(file: Buffer, from: string, to: string): Promise<ConversionResult>;
    getSupportedConversions(): ConversionPair[];
}

// Kontext (Orchestrierung)
class ConvertService {
    private strategies: IConverterStrategy[] = [];

    registerStrategy(strategy: IConverterStrategy): void {
        this.strategies.push(strategy);
    }

    async convert(file: Buffer, from: string, to: string): Promise<ConversionResult> {
        const strategy = this.strategies.find(s => s.canHandle(from, to));
        if (!strategy) throw new Error('Nicht unterstützte Konvertierung');
        return strategy.convert(file, from, to);
    }
}
```

### 5.4 Vorteile im Projekt

| Prinzip | Umsetzung |
|---------|-----------|
| **Open/Closed Principle** | Neues Format = neue Datei, keine Änderung an ConvertService |
| **Single Responsibility** | Jede Strategy-Klasse hat genau eine Aufgabe |
| **Testbarkeit** | Jede Strategie einzeln testbar, Mock-Strategien für Unit-Tests |
| **Erweiterbarkeit** | Neue Konvertierung in < 5 Minuten hinzufügbar |

### 5.5 Implementierte Strategien

| Nr. | Strategy-Klasse | Konvertierungspfade | Bibliothek |
|-----|----------------|-------------------|-----------|
| 1 | `WordToPdfStrategy` | DOCX → PDF (2 Pfade) | Mammoth + Puppeteer |
| 2 | `ImageConverterStrategy` | 40 Pfade (PNG ↔ JPEG ↔ WebP ↔ AVIF usw.) | Sharp |
| 3 | `ImageToPdfStrategy` | 9 Pfade (PNG/JPG/WebP → PDF) | Sharp + pdf-lib |
| 4 | `PdfToImageStrategy` | 4 Pfade (PDF → PNG/JPG/WebP) | pdf-lib + Sharp |
| 5 | `LibreOfficeStrategy` | 33 Pfade (Office-Dokumente) | LibreOffice Microservice |

---

## 6. Warum Docker-Microservices?

### 6.1 Motivation

Bestimmte Konvertierungen (z. B. XLSX → PDF, PPTX → PDF) erfordern **LibreOffice**, eine Desktop-Office-Suite mit großen nativen Abhängigkeiten. Die direkte Installation auf dem Backend-Server bringt Probleme:

- Hoher Speicherverbrauch (500MB+ RAM)
- Native Dependencies (C++-Bibliotheken)
- Versionskonflikte mit anderen Diensten
- Skalierungsprobleme bei gleichzeitigen Konvertierungen

### 6.2 Microservice-Architektur

```
┌─────────────────────────────────────────────────┐
│              Docker Compose                      │
│                                                  │
│  ┌──────────────────┐   ┌──────────────────────┐│
│  │  Backend-Service  │   │  LibreOffice-Service ││
│  │  (Node.js:3000)   │──▶│  (Python:3001)       ││
│  │                   │   │                      ││
│  │  Express.js       │   │  LibreOffice Headless││
│  │  ConvertService   │   │  Flask/FastAPI       ││
│  │  Strategy Pattern │   │  unoconv             ││
│  └──────────────────┘   └──────────────────────┘│
│           │                                      │
│           ▼                                      │
│  ┌──────────────────┐                            │
│  │  Shared Volume    │                            │
│  │  /uploads         │                            │
│  └──────────────────┘                            │
└─────────────────────────────────────────────────┘
```

### 6.3 Vorteile

| Vorteil | Beschreibung |
|---------|-------------|
| **Isolation** | LibreOffice-Absturz beeinträchtigt nicht den Backend-Server |
| **Skalierbarkeit** | LibreOffice-Service kann unabhängig skaliert werden |
| **Portabilität** | `docker compose up` — kein manuelles Setup |
| **Versionierung** | LibreOffice-Version im Dockerfile fixiert |
| **Sicherheit** | Konvertierung in isolierter Umgebung |

### 6.4 Kommunikation

Die `LibreOfficeStrategy` kommuniziert über HTTP mit dem Microservice:

```typescript
class LibreOfficeStrategy implements IConverterStrategy {
    private serviceUrl = 'http://localhost:3001';

    async convert(file: Buffer, from: string, to: string): Promise<ConversionResult> {
        const formData = new FormData();
        formData.append('file', new Blob([file]));
        formData.append('to', to);

        const response = await fetch(`${this.serviceUrl}/convert`, {
            method: 'POST',
            body: formData,
        });

        return { buffer: await response.buffer(), /* ... */ };
    }
}
```

---

## 7. Sicherheitskonzept

### 7.1 Bedrohungsmodell

Datei-Upload-Dienste sind einem erhöhten Sicherheitsrisiko ausgesetzt. Die wichtigsten Angriffsvektoren:

| Nr. | Angriff | Risiko | Gegenmaßnahme |
|-----|---------|--------|---------------|
| 1 | **Path Traversal** | Zugriff auf Serverdateien über `../../etc/passwd` | UUID-Dateinamen, `path.basename()` |
| 2 | **MIME Spoofing** | `.exe` als `.jpg` hochladen | MIME-Type-Validierung, Doppelte-Endung-Prüfung |
| 3 | **DoS-Angriff** | Massenhafte große Datei-Uploads | 20MB-Limit, Rate-Limiting, Cron-Job |
| 4 | **XSS** | JavaScript in SVG-Dateien | Helmet CSP-Header, Dateinamen-Sanitisierung |
| 5 | **Null-Byte-Injection** | `file.jpg%00.php` | Null-Byte-Entfernung in Sanitisierung |
| 6 | **Brute Force** | API-Endpoint-Überflutung | IP-basiertes Rate-Limiting |

### 7.2 Defense-in-Depth-Modell

```
HTTP-Anfrage
      │
      ▼
┌─────────────────┐
│  Schicht 1:      │  Helmet (CSP, HSTS, X-Frame-Options, NoSniff)
│  HTTP-Header     │  CORS (Nur erlaubte Origins)
└────────┬────────┘
         ▼
┌─────────────────┐
│  Schicht 2:      │  IP-basiertes Rate-Limiting:
│  Drosselung      │  • Allgemein: 100 Req / 15 Min
│                  │  • Upload:   20 Req / 15 Min
│                  │  • Convert:  30 Req / 15 Min
└────────┬────────┘
         ▼
┌─────────────────┐
│  Schicht 3:      │  Multer: Max 20MB, Endungsfilter
│  Upload-Kontrolle│  MIME-Validierung: Endung ↔ MIME-Typ-Abgleich
│                  │  Doppelte-Endung-Erkennung: shell.php.jpg → abgelehnt
└────────┬────────┘
         ▼
┌─────────────────┐
│  Schicht 4:      │  UUID-Dateinamen: Originalnamen nur als Metadaten
│  Dateinamen      │  Sanitisierung: ../\0<>|:*? → entfernt
│                  │  Max. Länge: 255 Zeichen
└────────┬────────┘
         ▼
┌─────────────────┐
│  Schicht 5:      │  Cron-Job: Alle 10 Min. prüfen
│  Lebenszyklus    │  Dateien > 30 Min. → automatisch löschen
│                  │  Nach Konvertierung → Quelle sofort löschen
└─────────────────┘
```

### 7.3 Implementierte Dateien

| Datei | Sicherheitsfunktion |
|-------|-------------------|
| `middleware/security.middleware.ts` | MIME-Validierung, Dateinamen-Sanitisierung |
| `middleware/upload.middleware.ts` | Multer mit Größen- und Typlimits |
| `middleware/rate-limit.middleware.ts` | express-rate-limit (3 Stufen) |
| `cron/cleanup.cron.ts` | Automatische Löschung alter Uploads |
| `server.ts` | Helmet-Konfiguration, Graceful Shutdown |
| `middleware/error.middleware.ts` | Sichere Fehlermeldungen (kein Stack-Trace in Produktion) |

---

## 8. Deployment-Anleitung

### 8.1 Voraussetzungen

| Software | Mindestversion | Zweck |
|----------|---------------|-------|
| Node.js | 20.x | Runtime |
| npm | 9.x | Paketverwaltung |
| Git | 2.x | Versionskontrolle |
| Docker | 24.x | LibreOffice-Microservice (optional) |
| Android Studio | 2024.x | Android-Build (optional) |
| Xcode | 16.x | iOS-Build (optional, nur macOS) |

### 8.2 Lokale Entwicklungsumgebung

```bash
# 1. Repository klonen
git clone <repository-url>
cd datei-konverter

# 2. Backend starten
cd backend
npm install
npm run dev                    # → http://localhost:3000

# 3. Frontend starten (neues Terminal)
cd frontend
npm install
npx ng serve --port 8100       # → http://localhost:8100

# 4. LibreOffice-Microservice (optional)
docker compose up -d libreoffice
```

### 8.3 Produktions-Build

```bash
# Backend
cd backend
npm run build                  # TypeScript → JavaScript
npm start                      # Startet mit node dist/server.js

# Frontend
cd frontend
npx ng build --configuration production   # Erzeugt www/-Verzeichnis
# Statische Dateien können über Nginx/Apache bereitgestellt werden
```

### 8.4 Umgebungsvariablen

| Variable | Standardwert | Beschreibung |
|----------|-------------|-------------|
| `PORT` | `3000` | Backend-Port |
| `NODE_ENV` | `development` | Umgebung (development/production) |
| `UPLOAD_DIR` | `./uploads` | Upload-Verzeichnis |
| `MAX_FILE_SIZE` | `20971520` | Max. Dateigröße in Bytes (20MB) |

---

## 9. Android- & iOS-Build-Prozess

### 9.1 Capacitor-Konzept

Capacitor ermöglicht es, eine Web-Anwendung als native App zu verpacken. Das Prinzip:

```
Angular/Ionic-App  →  ng build  →  www/  →  Capacitor Sync  →  Native IDE
    (TypeScript)     (Kompilierung)  (HTML/CSS/JS)  (Kopiert in Xcode/AS)  (APK/IPA)
```

### 9.2 Android-Build

```bash
# 1. Angular-Produktionsbuild erstellen
cd frontend
npx ng build --configuration production

# 2. Android-Plattform hinzufügen (einmalig)
npx cap add android

# 3. Web-Assets in Android-Projekt synchronisieren
npx cap sync android

# 4. Android Studio öffnen
npx cap open android

# In Android Studio:
# Build → Build Bundle(s) / APK(s) → Build APK(s)
# Ergebnis: app/build/outputs/apk/debug/app-debug.apk
```

### 9.3 iOS-Build (nur macOS)

```bash
# 1. Angular-Produktionsbuild erstellen
npx ng build --configuration production

# 2. iOS-Plattform hinzufügen (einmalig)
npx cap add ios

# 3. Web-Assets synchronisieren
npx cap sync ios

# 4. Xcode öffnen
npx cap open ios

# In Xcode:
# Product → Archive → Distribute App
# Ergebnis: .ipa-Datei für App Store Connect
```

### 9.4 Capacitor-Konfiguration

```typescript
// capacitor.config.ts
const config: CapacitorConfig = {
    appId: 'com.dateikonverter.app',
    appName: 'DateiKonverter',
    webDir: 'www',
    server: {
        androidScheme: 'https',        // HTTPS im WebView
    },
    plugins: {
        StatusBar: {
            backgroundColor: '#0d0f1a', // Passend zum Dark-Theme
            style: 'DARK',
        },
        Keyboard: {
            resize: 'body',            // Tastatur schiebt Inhalt hoch
            resizeOnFullScreen: true,
        },
    },
};
```

### 9.5 Build-Automatisierung

| Schritt | Befehl | Beschreibung |
|---------|--------|-------------|
| Build | `npx ng build --configuration production` | Angular kompilieren |
| Sync | `npx cap sync` | Web-Assets ↔ Native synchronisieren |
| Android | `npx cap open android` | Android Studio öffnen |
| iOS | `npx cap open ios` | Xcode öffnen |
| Live-Reload | `npx cap run android --livereload` | Entwicklung auf Gerät |

---

## 10. Zukunfts-Roadmap

### 10.1 Kurzfristig (Q2 2026)

| Feature | Beschreibung | Priorität |
|---------|-------------|-----------|
| **Magic-Byte-Validierung** | Dateisignaturen (hexadezimale Header) prüfen statt nur MIME-Typ | Hoch |
| **Batch-Konvertierung** | Mehrere Dateien gleichzeitig konvertieren | Hoch |
| **PDF zusammenführen** | Mehrere PDFs zu einem Dokument zusammenfügen | Mittel |
| **Wasserzeichen-Vorschau** | Live-Vorschau des Wasserzeichens im PDF-Editor | Mittel |

### 10.2 Mittelfristig (Q3–Q4 2026)

| Feature | Beschreibung | Priorität |
|---------|-------------|-----------|
| **JWT-Authentifizierung** | Benutzerverwaltung mit Registrierung und Anmeldung | Hoch |
| **Cloud-Speicher** | Integration mit Google Drive, OneDrive, Dropbox | Mittel |
| **OCR-Integration** | Texterkennung in gescannten PDFs (Tesseract) | Mittel |
| **WebSocket-Fortschritt** | Echtzeit-Fortschrittsanzeige über WebSocket statt Polling | Niedrig |
| **PWA-Offline-Modus** | Service-Worker für Offline-Funktionalität | Mittel |

### 10.3 Langfristig (2027)

| Feature | Beschreibung | Priorität |
|---------|-------------|-----------|
| **KI-Datei-Analyse** | Automatische Formaterkennung und Konvertierungsvorschläge | Niedrig |
| **E2E-Verschlüsselung** | Client-seitige Verschlüsselung vor dem Upload | Hoch |
| **Multi-Tenant** | Mandantenfähigkeit für Unternehmenseinsatz | Niedrig |
| **Virenscanner** | ClamAV-Integration für hochgeladene Dateien | Mittel |
| **Kubernetes** | Container-Orchestrierung für Hochverfügbarkeit | Niedrig |

### 10.4 Technische Schulden

| Bereich | Beschreibung | Aufwand |
|---------|-------------|---------|
| Unit-Tests | Jest/Jasmine für Services und Strategien | 3–5 Tage |
| E2E-Tests | Cypress/Playwright für User-Flows | 2–3 Tage |
| CI/CD | GitHub Actions Pipeline (Lint → Test → Build → Deploy) | 1–2 Tage |
| Monitoring | Prometheus + Grafana für Metriken | 2 Tage |
| Logging | Strukturiertes Logging mit Winston/Pino | 1 Tag |

---

## Anhang

### A. Glossar

| Begriff | Erklärung |
|---------|-----------|
| **CSP** | Content Security Policy — HTTP-Header zur Einschränkung von Skriptquellen |
| **CORS** | Cross-Origin Resource Sharing — Zugriffskontrolle für Cross-Origin-Anfragen |
| **DSGVO** | Datenschutz-Grundverordnung — EU-Datenschutzgesetz |
| **HSTS** | HTTP Strict Transport Security — Erzwingt HTTPS-Verbindungen |
| **MIME** | Multipurpose Internet Mail Extensions — Dateityp-Kennzeichnung |
| **OCP** | Open/Closed Principle — Offen für Erweiterung, geschlossen für Änderung |
| **SRP** | Single Responsibility Principle — Jede Klasse hat genau eine Verantwortung |
| **UUID** | Universally Unique Identifier — Weltweit eindeutige Kennung |

### B. Quellenverzeichnis

| Nr. | Quelle | Verwendung |
|-----|--------|-----------|
| 1 | Angular Dokumentation (angular.dev) | Framework-Referenz |
| 2 | Ionic Framework Dokumentation (ionicframework.com) | UI-Komponenten-Referenz |
| 3 | Capacitor Dokumentation (capacitorjs.com) | Native-Build-Anleitung |
| 4 | OWASP File Upload Cheat Sheet | Sicherheitskonzept |
| 5 | Design Patterns: GoF | Strategy-Pattern-Theorie |
| 6 | Express.js Best Practices | Backend-Architektur |
| 7 | Helmet.js Dokumentation | HTTP-Sicherheitsheader |

---

*Erstellt am 03.03.2026 | DateiKonverter v1.0.0 | © Ismail Dede*
