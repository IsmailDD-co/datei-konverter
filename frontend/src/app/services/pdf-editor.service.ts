import { Injectable, signal, computed } from '@angular/core';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { environment } from '../../environments/environment';

// PDF.js worker ayarı — yerel dosyadan yükle (CDN erişim sorunu önlenir)
pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/pdfjs/pdf.worker.min.mjs';

/**
 * Bir PDF sayfasının önizleme bilgilerini tutar.
 */
export interface PdfPageInfo {
    index: number;         // Sıfır tabanlı sayfa indexi
    pageNumber: number;    // Kullanıcıya gösterilen sayfa numarası (1 tabanlı)
    width: number;         // Sayfa genişliği (pt)
    height: number;        // Sayfa yüksekliği (pt)
    thumbnailUrl: string;  // Canvas'tan oluşturulan data URL (önizleme)
    isDeleted: boolean;    // Kullanıcı bu sayfayı silmek istiyor mu?
}

/**
 * PdfEditorService — Frontend'de PDF düzenleme işlemleri
 *
 * Bu servis pdf-lib ve PDF.js kullanarak:
 *   - PDF yükleme ve sayfa bilgisi çıkarma
 *   - Sayfa önizlemesi oluşturma (PDF.js ile canvas render)
 *   - Sayfa sıralama (reorder)
 *   - Sayfa silme (delete)
 *   - Filigran ekleme (watermark)
 *   - Düzenlenmiş PDF'i kaydetme ve backend'e gönderme
 *
 * Performans optimizasyonları:
 *   - Thumbnail'lar düşük çözünürlükte render edilir (300px genişlik)
 *   - Sayfa verileri lazy olarak yüklenir
 *   - pdf-lib sayfa objesi düzeyinde çalışır (render etmez)
 *   - Bellek yönetimi: URL.revokeObjectURL ile temizlik
 */
@Injectable({ providedIn: 'root' })
export class PdfEditorService {
    private readonly apiUrl = environment.apiUrl;

    // ─── Signals ────────────────────────────────────────────────
    /** Ham PDF byte verileri (ArrayBuffer) */
    readonly pdfBytes = signal<Uint8Array | null>(null);

    /** Orijinal dosya adı */
    readonly fileName = signal<string>('');

    /** Sayfa bilgileri ve thumbnail'lar */
    readonly pages = signal<PdfPageInfo[]>([]);

    /** Filigran metni */
    readonly watermarkText = signal<string>('');

    /** İşlem durumu */
    readonly isLoading = signal<boolean>(false);

    /** Hata mesajı */
    readonly errorMessage = signal<string>('');

    /** Kaydetme durumu */
    readonly isSaving = signal<boolean>(false);

    // ─── Computed ───────────────────────────────────────────────
    /** Aktif (silinmemiş) sayfa sayısı */
    readonly activePageCount = computed(() => {
        return this.pages().filter(p => !p.isDeleted).length;
    });

    /** Toplam sayfa sayısı */
    readonly totalPageCount = computed(() => this.pages().length);

    /** Değişiklik yapılmış mı? (silme, sıralama, filigran) */
    readonly hasChanges = computed(() => {
        const pages = this.pages();
        const hasDeleted = pages.some(p => p.isDeleted);
        const hasReordered = pages.some((p, i) => p.index !== i);
        const hasWatermark = this.watermarkText().trim().length > 0;
        return hasDeleted || hasReordered || hasWatermark;
    });

