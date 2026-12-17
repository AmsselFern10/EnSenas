export type HomeShortcutId =
  | 'camera_practice'
  | 'minigames'
  | 'chatbot'
  | 'settings'
  | 'lsn_history'
  | 'lsn_map';

export type HomeShortcutIconName =
  | 'Camera'
  | 'PuzzlePiece'
  | 'ChatCircleDots'
  | 'GearSix'
  | 'BookOpenText'
  | 'MapPin';

export type HomeShortcutActionKind = 'camera_sheet' | 'navigate';

export interface HomeShortcutItem {
  id: HomeShortcutId;
  title: string;
  subtitle: string;
  iconName: HomeShortcutIconName;
  route: string;
  action: HomeShortcutActionKind;
  tone: 'primary' | 'secondary';
}

export type ResolvedHomeShortcutAction =
  | { kind: 'open_camera_categories' }
  | { kind: 'navigate'; route: string };

export const HOME_SHORTCUTS: readonly HomeShortcutItem[] = [
  {
    id: 'camera_practice',
    title: 'Práctica con cámara',
    subtitle: '5 categorías · En tu teléfono',
    iconName: 'Camera',
    route: '/(tabs)/practice?mode=camera',
    action: 'camera_sheet',
    tone: 'primary',
  },
  {
    id: 'minigames',
    title: 'Minijuegos',
    subtitle: '6 modos · Sin cámara',
    iconName: 'PuzzlePiece',
    route: '/(tabs)/practice?mode=games',
    action: 'navigate',
    tone: 'secondary',
  },
  {
    id: 'chatbot',
    title: 'Asistente LSN',
    subtitle: 'Resuelve dudas sobre señas y cultura',
    iconName: 'ChatCircleDots',
    route: '/(tabs)/community?section=tutor',
    action: 'navigate',
    tone: 'primary',
  },
  {
    id: 'settings',
    title: 'Ajustes',
    subtitle: 'Tema, tamaño de texto y privacidad',
    iconName: 'GearSix',
    route: '/(tabs)/profile?section=ajustes',
    action: 'navigate',
    tone: 'secondary',
  },
  {
    id: 'lsn_history',
    title: 'Conoce la historia del LSN',
    subtitle: 'Cultura Sorda · Sin internet',
    iconName: 'BookOpenText',
    route: '/(tabs)/community?section=cultura',
    action: 'navigate',
    tone: 'secondary',
  },
  {
    id: 'lsn_map',
    title: 'Mapa de escuelas LSN',
    subtitle: 'Instituciones y centros de apoyo',
    iconName: 'MapPin',
    route: '/(tabs)/community?section=mapa',
    action: 'navigate',
    tone: 'primary',
  },
];

export function resolveHomeShortcutAction(
  item: HomeShortcutItem,
): ResolvedHomeShortcutAction {
  if (item.action === 'camera_sheet') {
    return { kind: 'open_camera_categories' };
  }
  return { kind: 'navigate', route: item.route };
}
