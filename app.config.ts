import { ExpoConfig, ConfigContext } from 'expo/config';
import { withAppBuildGradle } from 'expo/config-plugins';

const WINDOWS_CMAKE_MARKER = '// EnSenas: Windows short CMake staging';
const WINDOWS_AUTOLINKED_MARKER = '// EnSenas: Windows short autolinked CMake dirs';

const WINDOWS_APP_CMAKE_SNIPPET = `    ${WINDOWS_CMAKE_MARKER}
    if (System.getProperty('os.name').toLowerCase().contains('windows')) {
        externalNativeBuild {
            cmake {
                buildStagingDirectory = file('C:/cxx/app')
            }
        }
    }
`;

const WINDOWS_AUTOLINKED_SNIPPET = `
${WINDOWS_AUTOLINKED_MARKER} (evita límite 260 chars de Ninja en Windows)
if (System.getProperty('os.name').toLowerCase().contains('windows')) {
    tasks.matching { it.name.startsWith('configureCMake') }.configureEach {
        doFirst {
            def cmakeFile = layout.buildDirectory.file('generated/autolinking/src/main/jni/Android-autolinking.cmake').get().asFile
            if (cmakeFile.exists()) {
                def text = cmakeFile.getText('UTF-8')
                def idx = 0
                def updated = text.replaceAll(/\\b[A-Za-z0-9_]+_autolinked_build\\b/) { "ab\${idx++}" }
                if (updated != text) {
                    cmakeFile.setText(updated, 'UTF-8')
                }
            }
        }
    }
}
`;

function withShortAutolinkedCmakeDirs(expoConfig: ExpoConfig): ExpoConfig {
  return withAppBuildGradle(expoConfig, (cfg) => {
    if (cfg.modResults.language === 'groovy') {
      if (!cfg.modResults.contents.includes(WINDOWS_CMAKE_MARKER)) {
        cfg.modResults.contents = cfg.modResults.contents.replace(
          /(\n\s*androidResources\s*\{)/,
          `\n${WINDOWS_APP_CMAKE_SNIPPET}$1`,
        );
      }
      if (!cfg.modResults.contents.includes(WINDOWS_AUTOLINKED_MARKER)) {
        cfg.modResults.contents = `${cfg.modResults.contents.trimEnd()}\n${WINDOWS_AUTOLINKED_SNIPPET}`;
      }
    }
    return cfg;
  });
}

export default ({ config }: ConfigContext): ExpoConfig =>
  withShortAutolinkedCmakeDirs({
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
    permissions: [
      'android.permission.CAMERA',
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION',
    ],
  },
  plugins: [
    'expo-router',
    'expo-font',
    'expo-secure-store',
    'expo-video',
    'expo-audio',
    'expo-location',
    'expo-notifications',
    'expo-web-browser',
    'expo-sharing',
    'expo-status-bar',
    [
      'expo-splash-screen',
      {
        image: './assets/media/icono_splash.png',
        resizeMode: 'contain',
        backgroundColor: '#F7F8F6',
        dark: {
          image: './assets/media/icono_splash.png',
          resizeMode: 'contain',
          backgroundColor: '#0B1120',
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  });
