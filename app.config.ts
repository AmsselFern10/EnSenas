import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'EnSeñas',
  slug: 'ensenas-lsn',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'ensenas',
  userInterfaceStyle: 'automatic',
  icon: './assets/media/icono_app.png',
  android: {
    package: 'com.ensenas.lsn',
    adaptiveIcon: {
      foregroundImage: './assets/media/icono_app_adaptativo.png',
      backgroundColor: '#0B6E68',
    },
    permissions: ['android.permission.CAMERA'],
  },
  plugins: [
    'expo-router',
    'expo-font',
    'expo-secure-store',
    'expo-video',
    'expo-audio',
    'expo-notifications',
    'expo-web-browser',
    'expo-status-bar',
    [
      'expo-splash-screen',
      {
        image: './assets/media/icono_splash.png',
        resizeMode: 'contain',
        backgroundColor: '#F7F8F6',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
});