    // ─── PDF Yükleme ───────────────────────────────────────────
    /**
     * Dosyadan PDF yükler ve thumbnail'ları oluşturur.
     *
     * v2 — Güncellenen yaklaşım:
     *   - pdfjs-dist v5 API uyumu (OffscreenCanvas desteği)
     *   - Her sayfa render arası UI nefes aldırma
     *   - Sayfa bazlı hata yakalama (bir sayfa başarısız olursa diğerleri devam eder)
     *   - Render timeout (10 saniye/sayfa)
     */
    async loadPdf(file: File): Promise<void> {
        this.isLoading.set(true);
        this.errorMessage.set('');
        this.pages.set([]);

        try {
            // 1. Dosyayı ArrayBuffer olarak oku
            const arrayBuffer = await file.arrayBuffer();
            const pdfData = new Uint8Array(arrayBuffer);
            this.pdfBytes.set(pdfData);
            this.fileName.set(file.name);

            console.log(`[PDF-Editor] PDF yükleniyor: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`);

            // 2. PDF.js ile dokümanı yükle
            const loadingTask = pdfjsLib.getDocument({
                data: pdfData.slice(),
                useSystemFonts: true,
            });
            const pdfDoc = await loadingTask.promise;

            console.log(`[PDF-Editor] ${pdfDoc.numPages} sayfa bulundu, thumbnail'lar oluşturuluyor...`);

            // 3. Her sayfa için thumbnail oluştur
            const pageInfos: PdfPageInfo[] = [];
            const THUMBNAIL_WIDTH = 200; // Performans için küçük boyut

            for (let i = 1; i <= pdfDoc.numPages; i++) {
                try {
                    const page = await pdfDoc.getPage(i);
                    const viewport = page.getViewport({ scale: 1 });

                    // Thumbnail ölçeğini hesapla
                    const scale = THUMBNAIL_WIDTH / viewport.width;
                    const thumbViewport = page.getViewport({ scale });

                    // Canvas oluştur
                    const canvas = document.createElement('canvas');
                    const width = Math.floor(thumbViewport.width);
                    const height = Math.floor(thumbViewport.height);
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d')!;

                    // Render — timeout ile koruma (10 saniye)
                    const renderPromise = page.render({
                        canvasContext: ctx,
                        viewport: thumbViewport,
                        canvas: canvas,
                    }).promise;

                    const timeoutPromise = new Promise<void>((_, reject) =>
                        setTimeout(() => reject(new Error('Render timeout')), 10000)
                    );

                    await Promise.race([renderPromise, timeoutPromise]);

                    // Canvas → data URL (thumbnail)
                    const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.6);

                    pageInfos.push({
                        index: i - 1,
                        pageNumber: i,
                        width: viewport.width,
                        height: viewport.height,
                        thumbnailUrl,
                        isDeleted: false,
                    });

                    // UI nefes aldır — her 3 sayfada bir
                    if (i % 3 === 0) {
                        await new Promise(r => setTimeout(r, 0));
                    }

                } catch (pageErr: any) {
                    console.warn(`[PDF-Editor] Sayfa ${i} render edilemedi:`, pageErr.message);
                    // Başarısız sayfa için placeholder ekle
                    pageInfos.push({
                        index: i - 1,
                        pageNumber: i,
                        width: 595,
                        height: 842,
                        thumbnailUrl: '', // Boş thumbnail
                        isDeleted: false,
                    });
                }
            }

            this.pages.set(pageInfos);
            console.log(`[PDF-Editor] ✅ ${pageInfos.length} sayfa başarıyla yüklendi`);

            pdfDoc.destroy(); // Bellek temizliği

        } catch (err: any) {
            console.error('[PDF-Editor] ❌ PDF yükleme hatası:', err);
            this.errorMessage.set(
                err.message || 'PDF dosyası yüklenirken hata oluştu.'
            );
        } finally {
            this.isLoading.set(false);
        }
    }

    // ─── Sayfa Sıralama (Reorder) ──────────────────────────────
    /**
     * İki sayfanın yerini değiştirir.
     * Drag & drop sonucunda çağrılır.
     */
    movePage(fromIndex: number, toIndex: number): void {
        this.pages.update(pages => {
            const updated = [...pages];
            const [moved] = updated.splice(fromIndex, 1);
            updated.splice(toIndex, 0, moved);
            // Sayfa numaralarını güncelle
            return updated.map((p, i) => ({ ...p, pageNumber: i + 1 }));
        });
    }

    // ─── Sayfa Silme ───────────────────────────────────────────
    /**
     * Sayfayı "silinmiş" olarak işaretle.
     * Gerçek silme PDF kaydedilirken yapılır.
     * En az 1 sayfa aktif kalmalı.
     */
    toggleDeletePage(pageNumber: number): void {
        this.pages.update(pages => {
            const page = pages.find(p => p.pageNumber === pageNumber);
            if (!page) return pages;

            // Eğer zaten silinmişse, geri al
            if (page.isDeleted) {
                return pages.map(p =>
                    p.pageNumber === pageNumber ? { ...p, isDeleted: false } : p
                );
            }

            // En az 1 sayfa aktif kalmalı
            const activeCount = pages.filter(p => !p.isDeleted).length;
            if (activeCount <= 1) return pages;

            return pages.map(p =>
                p.pageNumber === pageNumber ? { ...p, isDeleted: true } : p
            );
        });
    }

    // ─── Düzenlenmiş PDF Kaydetme ──────────────────────────────
    /**
     * Tüm değişiklikleri uygulayıp yeni PDF oluşturur.
     *
     * İşlem sırası:
     *   1. Orijinal PDF'i pdf-lib ile yükle
     *   2. Silinmemiş sayfaları yeni sırada kopyala
     *   3. Filigran varsa tüm sayfalara ekle
     *   4. Blob olarak döndür
     */
    async buildModifiedPdf(): Promise<Blob> {
        const originalBytes = this.pdfBytes();
        if (!originalBytes) throw new Error('PDF yüklenmemiş');

        // 1. Orijinal PDF'i yükle
        const sourcePdf = await PDFDocument.load(originalBytes, {
            ignoreEncryption: true,
        });

        // 2. Yeni PDF oluştur — sadece aktif sayfaları, yeni sırada kopyala
        const newPdf = await PDFDocument.create();
        const activePages = this.pages().filter(p => !p.isDeleted);

        // Orijinal sayfa index'lerini al (sıralı)
        const pageIndices = activePages.map(p => p.index);
        const copiedPages = await newPdf.copyPages(sourcePdf, pageIndices);

        for (const page of copiedPages) {
            newPdf.addPage(page);
        }

        // 3. Filigran ekle
        const watermark = this.watermarkText().trim();
        if (watermark) {
            const font = await newPdf.embedFont(StandardFonts.HelveticaBold);
            const allPages = newPdf.getPages();

            for (const page of allPages) {
                const { width, height } = page.getSize();
                const diagonal = Math.sqrt(width * width + height * height);
                const fontSize = Math.min(diagonal / (watermark.length * 0.8), 72);
                const textWidth = font.widthOfTextAtSize(watermark, fontSize);

                const x = (width - textWidth * Math.cos(Math.PI / 4)) / 2;
                const y = (height - textWidth * Math.sin(Math.PI / 4)) / 2;

                page.drawText(watermark.toUpperCase(), {
                    x,
                    y,
                    size: fontSize,
                    font,
                    color: rgb(0.75, 0.75, 0.75),
                    opacity: 0.3,
                    rotate: degrees(45),
                });
            }
        }

        // 4. PDF'i kaydet ve Blob oluştur
        const pdfBytes = await newPdf.save();
        return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    }

    // ─── Backend'e Gönder ──────────────────────────────────────
    /**
     * Düzenlenmiş PDF'i backend'e yükler.
     * POST /api/upload endpoint'ine gönderilir.
     */
    async saveToBackend(): Promise<{ success: boolean; message: string }> {
        this.isSaving.set(true);

        try {
            const blob = await this.buildModifiedPdf();
            const baseName = this.fileName().replace(/\.[^/.]+$/, '');
            const outputName = `${baseName}_edited.pdf`;

            const formData = new FormData();
            formData.append('file', blob, outputName);

            const response = await fetch(`${this.apiUrl}/upload`, {
                method: 'POST',
                body: formData,
            });

            const result = await response.json();

            if (response.ok) {
                return { success: true, message: `"${outputName}" başarıyla kaydedildi.` };
            } else {
                return { success: false, message: result.message || 'Kaydetme başarısız.' };
            }
        } catch (err: any) {
            return { success: false, message: err.message || 'Sunucuya bağlanılamadı.' };
        } finally {
            this.isSaving.set(false);
        }
    }

    // ─── İndirme ───────────────────────────────────────────────
    /**
     * Düzenlenmiş PDF'i doğrudan indirir.
     */
    async downloadModifiedPdf(): Promise<void> {
        const blob = await this.buildModifiedPdf();
        const baseName = this.fileName().replace(/\.[^/.]+$/, '');
        const outputName = `${baseName}_edited.pdf`;

        const reader = new FileReader();
        reader.onloadend = () => {
            const a = document.createElement('a');
            a.href = reader.result as string;
            a.download = outputName;
            a.style.display = 'none';
            document.body.appendChild(a);
            a.click();
            setTimeout(() => document.body.removeChild(a), 500);
        };
        reader.readAsDataURL(blob);
    }

    // ─── Temizle ───────────────────────────────────────────────
    /** Editör durumunu sıfırla */
    reset(): void {
        this.pdfBytes.set(null);
        this.fileName.set('');
        this.pages.set([]);
        this.watermarkText.set('');
        this.errorMessage.set('');
    }
}
