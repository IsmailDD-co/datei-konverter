# 🏗️ DateiKonverter Ultimate — Architektur-Dokumentation

## Inhaltsverzeichnis
1. [Überblick](#überblick)
2. [Schichtenarchitektur](#schichtenarchitektur)
3. [Strategy Pattern für Konvertierung](#strategy-pattern)
4. [Microservice-Erweiterbarkeit](#microservice-erweiterbarkeit)
5. [Mobile Builds mit Capacitor](#mobile-builds)
6. [Technologie-Stack](#technologie-stack)

---

## Überblick

DateiKonverter Ultimate ist ein plattformübergreifendes Dateikonvertierungssystem, das nach **Clean Architecture**-Prinzipien aufgebaut ist. Das System besteht aus einem **Express/TypeScript Backend** und einem **Ionic/Angular Frontend**, das als Web-App, Android-App und iOS-App bereitgestellt werden kann.

```
┌─────────────────────────────────────────────────────┐
│                    FRONTEND                          │
│         Ionic + Angular (Standalone)                 │
│   ┌──────────┐  ┌──────────┐  ┌──────────┐         │
│   │  Web App  │  │ Android  │  │   iOS    │         │
│   │ (Browser) │  │(Capacitor│  │(Capacitor│         │
│   └──────────┘  └──────────┘  └──────────┘         │
└────────────────────┬────────────────────────────────┘
                     │ REST API (HTTP/JSON)
┌────────────────────┴────────────────────────────────┐
│                    BACKEND                           │
│            Express + TypeScript                      │
│   ┌──────────────────────────────────────────┐      │
│   │  Routes → Services → Strategies → Output  │      │
│   └──────────────────────────────────────────┘      │
│   ┌──────────┐  ┌──────────┐  ┌──────────┐         │
│   │  Upload   │  │ Convert  │  │ Download │         │
│   │  Service  │  │  Engine  │  │  Service │         │
│   └──────────┘  └──────────┘  └──────────┘         │
└─────────────────────────────────────────────────────┘
```

---

## Schichtenarchitektur

Das Backend folgt einer strikten **Schichtenarchitektur** (Layered Architecture):

### Schicht 1: Routes (Presentation Layer)
```
src/routes/
├── health.routes.ts    → System-Statusprüfung
├── upload.routes.ts    → Datei-Upload-Endpunkt
└── convert.routes.ts   → Konvertierungs-Endpunkte (geplant)
```
- Empfängt HTTP-Anfragen und validiert Eingaben
- Delegiert Geschäftslogik an die Service-Schicht
- Formatiert Antworten als JSON

### Schicht 2: Middleware (Cross-Cutting Concerns)
```
src/middleware/
├── upload.middleware.ts → Multer-Konfiguration, Dateigrenzen
├── error.middleware.ts  → Globale Fehlerbehandlung
└── auth.middleware.ts   → Authentifizierung (geplant)
```
- Sicherheit (Helmet, CORS)
- Datei-Upload-Handling (Multer)
- Fehlerbehandlung
- Logging (Morgan)

### Schicht 3: Services (Business Logic Layer)
```
src/services/
├── upload.service.ts    → Upload-Logik
├── convert.service.ts   → Konvertierungs-Orchestrierung
└── storage.service.ts   → Dateispeicherung
```
- Enthält die Kerngeschäftslogik
- Framework-unabhängig und testbar
- Verwendet das Strategy Pattern

### Schicht 4: Strategies (Algorithm Layer)
```
src/strategies/
├── conversion.strategy.ts   → Interface-Definition
├── image.strategy.ts        → Bildkonvertierung (Sharp)
├── document.strategy.ts     → Dokumentkonvertierung (LibreOffice)
├── audio.strategy.ts        → Audiokonvertierung (FFmpeg)
└── video.strategy.ts        → Videokonvertierung (FFmpeg)
```

### Schicht 5: Config & Utils (Infrastructure)
```
src/config/index.ts     → Zentralisierte Konfiguration
src/utils/              → Hilfsfunktionen
```

---

## Strategy Pattern

Das **Strategy Pattern** ist das zentrale Entwurfsmuster für die Dateikonvertierung.

### Warum Strategy Pattern?

Das Problem: Verschiedene Dateitypen erfordern völlig unterschiedliche Konvertierungslogiken (Bilder → Sharp, Dokumente → LibreOffice, Audio → FFmpeg). Ohne ein Pattern würde man eine massive `if-else`-Kette haben.

### Architekturdiagramm

```
                    ┌──────────────────────┐
                    │  ConversionStrategy  │ (Interface)
                    │  ──────────────────  │
                    │  + convert(file)     │
                    │  + supports(ext)     │
                    │  + getOutputFormats()│
                    └──────────┬───────────┘
                               │
          ┌────────────────────┼────────────────────┐
          │                    │                     │
┌─────────┴──────┐  ┌─────────┴──────┐  ┌──────────┴─────┐
│ ImageStrategy  │  │  DocStrategy   │  │ AudioStrategy  │
│ ─────────────  │  │ ─────────────  │  │ ─────────────  │
│ Sharp Library  │  │ LibreOffice    │  │ FFmpeg         │
│ jpg→png→webp   │  │ pdf→docx→txt   │  │ mp3→wav→ogg    │
└────────────────┘  └────────────────┘  └────────────────┘
```

### Code-Beispiel (geplante Implementierung)

```typescript
// Interface
interface ConversionStrategy {
  supports(extension: string): boolean;
  getOutputFormats(): string[];
  convert(inputPath: string, outputFormat: string): Promise<ConversionResult>;
}

// Concrete Strategy
class ImageConversionStrategy implements ConversionStrategy {
  supports(ext: string): boolean {
    return ['.jpg', '.png', '.webp', '.gif'].includes(ext);
  }

  getOutputFormats(): string[] {
    return ['.jpg', '.png', '.webp', '.gif', '.bmp'];
  }

  async convert(inputPath: string, outputFormat: string): Promise<ConversionResult> {
    // Sharp library handles the conversion
    return sharp(inputPath).toFormat(outputFormat).toFile(outputPath);
  }
}

// Strategy Registry
class ConversionEngine {
  private strategies: ConversionStrategy[] = [];

  register(strategy: ConversionStrategy): void {
    this.strategies.push(strategy);
  }

  findStrategy(extension: string): ConversionStrategy | undefined {
    return this.strategies.find(s => s.supports(extension));
  }
}
```

### Vorteile

1. **Open/Closed Principle**: Neue Formate hinzufügen, ohne bestehenden Code zu ändern
2. **Testbarkeit**: Jede Strategie kann isoliert getestet werden
3. **Austauschbarkeit**: Libraries können ohne Auswirkung auf den Rest getauscht werden

---

## Microservice-Erweiterbarkeit

Das System ist so konzipiert, dass es nahtlos zu einer Microservice-Architektur migriert werden kann:

### Phase 1: Monolith (Aktuell)
```
┌─────────────────────────────────┐
│        Single Express Server     │
│  Upload + Convert + Download     │
└─────────────────────────────────┘
```

### Phase 2: Message Queue (Nächster Schritt)
```
┌──────────┐    ┌──────────┐    ┌──────────────┐
│  API     │───▶│  Redis/  │───▶│  Conversion  │
│  Gateway │    │  RabbitMQ│    │   Worker(s)   │
└──────────┘    └──────────┘    └──────────────┘
```

### Phase 3: Volle Microservices
```
┌──────────┐    ┌──────────┐    ┌──────────────┐
│  API     │    │  Upload  │    │   Image      │
│  Gateway │    │  Service │    │   Service    │
└──────────┘    └──────────┘    └──────────────┘
                ┌──────────┐    ┌──────────────┐
                │  Auth    │    │   Document   │
                │  Service │    │   Service    │
                └──────────┘    └──────────────┘
                                ┌──────────────┐
                                │   Audio/Video│
                                │   Service    │
                                └──────────────┘
```

### Migrationsstrategie

1. Services sind bereits als separate Module/Klassen implementiert
2. Message Queues (Redis/Bull, RabbitMQ) können zwischen Modulen eingefügt werden
3. Jedes Modul hat eigene Docker-Container und kann unabhängig skaliert werden
4. API Gateway (z.B. Kong, Nginx) für Routing und Load Balancing

---

## Mobile Builds

### Capacitor Integration

Capacitor ermöglicht es, die Ionic/Angular Web-App als native Android- und iOS-App zu verpacken:

```
┌─────────────────────────────────────────┐
│           Ionic + Angular               │
│        (Ein Codebase, eine UI)          │
├─────────────┼─────────────┼─────────────┤
│   Web       │  Capacitor  │  Capacitor  │
│   Browser   │  Android    │  iOS        │
│   (PWA)     │  (WebView)  │  (WKWebView)│
└─────────────┴─────────────┴─────────────┘
```

### Build-Befehle

```bash
# Web Build
ionic build --prod

# Android
ionic cap add android
ionic cap sync android
ionic cap open android     # Öffnet Android Studio

# iOS (nur auf macOS)
ionic cap add ios
ionic cap sync ios
ionic cap open ios         # Öffnet Xcode
```

### Native Features über Capacitor Plugins

| Feature | Plugin | Plattform |
|---|---|---|
| Datei-Picker | @capacitor/filesystem | Android, iOS, Web |
| Kamera | @capacitor/camera | Android, iOS |
| Share | @capacitor/share | Android, iOS |
| Local Storage | @capacitor/preferences | Alle |
| Push Notifications | @capacitor/push-notifications | Android, iOS |

---

## Technologie-Stack

| Komponente | Technologie | Begründung |
|---|---|---|
| **Backend Runtime** | Node.js 20 | Async I/O ideal für Datei-Operationen |
| **Backend Framework** | Express 4 | Industriestandard, riesiges Ökosystem |
| **Sprache** | TypeScript 5 | Typsicherheit, bessere DX |
| **Frontend Framework** | Ionic 8 + Angular 19 | Cross-Platform mit einer Codebase |
| **Mobile Runtime** | Capacitor 6 | Modernes Native-Bridge, Web-First |
| **File Upload** | Multer | Express-Standard für Datei-Uploads |
| **Containerisierung** | Docker | Konsistente Deployment-Umgebung |
| **Linting** | ESLint + Prettier | Code-Qualität und Konsistenz |
