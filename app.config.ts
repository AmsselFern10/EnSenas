import { ExpoConfig, ConfigContext } from 'expo/config';
import { withAppBuildGradle, withProjectBuildGradle } from 'expo/config-plugins';

const WINDOWS_CMAKE_MARKER = '// EnSenas: Windows short CMake staging';
const WINDOWS_AUTOLINKED_MARKER = '// EnSenas: Windows short autolinked CMake dirs';
const WINDOWS_SUBPROJECTS_CMAKE_MARKER =
  '// EnSenas: Windows short CMake staging for Android library subprojects';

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

const WINDOWS_SUBPROJECTS_CMAKE_SNIPPET = `
${WINDOWS_SUBPROJECTS_CMAKE_MARKER} (evita MAX_PATH 260 en RelWithDebInfo)
if (System.getProperty('os.name').toLowerCase().contains('windows')) {
  subprojects { sub ->
    sub.plugins.withId('com.android.library') {
      sub.androidComponents.finalizeDsl { dsl ->
        def cmakeExt = dsl.externalNativeBuild?.cmake
        if (cmakeExt != null && cmakeExt.path != null) {
          cmakeExt.buildStagingDirectory = sub.file("C:/cxx/\${sub.name}")
        }
      }
    }
  }
}
`;

function withShortAutolinkedCmakeDirs(expoConfig: ExpoConfig): ExpoConfig {
  const withApp = withAppBuildGradle(expoConfig, (cfg) => {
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

  return withProjectBuildGradle(withApp, (cfg) => {
    if (
      cfg.modResults.language === 'groovy' &&
      !cfg.modResults.contents.includes(WINDOWS_SUBPROJECTS_CMAKE_MARKER)
    ) {
      cfg.modResults.contents = `${cfg.modResults.contents.trimEnd()}\n${WINDOWS_SUBPROJECTS_CMAKE_SNIPPET}`;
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
      'android.permission.POST_NOTIFICATIONS',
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
    ['react-native-fast-tflite', { enableAndroidGpuLibraries: false }],
    './plugins/withEnSenasCamera',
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
