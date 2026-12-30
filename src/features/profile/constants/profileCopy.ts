export const PROFILE_COPY = {
  headerFallbackName: 'Aprendiz invitado',
  metrics: {
    mastered: 'Señas practicadas',
    days: 'Días seguidos',
    time: 'Tiempo dedicado',
    note: 'Las señas practicadas se verifican con la cámara. Consultar el diccionario no suma a estas métricas.',
    cameraHint: 'Usa la cámara para verificar tus señas en tiempo real.',
  },
  guestBanner: {
    title: 'Respalda tu avance en la nube',
    message:
      'Crea una cuenta o inicia sesión para guardar tu progreso, tus favoritas y tus días seguidos en este teléfono.',
    cta: 'Vincular cuenta',
  },
  menu: {
    settings: 'Ajustes y preferencias',
    settingsSubtitle: 'Personaliza la apariencia y la práctica con cámara.',
    videos: 'Videos guardados',
    videosUsageTemplate: 'Usas {used} de {max}.',
    signOut: 'Cerrar sesión',
    signOutGuest: 'Salir del modo invitado',
    signOutAuthSubtitle: 'Se cerrará tu cuenta en este teléfono.',
    signOutGuestSubtitle: 'Volverás a la pantalla de acceso.',
  },
  signOut: {
    pendingWarning:
      'Tienes progreso guardado en tu teléfono que aún no se ha subido. Si cierras sesión ahora, ese progreso pendiente se borrará de este teléfono.',
    confirmAuth: '¿Seguro que quieres cerrar sesión en este teléfono?',
    confirmGuest: '¿Seguro que quieres salir del modo invitado?',
    confirmAction: 'Sí, cerrar sesión',
    confirmGuestAction: 'Sí, salir',
    cancel: 'Cancelar',
  },
  alias: {
    label: 'Nombre visible',
    edit: 'Editar nombre',
    save: 'Guardar nombre',
    cancel: 'Cancelar',
    saved: 'Tu nombre visible se actualizó.',
    placeholder: 'Escribe tu nombre visible',
    emptyError: 'Revisa tu nombre visible.',
    saveError: 'No pudimos guardar tu nombre visible. Inténtalo de nuevo.',
    discardConfirm: 'Tienes cambios sin guardar. Toca Cancelar otra vez para descartarlos.',
  },
  linkSheet: {
    title: 'Vincular cuenta',
    subtitle:
      'Tu avance, tus favoritas y tus días seguidos se conservarán al iniciar sesión.',
    google: 'Continuar con Google',
    loginTab: 'Entrar',
    registerTab: 'Crear cuenta',
    submitLogin: 'Entrar y guardar mi avance',
    submitRegister: 'Crear cuenta y guardar mi avance',
    aliasLabel: 'Nombre visible',
    aliasPlaceholder: '¿Cómo quieres que te llamemos?',
    emailLabel: 'Correo electrónico',
    emailPlaceholder: 'nombre@ejemplo.com',
    passwordLabel: 'Contraseña',
    passwordPlaceholder: 'Escribe tu contraseña',
    showPassword: 'Mostrar contraseña',
    hidePassword: 'Ocultar contraseña',
    googleCancelled: 'El acceso con Google fue cancelado.',
  },
} as const;

