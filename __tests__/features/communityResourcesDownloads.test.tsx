import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildExportResourceFileName,
  buildSafeResourceFileName,
  canDownloadResource,
  createResourceDownloadsManager,
  formatResourceSizeLabel,
  isSafeResourceHttpsUrl,
  type ResourceFileSystemAdapter,
  type ResourceOpenerAdapter,
} from '@/data/local/resourceDownloads';
import { getTutorResourceSubtitle } from '@/features/community/constants/tutorResources';
import type { Recurso } from '@/data/supabase/types';

jest.mock('@react-native-async-storage/async-storage', () => {
  let store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async (key: string) => {
        delete store[key];
      }),
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});

const baseDocResource: Recurso = {
  id: 'res-doc-1',
  slug: 'guia-ejemplo',
  titulo: 'Guía de ejemplo',
  descripcion: 'Material de lectura.',
  tipo_recurso: 'DOCUMENTO',
  storage_path: 'guias/guia.pdf',
  url_externa: null,
  es_local_bundle: false,
  tamano_bytes: 1_500_000,
  orden: 1,
  activo: true,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const imageResource: Recurso = {
  ...baseDocResource,
  id: 'res-img-1',
  slug: 'lamina-saludos',
  titulo: 'Lámina de saludos',
  tipo_recurso: 'IMAGEN',
  storage_path: 'laminas/saludos.webp',
  mime_type: 'image/webp',
};

const linkResource: Recurso = {
  ...baseDocResource,
  id: 'res-link-1',
  slug: 'sitio-web',
  titulo: 'Portal informativo',
  tipo_recurso: 'ENLACE',
  storage_path: null,
  url_externa: 'https://example.org/lsn',
};

describe('resourceDownloads — ciclo completo de descargas y formatos reales', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  test('formatea tamaños honestamente sin inventar datos y deriva subtítulos por formato real', () => {
    expect(formatResourceSizeLabel(null)).toBeNull();
    expect(formatResourceSizeLabel(0)).toBeNull();
    expect(formatResourceSizeLabel(2048)).toBe('2 KB');
    expect(formatResourceSizeLabel(1_572_864)).toBe('1.5 MB');

    expect(getTutorResourceSubtitle(imageResource)).toContain('Imagen');
    expect(getTutorResourceSubtitle(imageResource)).not.toContain('PDF');
    expect(getTutorResourceSubtitle(linkResource)).toContain('Enlace web');
    expect(getTutorResourceSubtitle(linkResource)).not.toContain('PDF');
  });

  test('bloquea URLs inseguras, genera nombres seguros y gestiona descarga/apertura/eliminación', async () => {
    expect(isSafeResourceHttpsUrl('http://insecure.example/a.pdf')).toBe(false);
    expect(isSafeResourceHttpsUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeResourceHttpsUrl('https://cdn.example/a.pdf')).toBe(true);
    expect(canDownloadResource(linkResource)).toBe(false);
    expect(buildSafeResourceFileName(baseDocResource)).toBe('res-doc-1.pdf');

    const files = new Map<string, number>();
    let downloadCalls = 0;

    const fsAdapter: ResourceFileSystemAdapter = {
      async ensureDownloadsDir() {},
      async fileExists(uri) {
        return files.has(uri);
      },
      async getFileSize(uri) {
        return files.get(uri) ?? 0;
      },
      async deleteFile(uri) {
        files.delete(uri);
      },
      async downloadToFile(_url, fileName) {
        downloadCalls += 1;
        const uri = `file:///documents/${fileName}`;
        files.set(uri, 1_500_000);
        return { uri, sizeBytes: 1_500_000, mimeType: 'application/pdf' };
      },
    };

    const openerAdapter: ResourceOpenerAdapter = {
      openLocalFile: jest.fn(async () => true),
      openExternalUrl: jest.fn(async () => true),
    };

    const manager = createResourceDownloadsManager(
      fsAdapter,
      openerAdapter,
      (res) =>
        res.storage_path
          ? `https://cdn.example.com/${res.storage_path}`
          : res.url_externa,
    );

    // Anti-duplicado concurrente
    const [e1, e2] = await Promise.all([
      manager.downloadResource(baseDocResource),
      manager.downloadResource(baseDocResource),
    ]);
    expect(downloadCalls).toBe(1);
    expect(e1.localUri).toBe(e2.localUri);

    expect(await manager.openDownloadedResource(e1, baseDocResource.titulo)).toBe(true);
    expect(openerAdapter.openLocalFile).toHaveBeenCalledWith(
      e1.localUri,
      'application/pdf',
      baseDocResource.titulo,
    );

    await manager.deleteDownloadedResource(baseDocResource.id);
    expect(await manager.getDownloadedResource(baseDocResource.id)).toBeNull();
    expect(files.size).toBe(0);
  });

  test('rechaza descarga de recurso sin ruta segura disponible', async () => {
    const fsAdapter: ResourceFileSystemAdapter = {
      async ensureDownloadsDir() {},
      async fileExists() {
        return false;
      },
      async getFileSize() {
        return 0;
      },
      async deleteFile() {},
      async downloadToFile() {
        throw new Error('should not run');
      },
    };
    const openerAdapter: ResourceOpenerAdapter = {
      openLocalFile: jest.fn(async () => false),
      openExternalUrl: jest.fn(async () => false),
    };

    const manager = createResourceDownloadsManager(
      fsAdapter,
      openerAdapter,
      () => 'http://unsafe.example/doc.pdf',
    );

    await expect(manager.downloadResource(baseDocResource)).rejects.toThrow();
  });

  test('buildExportResourceFileName y exportDownloadedResource manejan saved y cancelled', async () => {
    expect(buildExportResourceFileName(baseDocResource)).toBe('guia-ejemplo.pdf');

    const fsAdapter: ResourceFileSystemAdapter = {
      async ensureDownloadsDir() {},
      async fileExists(uri) {
        return uri === 'file:///docs/guia.pdf';
      },
      async getFileSize() {
        return 1024;
      },
      async deleteFile() {},
      async downloadToFile() {
        throw new Error('should not run');
      },
    };
    const exportMock = jest
      .fn<Promise<'saved' | 'cancelled' | 'unsupported'>, [string, string, string, string]>()
      .mockResolvedValueOnce('saved')
      .mockResolvedValueOnce('cancelled');
    const openerAdapter: ResourceOpenerAdapter = {
      openLocalFile: jest.fn(async () => true),
      openExternalUrl: jest.fn(async () => true),
      exportLocalFile: exportMock,
    };

    const manager = createResourceDownloadsManager(
      fsAdapter,
      openerAdapter,
      () => 'https://example.com/guia.pdf',
    );
    const entry = {
      resourceId: baseDocResource.id,
      localUri: 'file:///docs/guia.pdf',
      sizeBytes: 1024,
      mimeType: 'application/pdf',
      downloadedAt: '2026-12-26T00:00:00Z',
    };

    expect(await manager.exportDownloadedResource(baseDocResource, entry)).toBe('saved');
    expect(exportMock).toHaveBeenCalledWith(
      'file:///docs/guia.pdf',
      'guia-ejemplo.pdf',
      'application/pdf',
      baseDocResource.titulo,
    );
    expect(await manager.exportDownloadedResource(baseDocResource, entry)).toBe('cancelled');
  });
});
