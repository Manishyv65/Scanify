import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.scanify.app',
  appName: 'Scanify',
  webDir: 'dist',

  android: {
    allowMixedContent: false,
    backgroundColor: '#020617',
  },

  plugins: {
    // ✅ ADD THIS (CRITICAL)
    GoogleAuth: {
      scopes: ["profile", "email"],
      serverClientId: "1079702298438-7dqqlfbqpltnc72521t70kr9b810kjiv.apps.googleusercontent.com",
      forceCodeForRefreshToken: true,
    },
  },
};


export default config;