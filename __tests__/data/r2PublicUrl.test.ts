import {
  buildR2PublicUrl,
  resolveR2BucketBaseUrl,
  sanitizeR2ObjectPath,
} from '@/data/local/r2PublicUrl';

describe('r2PublicUrl — resolución segura de URLs públicas de Cloudflare R2', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      EXPO_PUBLIC_R2_MEDIA_URL: 'https://pub-media.r2.dev/',
      EXPO_PUBLIC_R2_MODELS_URL: 'https://pub-models.r2.dev',
      EXPO_PUBLIC_R2_RESOURCES_URL: 'https://pub-resources.r2.dev',
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  test('normaliza barras finales y resuelve cada bucket por separado', () => {
    expect(resolveR2BucketBaseUrl('senas-media')).toBe('https://pub-media.r2.dev');
    expect(resolveR2BucketBaseUrl('modelos-ia')).toBe('https://pub-models.r2.dev');
    expect(resolveR2BucketBaseUrl('recursos')).toBe('https://pub-resources.r2.dev');
  });

  test('construye URL con ?v= para cache-busting y elimina barra inicial', () => {
    const url = buildR2PublicUrl(
      'senas-media',
      '/senas/abc-123/video/clip 01.mp4',
      '2026-12-21T10:00:00Z',
    );
    expect(url).toBe(
      'https://pub-media.r2.dev/senas/abc-123/video/clip%2001.mp4?v=2026-12-21T10%3A00%3A00Z',
    );
  });

  test('rechaza path traversal, barras invertidas y rutas vacías', () => {
    expect(sanitizeR2ObjectPath('../secret.pdf')).toBeNull();
    expect(sanitizeR2ObjectPath('a/../b.mp4')).toBeNull();
    expect(sanitizeR2ObjectPath('senas\\a.mp4')).toBeNull();
    expect(sanitizeR2ObjectPath('   ')).toBeNull();
    expect(buildR2PublicUrl('recursos', '../etc/passwd')).toBeNull();
  });

  test('rechaza URLs http:// o placeholders sin configurar', () => {
    process.env.EXPO_PUBLIC_R2_RESOURCES_URL = 'http://inseguro.r2.dev';
    expect(buildR2PublicUrl('recursos', 'guias/intro.pdf')).toBeNull();

    process.env.EXPO_PUBLIC_R2_RESOURCES_URL = 'https://tu-bucket-recursos.r2.dev';
    expect(buildR2PublicUrl('recursos', 'guias/intro.pdf')).toBeNull();

    const modelsEnvKey = 'EXPO_PUBLIC_R2_MODELS_URL';
    delete process.env[modelsEnvKey];
    expect(buildR2PublicUrl('modelos-ia', 'estatico/1.0.0/model.tflite')).toBeNull();
  });
});
