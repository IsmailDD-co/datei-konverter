import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor Yapılandırması
 *
 * Bu dosya Capacitor'un native platform davranışlarını belirler:
 *   - appId: Play Store / App Store için benzersiz bundle ID
 *   - appName: Uygulamanın kullanıcıya gösterilen adı
 *   - webDir: ng build çıktı dizini (Ionic'te varsayılan: 'www')
 *   - server: Development sırasında live reload için backend URL
 *
 * Capacitor, web uygulamasını native bir WebView içinde çalıştırır.
 * Angular build çıktısı (www/) Android/iOS projesine kopyalanır.
 */
const config: CapacitorConfig = {
  appId: 'com.dateikonverter.app',
  appName: 'DateiKonverter',
  webDir: 'www',

  // Native cihazda çalışırken live reload
  // Production build için bu bölümü kaldırın
  server: {
    // Android emülatöründe localhost yerine 10.0.2.2 kullanılır
    // Gerçek cihazda bilgisayarınızın IP'sini yazın
    androidScheme: 'https',
    cleartext: true, // HTTP isteklerine izin ver (development)
  },

  plugins: {
    // Status bar özelleştirmesi (native'de)
    StatusBar: {
      style: 'DARK',          // Koyu status bar
      backgroundColor: '#0f0f1a',
    },
    // Klavye davranışı
    Keyboard: {
      resize: 'body',         // Klavye açıldığında body'yi yeniden boyutlandır
      resizeOnFullScreen: true,
    },
  },
};

export default config;
