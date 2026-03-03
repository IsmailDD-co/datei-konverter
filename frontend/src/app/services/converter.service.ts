import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

// ─── Arayüz Tanımları (Interface Definitions) ────────────────────────────────
// Her bir dönüşüm geçmişi kaydını tutan model
export interface ConversionRecord {
    id: string;
    fileName: string;
    originalSize: number;
    sourceFormat: string;
    targetFormat: string;
    status: 'uploading' | 'converting' | 'completed' | 'failed';
    progress: number;
    timestamp: Date;
    downloadUrl?: string;
    downloadBlob?: Blob;
    errorMessage?: string;
}

// Backend'den gelen desteklenen format haritası
export interface FormatMap {
    [sourceFormat: string]: string[];
}

/**
 * ConverterService — Angular Signals ile durum yönetimi (State Management).
 *
 * Bu servis tüm dönüşüm işlemlerini yönetir:
 *   - Dosya yükleme + dönüştürme (upload + convert)
 *   - İlerleme takibi (progress tracking)
 *   - Geçmiş yönetimi (history management)
 *   - Desteklenen formatları backend'den çekme
 *
 * Angular Signals kullanarak reaktif state yönetimi sağlar.
 * RxJS Observable'lar yerine Signals tercih edildi çünkü:
 *   - Daha basit ve okunabilir kod
 *   - Otomatik change detection optimizasyonu
 *   - Angular 20 ile tam uyumlu
 */
@Injectable({ providedIn: 'root' })
export class ConverterService {
    private readonly apiUrl = environment.apiUrl;

    // ─── Signal Tanımları (Reactive State) ──────────────────────────────────
    // Signal: Angular'ın yeni reaktif primitifi. Değer değiştiğinde
    // otomatik olarak bağlı bileşenleri günceller.

    /** Yüklenen dosya referansı */
    readonly selectedFile = signal<File | null>(null);

    /** Hedef format (kullanıcının seçtiği dönüşüm formatı) */
    readonly targetFormat = signal<string>('pdf');

    /** Aktif dönüşüm kaydı — yükleme/dönüştürme sırasında güncellenir */
    readonly currentConversion = signal<ConversionRecord | null>(null);

    /** Geçmiş dönüşüm kayıtları — en yeni en üstte */
    readonly history = signal<ConversionRecord[]>([]);

    /** Backend'den gelen desteklenen format çiftleri */
    readonly supportedFormats = signal<FormatMap>({});

    /** Backend bağlantı durumu */
    readonly isOnline = signal<boolean>(true);

    /** Yükleme/dönüşüm işlemi devam ediyor mu? */
    readonly isProcessing = signal<boolean>(false);

    // ─── Computed Signals (Türetilmiş Değerler) ─────────────────────────────
    // computed(): Diğer signal'lara bağlı, otomatik hesaplanan değerler.

    /** Seçilen dosyanın uzantısına göre mevcut hedef formatlar */
    readonly availableTargets = computed(() => {
        const file = this.selectedFile();
        const formats = this.supportedFormats();
        if (!file) return [];

        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        return formats[ext] || [];
    });

    /** Dosya seçildi mi ve format uyumlu mu kontrolü */
    readonly canConvert = computed(() => {
        return (
            this.selectedFile() !== null &&
            this.targetFormat() !== '' &&
            !this.isProcessing()
        );
    });

    /** Toplam başarılı dönüşüm sayısı */
    readonly totalConversions = computed(() => {
        return this.history().filter((r) => r.status === 'completed').length;
    });

    constructor(private http: HttpClient) {
        // Uygulama başlatıldığında desteklenen formatları çek
        this.loadSupportedFormats();
        // localStorage'dan geçmiş kayıtları yükle
        this.loadHistory();
    }

    // ─── Desteklenen Formatları Yükle ───────────────────────────────────────
    /**
     * Backend'den desteklenen format çiftlerini çeker.
     * GET /api/convert/formats → { formats: { "docx": ["pdf"], "png": ["webp", "jpg"] } }
     */
    loadSupportedFormats(): void {
        this.http
            .get<{ success: boolean; formats: FormatMap }>(
                `${this.apiUrl}/convert/formats`
            )
            .subscribe({
                next: (res) => {
                    this.supportedFormats.set(res.formats);
                    this.isOnline.set(true);
                },
                error: () => {
                    this.isOnline.set(false);
                    // Çevrimdışıyken varsayılan formatları kullan
                    this.supportedFormats.set({
                        pdf: ['png', 'jpg', 'webp'],
                        docx: ['pdf'],
                        doc: ['pdf'],
                        png: ['jpg', 'webp', 'pdf'],
                        jpg: ['png', 'webp', 'pdf'],
                        jpeg: ['png', 'webp', 'pdf'],
                        webp: ['png', 'jpg', 'pdf'],
                        bmp: ['png', 'jpg', 'webp'],
                        gif: ['png', 'jpg', 'webp'],
                        svg: ['png', 'jpg', 'webp'],
                        xlsx: ['pdf', 'csv'],
                        csv: ['xlsx'],
                        pptx: ['pdf'],
                        txt: ['pdf'],
                        rtf: ['pdf'],
                        odt: ['pdf'],
                    });
                },
            });
    }

