import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonIcon,
    IonButtons,
    IonBadge,
    IonSpinner,
    IonChip,
    IonLabel,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
    arrowBackOutline,
    documentOutline,
    trashOutline,
    swapVerticalOutline,
    waterOutline,
    downloadOutline,
    cloudUploadOutline,
    checkmarkCircleOutline,
    refreshOutline,
    reorderThreeOutline,
    closeCircleOutline,
    saveOutline,
    eyeOutline,
} from 'ionicons/icons';

import { PdfEditorService } from '../services/pdf-editor.service';
import { ThemeService } from '../services/theme.service';

/**
 * PdfEditorPage — PDF Düzenleme Sayfası
 *
 * Özellikler:
 *   - PDF önizleme (sayfa thumbnail'ları)
 *   - Sürükle & bırak sayfa sıralama (mouse + touch)
 *   - Sayfa silme (toggle)
 *   - Filigran ekleme
 *   - Düzenlenmiş PDF'i indirme / backend'e gönderme
 *
 * Drag & Drop Implementasyonu:
 *   - Mouse: mousedown → mousemove → mouseup
 *   - Touch: touchstart → touchmove → touchend
 *   - Birleşik yönetim: pointer events kullanılmıyor (iOS uyumu için)
 *   - Sürükleme sırasında "hayalet" element oluşturulur
 *   - Drop hedefi CSS ile vurgulanır
 */
@Component({
    selector: 'app-pdf-editor',
    templateUrl: 'pdf-editor.page.html',
    styleUrls: ['pdf-editor.page.scss'],
    imports: [
        CommonModule,
        FormsModule,
        IonHeader,
        IonToolbar,
        IonTitle,
        IonContent,
        IonButton,
        IonIcon,
        IonButtons,
        IonBadge,
        IonSpinner,
        IonChip,
        IonLabel,
    ],
})
export class PdfEditorPage {
    readonly editor = inject(PdfEditorService);
    readonly theme = inject(ThemeService);
    private readonly router = inject(Router);

    /** Sürüklenen sayfa index'i */
    readonly dragIndex = signal<number | null>(null);

    /** Drop hedefi index'i */
    readonly dropTargetIndex = signal<number | null>(null);

    /** Filigran input değeri */
    watermarkValue = '';

    /** Başarı mesajı */
    readonly successMessage = signal<string>('');

    // Drag state (private)
    private isDragging = false;
    private dragStartY = 0;
    private dragElement: HTMLElement | null = null;
    private ghostElement: HTMLElement | null = null;
    private scrollContainer: HTMLElement | null = null;

    constructor() {
        addIcons({
            'arrow-back-outline': arrowBackOutline,
            'document-outline': documentOutline,
            'trash-outline': trashOutline,
            'swap-vertical-outline': swapVerticalOutline,
            'water-outline': waterOutline,
            'download-outline': downloadOutline,
            'cloud-upload-outline': cloudUploadOutline,
            'checkmark-circle-outline': checkmarkCircleOutline,
            'refresh-outline': refreshOutline,
            'reorder-three-outline': reorderThreeOutline,
            'close-circle-outline': closeCircleOutline,
            'save-outline': saveOutline,
            'eye-outline': eyeOutline,
        });
    }

    // ─── Dosya Seçme ───────────────────────────────────────────
    openFilePicker(): void {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.pdf';
        input.addEventListener('change', (e: Event) => {
            const target = e.target as HTMLInputElement;
            if (target.files && target.files.length > 0) {
                this.editor.loadPdf(target.files[0]);
            }
        });
        input.click();
    }

    onDropzoneDragOver(event: DragEvent): void {
        event.preventDefault();
    }

    onDropzoneDrop(event: DragEvent): void {
        event.preventDefault();
        const files = event.dataTransfer?.files;
        if (files && files.length > 0 && files[0].type === 'application/pdf') {
            this.editor.loadPdf(files[0]);
        }
    }

    // ─── Filigran ──────────────────────────────────────────────
    onWatermarkChange(event: any): void {
        const value = event.detail?.value || event.target?.value || '';
        this.watermarkValue = value;
        this.editor.watermarkText.set(value);
    }

