/**
 * Tipos congelados del esquema PostgreSQL / Supabase v3.1 (18 tablas en 5 dominios).
 * Fuente de verdad: Diseños/01_Base_de_Datos/v002_Auditoria_MVP/001_esquema_mvp_up.sql
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type TemaApp = 'SISTEMA' | 'CLARO' | 'OSCURO';
export type TextScale = 'NORMAL' | 'GRANDE' | 'EXTRA_GRANDE';
export type CameraHoldTimeMs = 350 | 1000 | 1500 | 2000;
export type CategoriaGrupo = 'BASICAS' | 'INTERACCION' | 'ENTORNO';
export type SenaTipo = 'ESTATICA' | 'DINAMICA';
export type TipoRecursoMedia = 'VIDEO' | 'AVATAR' | 'IMAGEN';
export type TipoModeloIA =
  | 'ESTATICO'
  | 'ESTATICO_ALFABETO'
  | 'ESTATICO_NUMEROS'
  | 'DINAMICO'
  | 'CORTESIA_CUERPO';
export type ResultadoIntento = 'ACIERTO' | 'FALLO' | 'TIMEOUT';
export type EtiquetaForo = 'COMUNIDAD' | 'DUDAS_SENAS' | 'CONSEJOS' | 'EXPERIENCIAS';
export type EstadoContenidoForo = 'ACTIVO' | 'OCULTO_PREVENTIVO' | 'ELIMINADO';
export type TipoVoto = 'UP' | 'DOWN';
export type MotivoReporte =
  | 'LENGUAJE_OFENSIVO'
  | 'SPAM'
  | 'DESINFORMACION_LSN'
  | 'OTRO';
export type TipoArticuloCultural =
  | 'HISTORIA'
  | 'MARCO_LEGAL'
  | 'CONCEPTOS'
  | 'MITOS_REALIDADES'
  | 'CONVIVENCIA';
export type TipoInstitucionApoyo =
  | 'ASOCIACION_SORDOS'
  | 'ESCUELA_ESPECIAL'
  | 'INSTITUCION_APOYO';

export interface QuizPregunta {
  pregunta: string;
  opciones: string[];
  indice_correcto: number;
  explicacion: string;
}

export type CodigoActividad =
  | 'ADIVINA_SENA'
  | 'ASOCIACION_INVERSA'
  | 'VERDADERO_FALSO'
  | 'EMPAREJA_SENA'
  | 'SELECCIONA_DIFERENTE'
  | 'DACTILOLOGIA_ORDEN'
  | 'CAMARA'
  | 'CAMARA_DELETREO'
  | (string & {});

export interface Database {
  public: {
    Tables: {
      perfiles: {
        Row: {
          id: string;
          alias: string;
          consentimiento_datos_en: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          alias: string;
          consentimiento_datos_en?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          alias?: string;
          consentimiento_datos_en?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      preferencias_usuario: {
        Row: {
          usuario_id: string;
          tema: TemaApp;
          camera_mirror_mode: boolean;
          camera_ghost_overlay: boolean;
          camera_show_landmarks: boolean;
          camera_hold_time_ms: CameraHoldTimeMs;
          text_scale: TextScale;
          high_contrast: boolean;
          haptics_enabled: boolean;
          sound_effects_enabled: boolean;
          recordatorio_racha: boolean;
          updated_at: string;
        };
        Insert: {
          usuario_id: string;
          tema?: TemaApp;
          camera_mirror_mode?: boolean;
          camera_ghost_overlay?: boolean;
          camera_show_landmarks?: boolean;
          camera_hold_time_ms?: CameraHoldTimeMs;
          text_scale?: TextScale;
          high_contrast?: boolean;
          haptics_enabled?: boolean;
          sound_effects_enabled?: boolean;
          recordatorio_racha?: boolean;
          updated_at?: string;
        };
        Update: {
          tema?: TemaApp;
          camera_mirror_mode?: boolean;
          camera_ghost_overlay?: boolean;
          camera_show_landmarks?: boolean;
          camera_hold_time_ms?: CameraHoldTimeMs;
          text_scale?: TextScale;
          high_contrast?: boolean;
          haptics_enabled?: boolean;
          sound_effects_enabled?: boolean;
          recordatorio_racha?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      categorias: {
        Row: {
          id: string;
          nombre: string;
          grupo: CategoriaGrupo;
          icono: string;
          orden: number;
          activo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          nombre: string;
          grupo: CategoriaGrupo;
          icono: string;
          orden?: number;
          activo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          nombre?: string;
          grupo?: CategoriaGrupo;
          icono?: string;
          orden?: number;
          activo?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      senas: {
        Row: {
          id: string;
          categoria_id: string;
          glosa: string;
          nombre_comun: string;
          tipo: SenaTipo;
          definicion: string | null;
          contexto_uso: string | null;
          advertencia: string | null;
          configuracion_mano: string;
          punto_articulacion: string;
          orientacion_palma: string;
          movimiento_trazo: string;
          orden_en_categoria: number;
          soporta_camara: boolean;
          validada_en: string | null;
          activo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          categoria_id: string;
          glosa: string;
          nombre_comun: string;
          tipo: SenaTipo;
          definicion?: string | null;
          contexto_uso?: string | null;
          advertencia?: string | null;
          configuracion_mano: string;
          punto_articulacion: string;
          orientacion_palma: string;
          movimiento_trazo: string;
          orden_en_categoria: number;
          soporta_camara?: boolean;
          validada_en?: string | null;
          activo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          categoria_id?: string;
          glosa?: string;
          nombre_comun?: string;
          tipo?: SenaTipo;
          definicion?: string | null;
          contexto_uso?: string | null;
          advertencia?: string | null;
          configuracion_mano?: string;
          punto_articulacion?: string;
          orientacion_palma?: string;
          movimiento_trazo?: string;
          orden_en_categoria?: number;
          soporta_camara?: boolean;
          validada_en?: string | null;
          activo?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      multimedia_senas: {
        Row: {
          id: string;
          sena_id: string;
          tipo_recurso: TipoRecursoMedia;
          etiqueta: string;
          storage_path: string;
          poster_path?: string | null;
          mime_type?: string | null;
          duracion_ms: number | null;
          tamano_bytes: number;
          es_referencial: boolean;
          es_principal: boolean;
          orden: number;
          activo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          sena_id: string;
          tipo_recurso: TipoRecursoMedia;
          etiqueta: string;
          storage_path: string;
          poster_path?: string | null;
          mime_type?: string | null;
          duracion_ms?: number | null;
          tamano_bytes: number;
          es_referencial?: boolean;
          es_principal?: boolean;
          orden?: number;
          activo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          tipo_recurso?: TipoRecursoMedia;
          etiqueta?: string;
          storage_path?: string;
          duracion_ms?: number | null;
          tamano_bytes?: number;
          es_referencial?: boolean;
          es_principal?: boolean;
          orden?: number;
          activo?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      tipos_actividad: {
        Row: {
          codigo: CodigoActividad;
          nombre: string;
          requiere_camara: boolean;
          activo: boolean;
          orden: number;
        };
        Insert: {
          codigo: CodigoActividad;
          nombre: string;
          requiere_camara: boolean;
          activo?: boolean;
          orden?: number;
        };
        Update: {
          nombre?: string;
          requiere_camara?: boolean;
          activo?: boolean;
          orden?: number;
        };
        Relationships: [];
      };
      versiones_modelo_ia: {
        Row: {
          id: string;
          version_codigo: string;
          tipo_modelo: TipoModeloIA;
          modelo_path: string;
          modelo_sha256: string;
          labels_path: string;
          num_clases: number;
          tamano_bytes: number;
          es_vigente: boolean;
          notas_cambio?: string | null;
          categorias_cubiertas?: string[];
          exactitud?: number | null;
          macro_f1?: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          version_codigo: string;
          tipo_modelo: TipoModeloIA;
          modelo_path: string;
          modelo_sha256: string;
          labels_path: string;
          num_clases: number;
          tamano_bytes: number;
          es_vigente?: boolean;
          notas_cambio?: string | null;
          categorias_cubiertas?: string[];
          exactitud?: number | null;
          macro_f1?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          es_vigente?: boolean;
          notas_cambio?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      favoritos: {
        Row: {
          usuario_id: string;
          sena_id: string;
          created_at: string;
        };
        Insert: {
          usuario_id: string;
          sena_id: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      sesiones_practica: {
        Row: {
          id: string;
          usuario_id: string;
          tipo_actividad: CodigoActividad;
          categoria_id: string | null;
          ocurrio_en: string;
          duracion_segundos: number;
          con_temporizador: boolean;
          dispositivo_modelo: string | null;
          fecha_local: string;
          created_at: string;
        };
        Insert: {
          id: string;
          usuario_id: string;
          tipo_actividad: CodigoActividad;
          categoria_id?: string | null;
          ocurrio_en: string;
          duracion_segundos: number;
          con_temporizador?: boolean;
          dispositivo_modelo?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      intentos_sena: {
        Row: {
          id: string;
          sesion_id: string;
          usuario_id: string;
          sena_id: string;
          resultado: ResultadoIntento;
          tiempo_ms: number;
          confianza_ia: number | null;
          version_modelo_id: string | null;
          ocurrio_en: string;
          created_at: string;
        };
        Insert: {
          id: string;
          sesion_id: string;
          usuario_id: string;
          sena_id: string;
          resultado: ResultadoIntento;
          tiempo_ms: number;
          confianza_ia?: number | null;
          version_modelo_id?: string | null;
          ocurrio_en: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      hilos_foro: {
        Row: {
          id: string;
          usuario_id: string;
          titulo: string;
          cuerpo: string;
          etiqueta: EtiquetaForo;
          votos_count: number;
          estado: EstadoContenidoForo;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          usuario_id: string;
          titulo: string;
          cuerpo: string;
          etiqueta: EtiquetaForo;
        };
        Update: never;
        Relationships: [];
      };
      comentarios_foro: {
        Row: {
          id: string;
          hilo_id: string;
          comentario_padre_id: string | null;
          usuario_id: string;
          contenido: string;
          votos_count: number;
          estado: EstadoContenidoForo;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          hilo_id: string;
          comentario_padre_id?: string | null;
          usuario_id: string;
          contenido: string;
        };
        Update: never;
        Relationships: [];
      };
      votos_foro: {
        Row: {
          id: string;
          usuario_id: string;
          hilo_id: string | null;
          comentario_id: string | null;
          tipo_voto: TipoVoto;
          created_at: string;
        };
        Insert: {
          id?: string;
          usuario_id: string;
          hilo_id?: string | null;
          comentario_id?: string | null;
          tipo_voto: TipoVoto;
        };
        Update: {
          tipo_voto: TipoVoto;
        };
        Relationships: [];
      };
      reportes_moderacion: {
        Row: {
          id: string;
          usuario_reporta_id: string;
          hilo_id: string | null;
          comentario_id: string | null;
          motivo: MotivoReporte;
          detalle: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          usuario_reporta_id: string;
          hilo_id?: string | null;
          comentario_id?: string | null;
          motivo: MotivoReporte;
          detalle?: string | null;
        };
        Update: never;
        Relationships: [];
      };
      articulos_culturales: {
        Row: {
          id: string;
          slug: string;
          tipo: TipoArticuloCultural;
          titulo: string;
          subtitulo: string | null;
          cuerpo_markdown: string;
          portada_path: string | null;
          fuente_referencia: string | null;
          quiz_jsonb: QuizPregunta[] | null;
          revisado_en: string | null;
          orden: number;
          activo: boolean;
          visible_en_app?: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          tipo: TipoArticuloCultural;
          titulo: string;
          subtitulo?: string | null;
          cuerpo_markdown: string;
          portada_path?: string | null;
          fuente_referencia?: string | null;
          quiz_jsonb?: QuizPregunta[] | null;
          revisado_en?: string | null;
          orden?: number;
          activo?: boolean;
          visible_en_app?: boolean;
        };
        Update: Partial<Database['public']['Tables']['articulos_culturales']['Insert']>;
        Relationships: [];
      };
      directorio_apoyo: {
        Row: {
          id: string;
          nombre: string;
          tipo: TipoInstitucionApoyo;
          departamento: string;
          municipio: string;
          direccion: string;
          telefono: string | null;
          latitud: number | null;
          longitud: number | null;
          verificado_en: string | null;
          activo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          nombre: string;
          tipo: TipoInstitucionApoyo;
          departamento: string;
          municipio: string;
          direccion: string;
          telefono?: string | null;
          latitud?: number | null;
          longitud?: number | null;
          verificado_en?: string | null;
          activo?: boolean;
        };
        Update: Partial<Database['public']['Tables']['directorio_apoyo']['Insert']>;
        Relationships: [];
      };
      preguntas_frecuentes: {
        Row: {
          id: string;
          tema: string;
          pregunta: string;
          respuesta: string;
          sena_id: string | null;
          articulo_id: string | null;
          institucion_id: string | null;
          recurso_id: string | null;
          orden: number;
          activo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tema: string;
          pregunta: string;
          respuesta: string;
          sena_id?: string | null;
          articulo_id?: string | null;
          institucion_id?: string | null;
          recurso_id?: string | null;
          orden?: number;
          activo?: boolean;
        };
        Update: Partial<Database['public']['Tables']['preguntas_frecuentes']['Insert']>;
        Relationships: [];
      };
      recursos: {
        Row: {
          id: string;
          slug: string;
          titulo: string;
          descripcion: string | null;
          tipo_recurso: string;
          storage_path: string | null;
          url_externa: string | null;
          mime_type?: string | null;
          thumbnail_path?: string | null;
          es_local_bundle: boolean;
          tamano_bytes: number | null;
          orden: number;
          activo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          titulo: string;
          descripcion?: string | null;
          tipo_recurso?: string;
          storage_path?: string | null;
          url_externa?: string | null;
          mime_type?: string | null;
          thumbnail_path?: string | null;
          es_local_bundle?: boolean;
          tamano_bytes?: number | null;
          orden?: number;
          activo?: boolean;
        };
        Update: Partial<Database['public']['Tables']['recursos']['Insert']>;
        Relationships: [];
      };
    };
    Views: {
      v_hilos_foro: {
        Row: Database['public']['Tables']['hilos_foro']['Row'] & {
          respuestas_count: number;
        };
        Relationships: [];
      };
      v_progreso_senas: {
        Row: {
          usuario_id: string;
          sena_id: string;
          aciertos_juego: number;
          aciertos_camara: number;
          fallos: number;
          ultima_practica_en: string;
          practicada: boolean;
          dominada: boolean;
        };
        Relationships: [];
      };
    };
    Functions: {
      resumen_perfil: {
        Args: Record<string, never>;
        Returns: {
          senas_practicadas: number;
          senas_dominadas: number;
          racha_actual: number;
          tiempo_total_segundos: number;
        }[];
      };
      sincronizar_sesion: {
        Args: {
          p_sesion: Json;
          p_intentos?: Json;
        };
        Returns: void;
      };
      obtener_tombstones_catalogo: {
        Args: { p_desde: string };
        Returns: {
          tabla: string;
          id: string;
          updated_at: string;
        }[];
      };
      editar_propio_hilo: {
        Args: {
          p_id: string;
          p_titulo: string;
          p_cuerpo: string;
          p_etiqueta: EtiquetaForo;
        };
        Returns: Database['public']['Tables']['hilos_foro']['Row'];
      };
      editar_propio_comentario: {
        Args: {
          p_id: string;
          p_contenido: string;
        };
        Returns: Database['public']['Tables']['comentarios_foro']['Row'];
      };
      eliminar_propio_hilo: {
        Args: { p_id: string };
        Returns: boolean;
      };
      eliminar_propio_comentario: {
        Args: { p_id: string };
        Returns: boolean;
      };
      votar_contenido_foro: {
        Args: {
          p_hilo_id?: string | null;
          p_comentario_id?: string | null;
          p_tipo_voto?: TipoVoto;
        };
        Returns: {
          next_vote: TipoVoto | null;
          votos_count: number;
        }[];
      };
      reportar_contenido_foro: {
        Args: {
          p_hilo_id?: string | null;
          p_comentario_id?: string | null;
          p_motivo?: MotivoReporte;
          p_detalle?: string | null;
        };
        Returns: {
          ocultado_preventivo: boolean;
          estado_actual: EstadoContenidoForo;
        }[];
      };
      buscar_hilos_foro: {
        Args: {
          p_query?: string | null;
          p_etiqueta?: EtiquetaForo | null;
          p_solo_mis_hilos?: boolean;
          p_solo_me_gusta?: boolean;
          p_con_votos_positivos?: boolean;
          p_fecha_desde?: string | null;
          p_fecha_hasta?: string | null;
          p_orden?: 'RECIENTES' | 'ANTIGUOS' | 'MAS_VOTADOS';
          p_cursor_created_at?: string | null;
          p_cursor_votos?: number | null;
          p_cursor_id?: string | null;
          p_limit?: number;
        };
        Returns: {
          id: string;
          usuario_id: string;
          autor_alias: string;
          titulo: string;
          extracto: string;
          etiqueta: EtiquetaForo;
          votos_count: number;
          respuestas_count: number;
          estado: EstadoContenidoForo;
          created_at: string;
          updated_at: string;
          mi_voto: TipoVoto | null;
          ya_reporte: boolean;
        }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type Perfil = Database['public']['Tables']['perfiles']['Row'];
export type PreferenciasUsuario = Database['public']['Tables']['preferencias_usuario']['Row'];
export type Categoria = Database['public']['Tables']['categorias']['Row'];
export type Sena = Database['public']['Tables']['senas']['Row'];
export type MultimediaSena = Database['public']['Tables']['multimedia_senas']['Row'];
export type TipoActividad = Database['public']['Tables']['tipos_actividad']['Row'];
export type VersionModeloIA = Database['public']['Tables']['versiones_modelo_ia']['Row'];
export type Favorito = Database['public']['Tables']['favoritos']['Row'];
export type SesionPractica = Database['public']['Tables']['sesiones_practica']['Row'];
export type IntentoSena = Database['public']['Tables']['intentos_sena']['Row'];
export type HiloForo = Database['public']['Tables']['hilos_foro']['Row'];
export type ComentarioForo = Database['public']['Tables']['comentarios_foro']['Row'];
export type VotoForo = Database['public']['Tables']['votos_foro']['Row'];
export type ReporteModeracion = Database['public']['Tables']['reportes_moderacion']['Row'];
export type ArticuloCultural = Database['public']['Tables']['articulos_culturales']['Row'];
export type DirectorioApoyo = Database['public']['Tables']['directorio_apoyo']['Row'];
export type PreguntaFrecuente = Database['public']['Tables']['preguntas_frecuentes']['Row'];
export type Recurso = Database['public']['Tables']['recursos']['Row'];
export type HiloForoConConteo = Database['public']['Views']['v_hilos_foro']['Row'];
export type ProgresoSena = Database['public']['Views']['v_progreso_senas']['Row'];
export type ResumenPerfil = Database['public']['Functions']['resumen_perfil']['Returns'][number];
export type OrdenForo = 'RECIENTES' | 'ANTIGUOS' | 'MAS_VOTADOS';
export type HiloForoBuscado = Database['public']['Functions']['buscar_hilos_foro']['Returns'][number];
