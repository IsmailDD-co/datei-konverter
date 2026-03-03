import { Component, inject, signal, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonIcon,
  IonSelect,
  IonSelectOption,
  IonProgressBar,
  IonBadge,
  IonChip,
  IonLabel,
  IonList,
  IonItem,
  IonItemSliding,
  IonItemOptions,
  IonItemOption,
  IonButtons,
  IonNote,
  IonSpinner,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  cloudUploadOutline,
  documentOutline,
  imageOutline,
  swapHorizontalOutline,
  downloadOutline,
  trashOutline,
  moonOutline,
  sunnyOutline,
  checkmarkCircleOutline,
  closeCircleOutline,
  timeOutline,
  refreshOutline,
  sparklesOutline,
  statsChartOutline,
  folderOpenOutline,
  warningOutline,
  chevronDownOutline,
  colorPaletteOutline,
} from 'ionicons/icons';

import { ConverterService, ConversionRecord } from '../services/converter.service';
import { ThemeService } from '../services/theme.service';

/**
 * HomePage — DateiKonverter Ana Dashboard Sayfası
 *
 * Bu bileşen, dosya dönüştürme uygulamasının ana arayüzüdür.
 * Tüm kullanıcı etkileşimleri burada gerçekleşir:
 *
 *   1. Dosya Yükleme Alanı (Drag & Drop + Tıklama)
 *      - Kullanıcı dosyayı sürükleyip bırakabilir
 *      - Veya tıklayarak dosya seçici açabilir
 *
 *   2. Format Seçimi
 *      - Kaynak dosyaya göre uyumlu formatlar gösterilir
 *      - Backend'den çekilen format haritası kullanılır
 *
 *   3. Dönüştürme İlerlemesi
 *      - Yükleme + dönüştürme aşamaları progress bar ile gösterilir
 *      - Gerçek zamanlı yüzde takibi (HttpRequest reportProgress)
 *
 *   4. Dönüşüm Geçmişi
 *      - Son 50 dönüşüm localStorage'da tutulur
 *      - Kaydır-sil (swipe to delete) özelliği
 *
 *   5. Tema Değiştirme
 *      - Dark/Light mode toggle
 *
 * Angular Signals kullanarak state değişikliklerini izler,
 * template'in sadece değişen kısımları yeniden render edilir.
 */
@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonIcon,
    IonSelect,
    IonSelectOption,
    IonProgressBar,
    IonBadge,
    IonChip,
    IonLabel,
    IonList,
    IonItem,
    IonItemSliding,
    IonItemOptions,
    IonItemOption,
    IonButtons,
    IonNote,
    IonSpinner,
  ],
})
export class HomePage {
  // ─── Servis Enjeksiyonu (inject() fonksiyonu) ───────────────────────
  // Angular'ın yeni inject() API'si — constructor injection'a alternatif.
  // Daha temiz ve fonksiyonel bir yaklaşım.
  readonly converter = inject(ConverterService);
  readonly theme = inject(ThemeService);

  /** Drag & Drop alanına sürükleniyor mu? (görsel geri bildirim için) */
  readonly isDragOver = signal(false);

  /** Gizli file input referansı için */
  private fileInput: HTMLInputElement | null = null;

  constructor() {
    // İkon'ları kaydet — tree-shaking için sadece kullanılanları import ediyoruz
    addIcons({
      'cloud-upload-outline': cloudUploadOutline,
      'document-outline': documentOutline,
      'image-outline': imageOutline,
      'swap-horizontal-outline': swapHorizontalOutline,
      'download-outline': downloadOutline,
      'trash-outline': trashOutline,
      'moon-outline': moonOutline,
      'sunny-outline': sunnyOutline,
      'checkmark-circle-outline': checkmarkCircleOutline,
      'close-circle-outline': closeCircleOutline,
      'time-outline': timeOutline,
      'refresh-outline': refreshOutline,
      'sparkles-outline': sparklesOutline,
      'stats-chart-outline': statsChartOutline,
      'folder-open-outline': folderOpenOutline,
      'warning-outline': warningOutline,
      'chevron-down-outline': chevronDownOutline,
      'color-palette-outline': colorPaletteOutline,
    });
  }

  // ─── Drag & Drop Olayları ───────────────────────────────────────────
  /**
   * Dosya sürüklenip dropzone üzerine geldiğinde çağrılır.
   * Varsayılan davranışı engelleyip görsel geri bildirim veriyoruz.
   */
  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(true);
  }

  /** Dosya dropzone'dan ayrıldığında */
  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
  }

  /**
   * Dosya bırakıldığında — DataTransfer API'si ile dosyayı al.
   * Sadece ilk dosya işlenir (tekli dönüşüm).
   */
  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.converter.selectFile(files[0]);
    }
  }

  // ─── Dosya Seçme (Tıklama ile) ─────────────────────────────────────
  /**
   * Dropzone tıklandığında gizli file input'u tetikle.
   * Bu teknik tüm platformlarda (web, Android, iOS) çalışır.
   */
  openFilePicker(): void {
    if (!this.fileInput) {
      this.fileInput = document.createElement('input');
      this.fileInput.type = 'file';
      this.fileInput.accept = this.getAcceptString();
      this.fileInput.addEventListener('change', (e: Event) => {
        const input = e.target as HTMLInputElement;
        if (input.files && input.files.length > 0) {
          this.converter.selectFile(input.files[0]);
        }
      });
    }
    this.fileInput.click();
  }

  /** File input için accept string oluştur */
  private getAcceptString(): string {
    const formats = this.converter.supportedFormats();
    const extensions = Object.keys(formats).map((f) => `.${f}`);
    return extensions.join(',') || '*';
  }

  // ─── Format Seçimi ─────────────────────────────────────────────────
  /** Hedef format değiştiğinde */
  onFormatChange(event: CustomEvent): void {
    this.converter.targetFormat.set(event.detail.value);
  }

  // ─── Dönüştürme İşlemi ────────────────────────────────────────────
  /** Dönüştürmeyi başlat */
  startConversion(): void {
    this.converter.convertFile();
  }

  // ─── İndirme ──────────────────────────────────────────────────────
  /** Dönüştürülmüş dosyayı indir */
  downloadResult(): void {
    const current = this.converter.currentConversion();
    if (current) {
      this.converter.downloadFile(current);
    }
  }

  // ─── Yardımcı Fonksiyonlar ────────────────────────────────────────
  /** Format için ikon adı döndür */
  getFormatIcon(format: string): string {
    const imageFormats = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'tiff'];
    return imageFormats.includes(format) ? 'image-outline' : 'document-outline';
  }

  /** Durum için renk döndür */
  getStatusColor(status: string): string {
    switch (status) {
      case 'completed':
        return 'success';
      case 'failed':
        return 'danger';
      case 'converting':
      case 'uploading':
        return 'primary';
      default:
        return 'medium';
    }
  }

  /** Durum için Türkçe metin döndür */
  getStatusText(status: string): string {
    switch (status) {
      case 'uploading':
        return 'Yükleniyor...';
      case 'converting':
        return 'Dönüştürülüyor...';
      case 'completed':
        return 'Tamamlandı';
      case 'failed':
        return 'Başarısız';
      default:
        return status;
    }
  }

  /** Durum için ikon adı döndür */
  getStatusIcon(status: string): string {
    switch (status) {
      case 'completed':
        return 'checkmark-circle-outline';
      case 'failed':
        return 'close-circle-outline';
      default:
        return 'time-outline';
    }
  }

  /** Format adını büyük harfle göster */
  formatUpper(format: string): string {
    return format.toUpperCase();
  }
}