    // ─── Sürükle & Bırak (Mouse + Touch) ──────────────────────
    /**
     * Sürükleme başlangıcı — hem mouse hem touch destekler.
     *
     * Algoritma:
     *   1. Başlangıç Y konumunu kaydet
     *   2. Sürüklenen element'i "ghost" kopyası oluştur
     *   3. Orijinal elementi yarı-şeffaf yap
     *   4. mousemove/touchmove dinleyicileri ekle
     */
    onDragStart(event: MouseEvent | TouchEvent, index: number): void {
        const target = (event.target as HTMLElement).closest('.page-card') as HTMLElement;
        if (!target) return;

        event.preventDefault();

        this.isDragging = true;
        this.dragIndex.set(index);
        this.dragElement = target;
        this.dragStartY = this.getClientY(event);

        // Scroll container'ı bul
        const ionContent = document.querySelector('ion-content');
        this.scrollContainer = ionContent?.shadowRoot?.querySelector('.inner-scroll') as HTMLElement
            || ionContent as HTMLElement;

        // Ghost element oluştur
        this.ghostElement = target.cloneNode(true) as HTMLElement;
        this.ghostElement.classList.add('drag-ghost');
        this.ghostElement.style.position = 'fixed';
        this.ghostElement.style.left = target.getBoundingClientRect().left + 'px';
        this.ghostElement.style.top = target.getBoundingClientRect().top + 'px';
        this.ghostElement.style.width = target.offsetWidth + 'px';
        this.ghostElement.style.zIndex = '9999';
        this.ghostElement.style.pointerEvents = 'none';
        document.body.appendChild(this.ghostElement);

        // Orijinal elementi işaretle
        target.classList.add('dragging');

        // Event listeners ekle
        const moveHandler = (e: MouseEvent | TouchEvent) => this.onDragMove(e);
        const endHandler = (e: MouseEvent | TouchEvent) => {
            this.onDragEnd(e);
            document.removeEventListener('mousemove', moveHandler);
            document.removeEventListener('mouseup', endHandler);
            document.removeEventListener('touchmove', moveHandler);
            document.removeEventListener('touchend', endHandler);
        };

        document.addEventListener('mousemove', moveHandler, { passive: false });
        document.addEventListener('mouseup', endHandler);
        document.addEventListener('touchmove', moveHandler, { passive: false });
        document.addEventListener('touchend', endHandler);
    }

    /**
     * Sürükleme hareketi — ghost'u takip ettir ve
     * hangi kartın üzerinde olduğumuzu hesapla.
     */
    private onDragMove(event: MouseEvent | TouchEvent): void {
        if (!this.isDragging || !this.ghostElement) return;

        event.preventDefault();

        const clientY = this.getClientY(event);
        const deltaY = clientY - this.dragStartY;

        // Ghost'u hareket ettir
        if (this.dragElement) {
            const rect = this.dragElement.getBoundingClientRect();
            this.ghostElement.style.top = (rect.top + deltaY) + 'px';
        }

        // Drop hedefini hesapla
        const cards = Array.from(document.querySelectorAll('.page-card:not(.dragging)'));
        let targetIdx = this.dragIndex();

        for (let i = 0; i < cards.length; i++) {
            const cardRect = cards[i].getBoundingClientRect();
            const cardMid = cardRect.top + cardRect.height / 2;

            if (clientY < cardMid) {
                targetIdx = i;
                break;
            }
            targetIdx = i + 1;
        }

        this.dropTargetIndex.set(targetIdx);
    }

    /**
     * Sürükleme bitişi — sayfaları yeniden sırala.
     */
    private onDragEnd(_event: MouseEvent | TouchEvent): void {
        if (!this.isDragging) return;

        const fromIndex = this.dragIndex();
        const toIndex = this.dropTargetIndex();

        // Sayfa taşı
        if (fromIndex !== null && toIndex !== null && fromIndex !== toIndex) {
            this.editor.movePage(fromIndex, toIndex > fromIndex ? toIndex - 1 : toIndex);
        }

        // Temizlik
        if (this.ghostElement) {
            this.ghostElement.remove();
            this.ghostElement = null;
        }
        if (this.dragElement) {
            this.dragElement.classList.remove('dragging');
            this.dragElement = null;
        }

        this.isDragging = false;
        this.dragIndex.set(null);
        this.dropTargetIndex.set(null);
    }

    /** Mouse/Touch event'ten Y koordinatını al */
    private getClientY(event: MouseEvent | TouchEvent): number {
        if ('touches' in event) {
            return event.touches[0]?.clientY || event.changedTouches[0]?.clientY || 0;
        }
        return event.clientY;
    }

    // ─── Sayfa İşlemleri ───────────────────────────────────────
    toggleDelete(pageNumber: number, event: Event): void {
        event.stopPropagation();
        this.editor.toggleDeletePage(pageNumber);
    }

    // ─── Kaydetme / İndirme ────────────────────────────────────
    async downloadPdf(): Promise<void> {
        await this.editor.downloadModifiedPdf();
        this.successMessage.set('PDF indirildi!');
        setTimeout(() => this.successMessage.set(''), 3000);
    }

    async savePdf(): Promise<void> {
        const result = await this.editor.saveToBackend();
        this.successMessage.set(result.message);
        setTimeout(() => this.successMessage.set(''), 3000);
    }

    // ─── Navigasyon ────────────────────────────────────────────
    goBack(): void {
        this.editor.reset();
        this.router.navigate(['/home']);
    }

    resetEditor(): void {
        this.editor.reset();
        this.watermarkValue = '';
        this.successMessage.set('');
    }
}
