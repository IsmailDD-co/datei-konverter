import { Injectable, signal, effect } from '@angular/core';

/**
 * ThemeService — Karanlık/Aydınlık tema yönetimi.
 *
 * Üç kaynak kontrol edilir (öncelik sırasıyla):
 *   1. Kullanıcının tercih ettiği tema (localStorage)
 *   2. Sistem tercihi (prefers-color-scheme media query)
 *   3. Varsayılan: dark mode
 *
 * Ionic'in kendi dark mode sistemi `dark.system.css` ile çalışır.
 * Biz burada `document.body` üzerine class ekleyerek özelleştirme yapıyoruz.
 *
 * Angular effect() kullanarak signal değiştiğinde otomatik olarak
 * DOM ve localStorage güncellenir.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
    /** Tema durumu signal'ı — true ise dark mode aktif */
    readonly isDark = signal<boolean>(this.getInitialTheme());

    constructor() {
        // effect(): Signal değiştiğinde otomatik çalışan yan etki (side effect).
        // isDark signal'ı her değiştiğinde body class ve localStorage güncellenir.
        effect(() => {
            const dark = this.isDark();
            document.body.classList.toggle('dark', dark);
            localStorage.setItem('dk_theme', dark ? 'dark' : 'light');
        });
    }

    /** Temayı değiştir (toggle) */
    toggle(): void {
        this.isDark.update((v) => !v);
    }

    /** Başlangıç temasını belirle */
    private getInitialTheme(): boolean {
        const stored = localStorage.getItem('dk_theme');
        if (stored) return stored === 'dark';

        // Sistem tercihini kontrol et
        return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
}
