import {
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import { ensureSeedHydrated } from '@/data/local/seedLoader';
import { supabase } from '@/data/supabase/client';
import type {
  ArticuloCultural,
  ComentarioForo,
  DirectorioApoyo,
  EtiquetaForo,
  HiloForoConConteo,
  MotivoReporte,
  PreguntaFrecuente,
  Recurso,
  TipoVoto,
} from '@/data/supabase/types';

export interface ForumThreadView extends HiloForoConConteo {
  autor_alias?: string;
}

export interface ForumCommentView extends ComentarioForo {
  autor_alias?: string;
}

export interface TutorCardLink {
  type: 'sena' | 'articulo' | 'camara';
  id: string;
  label: string;
  soportaCamara?: boolean;
}

export interface TutorResponse {
  answer: string;
  cards: TutorCardLink[];
}

export const communityRepository = {
  async loadOfflineCommunityContent(): Promise<{
    articulos: ArticuloCultural[];
    directorio: DirectorioApoyo[];
    faq: PreguntaFrecuente[];
    recursos: Recurso[];
  }> {
    const bundle = await ensureSeedHydrated();
    return {
      articulos: bundle.articulos_culturales
        .filter((a) => a.activo)
        .sort((a, b) => a.orden - b.orden),
      directorio: bundle.directorio_apoyo.filter((d) => d.activo),
      faq: bundle.preguntas_frecuentes
        .filter((f) => f.activo)
        .sort((a, b) => a.orden - b.orden),
      recursos: bundle.recursos
        .filter((r) => r.activo)
        .sort((a, b) => a.orden - b.orden),
    };
  },

  async fetchForumThreads(): Promise<{ threads: ForumThreadView[]; fromCache: boolean }> {
    const cached = await readJsonStorage<ForumThreadView[]>(
      STORAGE_KEYS.FORUM_RECENT_CACHE,
      [],
    );

    if (!supabase) {
      return { threads: cached, fromCache: true };
    }

    try {
      const { data, error } = await supabase
        .from('v_hilos_foro')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(40);

      if (error || !data) {
        return { threads: cached, fromCache: true };
      }

      const userIds = Array.from(new Set(data.map((h) => h.usuario_id)));
      const aliasMap = await this.fetchAliasesMap(userIds);

      const enriched: ForumThreadView[] = data.map((h) => ({
        ...h,
        autor_alias: aliasMap[h.usuario_id] ?? 'Aprendiz EnSeñas',
      }));

      await writeJsonStorage(STORAGE_KEYS.FORUM_RECENT_CACHE, enriched);
      return { threads: enriched, fromCache: false };
    } catch {
      return { threads: cached, fromCache: true };
    }
  },

  async fetchThreadComments(hiloId: string): Promise<ForumCommentView[]> {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('comentarios_foro')
      .select('*')
      .eq('hilo_id', hiloId)
      .order('created_at', { ascending: true });

    if (error || !data) return [];

    const userIds = Array.from(new Set(data.map((c) => c.usuario_id)));
    const aliasMap = await this.fetchAliasesMap(userIds);

    return data.map((c) => ({
      ...c,
      autor_alias: aliasMap[c.usuario_id] ?? 'Aprendiz EnSeñas',
    }));
  },

  async createThread(
    usuarioId: string,
    titulo: string,
    cuerpo: string,
    etiqueta: EtiquetaForo,
  ): Promise<void> {
    if (!supabase) throw new Error('Sin conexión a internet.');
    const { error } = await supabase.from('hilos_foro').insert({
      usuario_id: usuarioId,
      titulo: titulo.trim(),
      cuerpo: cuerpo.trim(),
      etiqueta,
    });
    if (error) throw new Error(error.message);
  },

  async createComment(
    usuarioId: string,
    hiloId: string,
    contenido: string,
    comentarioPadreId: string | null = null,
  ): Promise<void> {
    if (!supabase) throw new Error('Sin conexión a internet.');
    const { error } = await supabase.from('comentarios_foro').insert({
      usuario_id: usuarioId,
      hilo_id: hiloId,
      comentario_padre_id: comentarioPadreId,
      contenido: contenido.trim(),
    });
    if (error) throw new Error(error.message);
  },

  async castVote(
    usuarioId: string,
    target: { hiloId?: string; comentarioId?: string },
    tipoVoto: TipoVoto,
  ): Promise<void> {
    if (!supabase) throw new Error('Sin conexión a internet.');

    // Respeta GRANT SELECT, INSERT (usuario_id, hilo_id, comentario_id, tipo_voto), UPDATE (tipo_voto), DELETE en votos_foro
    let existingQuery = supabase
      .from('votos_foro')
      .select('id, tipo_voto')
      .eq('usuario_id', usuarioId);

    existingQuery = target.hiloId
      ? existingQuery.eq('hilo_id', target.hiloId)
      : existingQuery.eq('comentario_id', target.comentarioId ?? '');

    const { data: existing, error: selErr } = await existingQuery.maybeSingle();
    if (selErr) throw new Error(selErr.message);

    if (!existing) {
      const { error: insErr } = await supabase.from('votos_foro').insert({
        usuario_id: usuarioId,
        hilo_id: target.hiloId ?? null,
        comentario_id: target.comentarioId ?? null,
        tipo_voto: tipoVoto,
      });
      if (insErr) throw new Error(insErr.message);
      return;
    }

    if (existing.tipo_voto === tipoVoto) {
      const { error: delErr } = await supabase
        .from('votos_foro')
        .delete()
        .eq('id', existing.id);
      if (delErr) throw new Error(delErr.message);
      return;
    }

    const { error: updErr } = await supabase
      .from('votos_foro')
      .update({ tipo_voto: tipoVoto })
      .eq('id', existing.id);
    if (updErr) throw new Error(updErr.message);
  },

  async reportContent(
    usuarioReportaId: string,
    target: { hiloId?: string; comentarioId?: string },
    motivo: MotivoReporte,
  ): Promise<void> {
    if (!supabase) throw new Error('Sin conexión a internet.');
    const { error } = await supabase.from('reportes_moderacion').insert({
      usuario_reporta_id: usuarioReportaId,
      hilo_id: target.hiloId ?? null,
      comentario_id: target.comentarioId ?? null,
      motivo,
    });
    if (error) throw new Error(error.message);
  },

  async deleteOwnThread(hiloId: string): Promise<void> {
    if (!supabase) throw new Error('Sin conexión a internet.');
    const { error } = await supabase.rpc('eliminar_propio_hilo', { p_id: hiloId });
    if (error) throw new Error(error.message);
  },

  async deleteOwnComment(comentarioId: string): Promise<void> {
    if (!supabase) throw new Error('Sin conexión a internet.');
    const { error } = await supabase.rpc('eliminar_propio_comentario', {
      p_id: comentarioId,
    });
    if (error) throw new Error(error.message);
  },

  /**
   * Consulta en línea al Tutor LSN (stateless, sin historial en BD).
   */
  async askTutorOnline(question: string): Promise<TutorResponse> {
    if (!supabase) {
      throw new Error('El Tutor LSN requiere conexión a internet.');
    }
    const { data, error } = await supabase.functions.invoke<TutorResponse>('tutor-lsn', {
      body: { question: question.trim() },
    });
    if (error || !data) {
      throw new Error(
        error?.message ?? 'El Tutor LSN requiere conexión a internet para responder.',
      );
    }
    return data;
  },

  async fetchAliasesMap(userIds: readonly string[]): Promise<Record<string, string>> {
    if (!supabase || userIds.length === 0) return {};
    const { data } = await supabase
      .from('perfiles')
      .select('id, alias')
      .in('id', [...userIds]);
    const map: Record<string, string> = {};
    for (const row of data ?? []) {
      map[row.id] = row.alias;
    }
    return map;
  },
};