    // ─── Dosya Seçme ───────────────────────────────────────────────────────
    /**
     * Kullanıcı bir dosya seçtiğinde veya sürükleyip bıraktığında çağrılır.
     * Dosya uzantısına göre ilk uygun hedef formatı otomatik seçer.
     */
    selectFile(file: File): void {
        this.selectedFile.set(file);

        // Mevcut hedef formatlar arasından ilk uygun olanı otomatik seç
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        const targets = this.supportedFormats()[ext] || [];
        if (targets.length > 0) {
            this.targetFormat.set(targets[0]);
        }
    }

    /** Dosya seçimini temizle */
    clearFile(): void {
        this.selectedFile.set(null);
        this.currentConversion.set(null);
    }

    // ─── Dosya Dönüştürme ──────────────────────────────────────────────────
    /**
     * Dosyayı backend'e gönderir ve dönüştürür.
     *
     * İşlem akışı:
     *   1. FormData oluştur (dosya + hedef format)
     *   2. HttpRequest ile yükleme başlat (ilerleme takibi için)
     *   3. Upload progress → signal güncelle
     *   4. Response gelince → indirme blob'unu kaydet
     *   5. Geçmişe ekle
     *
     * HttpRequest kullanımı: Normal HttpClient.post() ilerleme
     * bilgisi döndürmez. HttpRequest ile reportProgress: true
     * ayarı sayesinde upload yüzdesini takip edebiliyoruz.
     */
    convertFile(): void {
        const file = this.selectedFile();
        const target = this.targetFormat();

        if (!file || !target) return;

        this.isProcessing.set(true);

        // ─ Yeni dönüşüm kaydı oluştur ─
        const record: ConversionRecord = {
            id: crypto.randomUUID(),
            fileName: file.name,
            originalSize: file.size,
            sourceFormat: file.name.split('.').pop()?.toLowerCase() || '',
            targetFormat: target,
            status: 'uploading',
            progress: 0,
            timestamp: new Date(),
        };

        this.currentConversion.set(record);

        // ─ FormData hazırla ─
        const formData = new FormData();
        formData.append('file', file);
        formData.append('to', target);

        // ─ XMLHttpRequest kullanıyoruz ─
        // Angular HttpRequest blob/arraybuffer'da sorun çıkardı.
        // Native XHR ile hem ilerleme takibi hem de doğru binary response alıyoruz.
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${this.apiUrl}/convert`, true);
        xhr.responseType = 'arraybuffer';

        // Upload ilerleme takibi
        xhr.upload.addEventListener('progress', (event) => {
            if (event.lengthComputable) {
                const progress = Math.round((100 * event.loaded) / event.total);
                this.currentConversion.update((r) =>
                    r
                        ? {
                            ...r,
                            progress: Math.min(progress, 90),
                            status: progress < 100 ? 'uploading' : 'converting',
                        }
                        : null
                );
            }
        });

        // İstek tamamlandığında
        xhr.addEventListener('load', () => {
            if (xhr.status === 200) {
                const arrayBuffer = xhr.response as ArrayBuffer;
                const contentType = this.getMimeType(target);
                const blob = new Blob([arrayBuffer], { type: contentType });

                // PDF doğrulaması — ilk 5 byte "%PDF-" olmalı
                const header = new Uint8Array(arrayBuffer.slice(0, 5));
                const headerStr = String.fromCharCode(...header);
                console.log(
                    `[Converter] ✅ Dosya alındı: ${blob.size} bytes, type: ${blob.type}, header: ${headerStr}`
                );

                const completedRecord: ConversionRecord = {
                    ...record,
                    status: 'completed',
                    progress: 100,
                    downloadBlob: blob,
                };

                this.currentConversion.set(completedRecord);
                this.addToHistory(completedRecord);
            } else {
                // Hata — response'u text olarak oku
                let errorMsg = `HTTP ${xhr.status} hatası`;
                try {
                    const decoder = new TextDecoder();
                    const errorJson = JSON.parse(decoder.decode(xhr.response));
                    errorMsg = errorJson.message || errorJson.error || errorMsg;
                } catch { /* JSON parse edilemezse varsayılan mesaj */ }

                const failedRecord: ConversionRecord = {
                    ...record,
                    status: 'failed',
                    progress: 0,
                    errorMessage: errorMsg,
                };
                this.currentConversion.set(failedRecord);
                this.addToHistory(failedRecord);
            }
            this.isProcessing.set(false);
        });

        // Ağ hatası
        xhr.addEventListener('error', () => {
            const failedRecord: ConversionRecord = {
                ...record,
                status: 'failed',
                progress: 0,
                errorMessage: 'Sunucuya bağlanılamadı.',
            };
            this.currentConversion.set(failedRecord);
            this.addToHistory(failedRecord);
            this.isProcessing.set(false);
        });

        xhr.send(formData);
    }

    // ─── İndirme ───────────────────────────────────────────────
    /**
     * Dönüştürülmüş dosyayı indirir.
     *
     * Organizasyon tarayıcıları blob: URL'lerinden download attribute'unu
     * engelleyebilir. Bu yüzden birden fazla yöntem deniyoruz:
     *   1. navigator.msSaveBlob (Edge Legacy / IE)
     *   2. Blob URL + <a download> (standart yöntem)
     *   3. Fallback: data URI
     */
    downloadFile(record: ConversionRecord): void {
        if (!record.downloadBlob) return;

        const baseName = record.fileName.replace(/\.[^/.]+$/, '');
        const outputName = `${baseName}.${record.targetFormat}`;
        const blob = record.downloadBlob;

        // Yöntem 1: msSaveBlob (Edge Legacy, bazı kurum tarayıcıları)
        if ((navigator as any).msSaveBlob) {
            (navigator as any).msSaveBlob(blob, outputName);
            return;
        }

        // Yöntem 2: Blob'u okuyup data URI olarak indir
        // Bu yöntem blob: URL yerine gerçek dosya içeriğini kullanır
        // ve organizasyon tarayıcılarında daha güvenilirdir
        const reader = new FileReader();
        reader.onloadend = () => {
            const dataUrl = reader.result as string;
            const a = document.createElement('a');
            a.href = dataUrl;
            a.download = outputName;
            a.style.display = 'none';
            document.body.appendChild(a);
            a.click();

            setTimeout(() => {
                document.body.removeChild(a);
            }, 500);
        };
        reader.readAsDataURL(blob);
    }

    /** Format için MIME type döndür */
    private getMimeType(format: string): string {
        const mimeMap: Record<string, string> = {
            pdf: 'application/pdf',
            png: 'image/png',
            jpg: 'image/jpeg',
            jpeg: 'image/jpeg',
            webp: 'image/webp',
            gif: 'image/gif',
            bmp: 'image/bmp',
            tiff: 'image/tiff',
            svg: 'image/svg+xml',
            avif: 'image/avif',
            docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            csv: 'text/csv',
            txt: 'text/plain',
        };
        return mimeMap[format.toLowerCase()] || 'application/octet-stream';
    }

    // ─── Geçmiş Yönetimi ──────────────────────────────────────────────────
    /**
     * Yeni kaydı geçmişe ekler ve localStorage'a kaydeder.
     * En fazla 50 kayıt tutulur (hafıza optimizasyonu).
     */
    private addToHistory(record: ConversionRecord): void {
        this.history.update((list) => {
            // Blob'u kaydetmeden (localStorage'da saklanamaz)
            const persistRecord = { ...record, downloadBlob: undefined };
            const updated = [persistRecord, ...list].slice(0, 50);
            this.saveHistory(updated);
            return updated;
        });
    }

    /** Geçmişi localStorage'dan yükle */
    private loadHistory(): void {
        try {
            const data = localStorage.getItem('dk_conversion_history');
            if (data) {
                const parsed: ConversionRecord[] = JSON.parse(data);
                // Tarih string'lerini Date objesine çevir
                const records = parsed.map((r) => ({
                    ...r,
                    timestamp: new Date(r.timestamp),
                }));
                this.history.set(records);
            }
        } catch {
            // Bozuk veri varsa temizle
            localStorage.removeItem('dk_conversion_history');
        }
    }

    /** Geçmişi localStorage'a kaydet */
    private saveHistory(records: ConversionRecord[]): void {
        try {
            localStorage.setItem('dk_conversion_history', JSON.stringify(records));
        } catch {
            // localStorage dolu olabilir
        }
    }

    /** Geçmişi tamamen temizle */
    clearHistory(): void {
        this.history.set([]);
        localStorage.removeItem('dk_conversion_history');
    }

    /** Tek bir geçmiş kaydını sil */
    removeFromHistory(id: string): void {
        this.history.update((list) => {
            const updated = list.filter((r) => r.id !== id);
            this.saveHistory(updated);
            return updated;
        });
    }

    // ─── Yardımcı Metotlar ─────────────────────────────────────────────────
    /** Dosya boyutunu okunabilir formata çevirir (ör: 1.5 MB) */
    formatFileSize(bytes: number): string {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
    }

    /** Zaman farkını okunabilir formata çevirir (ör: "2 dk önce") */
    getTimeAgo(date: Date): string {
        const now = new Date();
        const diffMs = now.getTime() - new Date(date).getTime();
        const diffMin = Math.floor(diffMs / 60000);
        const diffHour = Math.floor(diffMs / 3600000);
        const diffDay = Math.floor(diffMs / 86400000);

        if (diffMin < 1) return 'Az önce';
        if (diffMin < 60) return `${diffMin} dk önce`;
        if (diffHour < 24) return `${diffHour} saat önce`;
        return `${diffDay} gün önce`;
    }
}