export const SETTINGS_COPY = {
  headerTitle: 'Ajustes y preferencias',
  headerSubtitle: 'Personaliza tu experiencia en EnSeñas',
  cameraSection: 'Práctica con cámara',
  cameraMirror: {
    title: 'Efecto espejo',
    help: 'Invierte la imagen para verte como en un espejo.',
  },
  cameraGhost: {
    title: 'Guía para colocar la mano',
    help: 'Muestra una figura suave para ubicarte frente a la cámara.',
  },
  cameraLandmarks: {
    title: 'Puntos sobre tu mano',
    help: 'Dibuja marcas en tus dedos para saber si la cámara te ve bien.',
  },
  cameraHold: {
    title: 'Tiempo para confirmar la seña',
    help: 'Segundos que debes mantener la seña quieta para darla por correcta.',
  },
  appearanceSection: 'Apariencia y accesibilidad',
  theme: {
    title: 'Tema',
    help: 'Elige cómo se ven los colores de la aplicación.',
  },
  textScale: {
    title: 'Tamaño de letra',
    help: 'Ajusta qué tan grandes se ven las letras.',
  },
  highContrast: {
    title: 'Alto contraste',
    help: 'Colores y bordes más fuertes para leer mejor.',
  },
  haptics: {
    title: 'Vibración',
    help: 'Vibra suave al tocar botones o acertar.',
  },
  sounds: {
    title: 'Sonidos',
    help: 'Tonos cortos al acertar o cambiar de pantalla.',
  },
  reminder: {
    title: 'Recordatorio diario (6:30 p. m.)',
    help: 'Aviso local en este teléfono para que no pierdas tus días seguidos.',
    openSettings: 'Abrir ajustes del teléfono',
    openSettingsError: 'No pudimos abrir los ajustes del teléfono. Ábrelos manualmente.',
  },
  videosSection: 'Videos guardados',
  wifiOnly: {
    title: 'Descargar solo con Wi-Fi',
    help: 'Evita gastar tus datos móviles.',
  },
  downloadAll: {
    title: 'Descargar todos los videos',
    help: 'Para verlos cuando no tengas internet.',
    button: 'Descargar todos los videos',
    error:
      'No pudimos descargar los videos en este momento. Inténtalo más tarde.',
  },
  clearVideos: {
    title: 'Borrar videos guardados',
    help: 'Libera espacio sin borrar tu avance ni tus favoritas.',
    button: 'Borrar videos guardados',
    confirmText:
      'Se borrarán los videos descargados de este teléfono. Tu avance, tus favoritas y tus días seguidos no se cambiarán.',
    confirmAction: 'Sí, borrar videos',
    success:
      'Listo. Se liberó el espacio de los videos guardados sin cambiar tu avance ni tus favoritas.',
    error: 'No pudimos borrar los videos en este momento. Inténtalo de nuevo.',
  },
  clearResources: {
    title: 'Borrar guías descargadas',
    help: 'Los recursos descargados ocupan espacio aparte de los videos.',
    button: 'Borrar guías descargadas',
    success: 'Listo. Se borraron las guías descargadas de este teléfono.',
    error: 'No pudimos borrar las guías descargadas en este momento.',
  },
  aiModels: {
    title: 'Modelos de reconocimiento LSN',
    help: 'Funcionan sin internet. Las actualizaciones verifican su integridad antes de aplicarse.',
    button: 'Buscar actualizaciones',
    bundledTag: 'Integrada',
    updatedTag: 'Actualizada',
    updatedSuccess: 'Modelos actualizados correctamente.',
    upToDate: 'Tus modelos ya están al día.',
    skippedCellular: 'Conéctate a Wi-Fi o desactiva "Solo con Wi-Fi" para actualizar.',
    offline: 'Sin conexión. Seguirás practicando con los modelos guardados.',
    error: 'No pudimos actualizar los modelos. Se conservan las versiones anteriores.',
  },
  appearanceReset: {
    label: 'Restablecer apariencia',
    done: 'Apariencia restablecida.',
    error: 'No pudimos restablecer la apariencia en este momento.',
  },
  preferenceSaveError:
    'No pudimos guardar este ajuste en tu teléfono. Inténtalo de nuevo.',
  syncSection: 'Respaldo y sincronización',
  syncStatus: {
    offline: 'Sin conexión',
    upToDate: 'Todo al día',
    pendingPrefix: 'Tienes',
    pendingSuffixSingular: 'práctica por respaldar',
    pendingSuffixPlural: 'prácticas por respaldar',
    guestHint: 'Inicia sesión para respaldar tu avance en la nube.',
    button: 'Respaldar ahora',
    success: 'Respaldo completado.',
    warning: 'No pudimos completar el respaldo. Inténtalo de nuevo.',
  },
  aboutSection: 'Acerca de y privacidad',
  cameraPrivacy:
    'La cámara revisa tus señas solo en tu teléfono. Nunca graba ni envía tus fotos ni videos.',
  tutorPrivacy:
    'El Tutor LSN necesita internet y no guarda tus conversaciones.',
  recognition:
    'Reconocimiento a la comunidad Sorda y a la Ley N.° 675 (2009).',
  privacyPolicy: {
    title: 'Política de privacidad',
    help: 'Consulta cómo cuidamos tus datos en EnSeñas.',
    error:
      'No pudimos abrir la Política de privacidad en este momento. Inténtalo más tarde.',
  },
} as const;
