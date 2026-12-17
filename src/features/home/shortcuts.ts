export type HomeShortcutId =
  | 'camera_practice'
  | 'minigames'
  | 'lsn_history'
  | 'lsn_map';

export type HomeShortcutIconName =
  | 'Camera'
  | 'PuzzlePiece'
  | 'BookOpenText'
  | 'MapPin';

export interface HomeShortcutItem {
  id: HomeShortcutId;
  title: string;
  subtitle: string;
  iconName: HomeShortcutIconName;
  route: string;
  tone: 'primary' | 'secondary';
}

export const HOME_SHORTCUTS: readonly HomeShortcutItem[] = [
  {
    id: 'camera_practice',
    title: 'Práctica con cámara',
    subtitle: '5 categorías · En tu teléfono',
    iconName: 'Camera',
    route: '/(tabs)/practice?mode=camera',
    tone: 'primary',
  },
  {
    id: 'minigames',
    title: 'Minijuegos',
    subtitle: '6 modos · Sin cámara',
    iconName: 'PuzzlePiece',
    route: '/(tabs)/practice?mode=games',
    tone: 'secondary',
  },
  {
    id: 'lsn_history',
    title: 'Conoce la historia del LSN',
    subtitle: 'Cultura Sorda · Sin internet',
    iconName: 'BookOpenText',
    route: '/(tabs)/community?section=cultura',
    tone: 'secondary',
  },
  {
    id: 'lsn_map',
    title: 'Mapa de escuelas LSN',
    subtitle: 'Instituciones y centros de apoyo',
    iconName: 'MapPin',
    route: '/(tabs)/community?section=mapa',
    tone: 'primary',
  },
];
