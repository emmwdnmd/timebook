import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.neonledger.offline',
  appName: '时光记本',
  webDir: 'dist',
  backgroundColor: '#F5ECE0',
  android: {
    allowMixedContent: false,
    backgroundColor: '#F5ECE0',
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#F5ECE0',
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
