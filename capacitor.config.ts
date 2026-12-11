import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.dbar.marmitaapp',
  appName: 'Marmita App',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#FAF7F2',
    scrollEnabled: true,
  },
};

export default config;
