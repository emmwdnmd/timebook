import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.neonledger.offline',
  appName: '时光记本',
  webDir: 'dist',
  backgroundColor: '#F3F6FB',
  android: {
    allowMixedContent: false,
    backgroundColor: '#F3F6FB',
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#F3F6FB',
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
  plugins: {
    CapacitorHttp: {
      enabled: false,
    },
  },
};

export default config;
