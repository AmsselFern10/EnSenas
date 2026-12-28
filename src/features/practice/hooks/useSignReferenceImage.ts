import { useEffect, useState } from 'react';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import type { MultimediaSena } from '@/data/supabase/types';

/**
 * Carga diferida de la imagen de referencia de una seña para el panel de
 * práctica con cámara: primero busca una `IMAGEN` activa y, si no existe o
 * falla, recurre al póster de la seña. Respeta `wifiOnly` y cancela al
 * desmontar o cambiar de seña.
 */
export function useSignReferenceImage(
  signId: string,
  multimedia: readonly MultimediaSena[],
  wifiOnly: boolean,
): string | null {
  const [imageUri, setImageUri] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setImageUri(null);

    const images = multimedia
      .filter(
        (m) =>
          m.activo &&
          m.sena_id === signId &&
          m.tipo_recurso === 'IMAGEN',
      )
      .sort(
        (a, b) =>
          Number(b.es_principal) - Number(a.es_principal) || a.orden - b.orden,
      );

    const load = async () => {
      for (const media of images) {
        const uri = await dictionaryRepository
          .resolveMediaUri(media, { wifiOnly })
          .catch(() => null);
        if (uri) {
          if (!cancelled) setImageUri(uri);
          return;
        }
      }
      const poster = await dictionaryRepository
        .resolvePosterUri(signId, multimedia, null)
        .catch(() => null);
      if (!cancelled) setImageUri(poster);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [multimedia, signId, wifiOnly]);

  return imageUri;
}
