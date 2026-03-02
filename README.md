# 🔄 DateiKonverter Ultimate

> **Plattformübergreifendes Dateikonvertierungssystem** — Web, Android & iOS mit einer Codebase.

---

## 📁 Projektstruktur

```
datei-konverter/
├── backend/          → Node.js + Express + TypeScript API
│   ├── src/
│   │   ├── config/       → Zentralisierte Konfiguration
│   │   ├── routes/       → API-Endpunkte (health, upload)
│   │   ├── middleware/   → Upload-Handling, Fehlerbehandlung
│   │   └── server.ts     → Express-Server Einstiegspunkt
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/         → Ionic + Angular (Standalone) + Capacitor
│   ├── src/
│   ├── capacitor.config.ts
│   └── package.json
│
├── docker/           → Container-Konfiguration
│   ├── Dockerfile.backend
│   └── docker-compose.yml
│
└── docs/             → Architektur-Dokumentation
    └── ARCHITECTURE.md
```

---

## 🚀 Schnellstart

### Backend starten
```bash
cd backend
npm install
npm run dev
```
→ API läuft auf **http://localhost:3000**

### Frontend starten
```bash
cd frontend
npm install
ionic serve
```
→ App läuft auf **http://localhost:8100**

### Docker
```bash
cd docker
docker-compose up --build
```

---

## 📡 API-Endpunkte

| Methode | Endpunkt | Beschreibung |
|---|---|---|
| `GET` | `/api/health` | System-Status, Uptime, unterstützte Formate |
| `POST` | `/api/upload` | Datei hochladen (max. 20MB, Feld: `file`) |

### Beispiel: Health Check
```bash
curl http://localhost:3000/api/health
```

### Beispiel: Datei hochladen
```bash
curl -X POST http://localhost:3000/api/upload \
  -F "file=@mein_dokument.pdf"
```

---

## 📱 Mobile Builds

### Android
```bash
cd frontend
ionic build
ionic cap add android
ionic cap sync android
ionic cap open android
```

### iOS (nur macOS)
```bash
cd frontend
ionic build
ionic cap add ios
ionic cap sync ios
ionic cap open ios
```

---

## 🎯 Unterstützte Dateiformate

| Kategorie | Formate |
|---|---|
| 📄 **Dokumente** | PDF, DOCX, DOC, TXT, RTF, ODT, XLSX, CSV, PPTX |
| 🖼️ **Bilder** | JPG, JPEG, PNG, GIF, BMP, WebP, SVG, TIFF |
| 🎵 **Audio** | MP3, WAV, OGG, FLAC, AAC, M4A |
| 🎬 **Video** | MP4, AVI, MKV, MOV, WebM, FLV |

---

## 🏗️ Architektur

Detaillierte Architektur-Dokumentation: [ARCHITECTURE.md](docs/ARCHITECTURE.md)

- **Clean Architecture** mit Schichtenmodell
- **Strategy Pattern** für erweiterbare Dateikonvertierung
- **Microservice-Ready** — einfache Migration zu verteiltem System
- **Docker-Ready** — Multi-Stage Build für Produktion

---

## 🛠️ Technologie-Stack

| Komponente | Technologie |
|---|---|
| Backend | Node.js, Express, TypeScript |
| Frontend | Ionic 8, Angular (Standalone), Signals |
| Mobile | Capacitor (Android + iOS) |
| Upload | Multer (20MB Limit) |
| Security | Helmet, CORS |
| Container | Docker, Docker Compose |
| Code-Qualität | ESLint, Prettier |

---

## 📄 Lizenz

Dieses Projekt ist für Lern- und persönliche Zwecke gedacht.
