import React from 'react';
import { act } from 'react';
import { createRoot } from 'test-renderer';
import {
  buildSignSearchIndex,
  countActiveFavorites,
  filterSigns,
} from '@/utils/dictionary';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import { EmptySearchState } from '@/features/dictionary';
import type { Categoria, Sena } from '@/data/supabase/types';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
  },
}));

const catA: Categoria = {
  id: 'cat-a',
  nombre: 'Alfabeto',
  icono: 'alphabet',
  grupo: 'BASICAS',
  orden: 1,
  activo: true,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const sena1: Sena = {
  id: 's-1',
  categoria_id: 'cat-a',
  glosa: 'IGUAL',
  nombre_comun: 'Igual',
  definicion: 'Definición uno',
  contexto_uso: null,
  advertencia: null,
  validada_en: null,
  configuracion_mano: 'Puño',
  punto_articulacion: 'Pecho',
  orientacion_palma: 'Adentro',
  movimiento_trazo: 'Ninguno',
  tipo: 'ESTATICA',
  soporta_camara: true,
  orden_en_categoria: 1,
  activo: true,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const sena2: Sena = {
  ...sena1,
  id: 's-2',
  activo: true,
};

const senaInactive: Sena = {
  ...sena1,
  id: 's-inactive',
  activo: false,
};

function collectText(node: { children?: unknown }): string {
  const children = Array.isArray(node.children)
    ? node.children
    : node.children === undefined || node.children === null
      ? []
      : [node.children];
  let out = '';
  for (const child of children) {
    if (typeof child === 'string' || typeof child === 'number') {
      out += ` ${String(child)}`;
    } else if (child && typeof child === 'object' && 'children' in child) {
      out += ` ${collectText(child as { children?: unknown })}`;
    }
  }
  return out;
}

describe('Diccionario — resiliencia, orden determinista y estados vacíos', () => {
  test('countActiveFavorites excluye señas inactivas o eliminadas', () => {
    expect(
      countActiveFavorites(['s-1', 's-inactive', 's-missing'], [sena1, senaInactive]),
    ).toBe(1);
  });

  test('filterSigns desempata de forma determinista por id y usa searchIndex precomputado', () => {
    const index = buildSignSearchIndex([sena2, sena1], [catA]);
    const results = filterSigns({
      senas: [sena2, sena1],
      categorias: [catA],
      favorites: [],
      query: 'definicion',
      searchIndex: index,
    });
    expect(results.map((r) => r.id)).toEqual(['s-1', 's-2']);
  });

  test('EmptySearchState diferencia mensajes para empty-category y not-found', async () => {
    const renderer = createRoot();
    await act(async () => {
      renderer.render(
        <ThemeProvider tema="CLARO">
          <EmptySearchState mode="empty-category" onClearFilters={jest.fn()} />
        </ThemeProvider>,
      );
    });
    expect(
      collectText(renderer.container as unknown as { children?: unknown }),
    ).toContain('Aún no hay señas en esta categoría');

    await act(async () => {
      renderer.render(
        <ThemeProvider tema="CLARO">
          <EmptySearchState mode="not-found" onClearFilters={jest.fn()} />
        </ThemeProvider>,
      );
    });
    expect(
      collectText(renderer.container as unknown as { children?: unknown }),
    ).toContain('Categoría no encontrada');

    await act(async () => {
      renderer.unmount();
    });
  });
});
