import { TIMEZONE_IANA } from '@/core/constants';

export type PracticeActivityMode =
  | 'ADIVINA_SENA'
  | 'ASOCIACION_INVERSA'
  | 'VERDADERO_FALSO'
  | 'EMPAREJA_SENA'
  | 'SELECCIONA_DIFERENTE'
  | 'DACTILOLOGIA_ORDEN';

export type GameDifficulty = 'FACIL' | 'MEDIO' | 'DIFICIL';
export type QuestionCount = 3 | 6 | 10;
export type TimerSeconds = 20 | 15 | 10;

export interface MinigameDefinition {
  code: PracticeActivityMode;
  title: string;
  subtitle: string;
  iconName:
    | 'PlayCircle'
    | 'ArrowsLeftRight'
    | 'CheckCircle'
    | 'SquaresFour'
    | 'MagnifyingGlass'
    | 'TextAa';
  baseMinSigns: number;
  tone: 'primary' | 'secondary';
}

export interface DifficultyOption {
  value: GameDifficulty;
  label: string;
  timerSeconds: TimerSeconds;
  description: string;
}

export const DEFAULT_GAME_DIFFICULTY: GameDifficulty = 'MEDIO';
export const DEFAULT_QUESTION_COUNT: QuestionCount = 3;
export const QUESTION_COUNT_OPTIONS: readonly QuestionCount[] = [3, 6, 10];
export const FILTERED_QUESTION_COUNT_OPTIONS: readonly QuestionCount[] = [3, 6];

export const PRACTICE_HUB_CONSTANTS = {
  timezone: TIMEZONE_IANA,
  defaultTimerSeconds: 15 as TimerSeconds,
  cameraMinAccuracyPercent: 85,
} as const;

/**
 * 6 minijuegos sin cámara del Primer MVP en orden canónico.
 */
export const MINIGAME_DEFINITIONS: readonly MinigameDefinition[] = [
  {
    code: 'ADIVINA_SENA',
    title: 'Adivina la seña',
    subtitle: 'Observa la seña y elige su significado',
    iconName: 'PlayCircle',
    baseMinSigns: 4,
    tone: 'primary',
  },
  {
    code: 'ASOCIACION_INVERSA',
    title: 'Asociación inversa',
    subtitle: 'Lee la palabra y elige la seña correcta',
    iconName: 'ArrowsLeftRight',
    baseMinSigns: 4,
    tone: 'secondary',
  },
  {
    code: 'VERDADERO_FALSO',
    title: 'Verdadero o falso',
    subtitle: 'Comprueba si la seña coincide con la glosa',
    iconName: 'CheckCircle',
    baseMinSigns: 2,
    tone: 'primary',
  },
  {
    code: 'EMPAREJA_SENA',
    title: 'Encuentra el par',
    subtitle: 'Empareja tarjetas visuales sin prisas',
    iconName: 'SquaresFour',
    baseMinSigns: 3,
    tone: 'secondary',
  },
  {
    code: 'SELECCIONA_DIFERENTE',
    title: 'Encuentra el diferente',
    subtitle: 'Identifica la seña que no pertenece al grupo',
    iconName: 'MagnifyingGlass',
    baseMinSigns: 4,
    tone: 'primary',
  },
  {
    code: 'DACTILOLOGIA_ORDEN',
    title: 'Dactilología',
    subtitle: 'Forma la palabra con señas letra a letra',
    iconName: 'TextAa',
    baseMinSigns: 1,
    tone: 'secondary',
  },
];

/**
 * Niveles locales de dificultad (Opción C — estrictamente local, sin cambios en BD).
 */
export const DIFFICULTY_OPTIONS: readonly DifficultyOption[] = [
  {
    value: 'FACIL',
    label: 'Fácil',
    timerSeconds: 20,
    description: 'Menos distractores por pregunta y 20 s con reloj.',
  },
  {
    value: 'MEDIO',
    label: 'Medio',
    timerSeconds: 15,
    description: 'Ritmo estándar del curso y 15 s por ítem con reloj.',
  },
  {
    value: 'DIFICIL',
    label: 'Difícil',
    timerSeconds: 10,
    description: 'Señas más cercanas entre sí y 10 s por ítem con reloj.',
  },
];

export interface LessonRoadmapNode {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  isMilestone?: boolean;
}

export const LESSON_ROADMAP_PREVIEW: readonly LessonRoadmapNode[] = [
  {
    id: 'ruta-1-saludos',
    order: 1,
    title: 'Saludos cotidianos',
    subtitle: 'Hola, gracias y cortesía inicial',
  },
  {
    id: 'ruta-1-alfabeto',
    order: 2,
    title: 'Primeras letras LSN',
    subtitle: 'Vocales y consonantes base',
  },
  {
    id: 'ruta-1-numeros',
    order: 3,
    title: 'Números y tiempo',
    subtitle: 'Cantidades y referencias del día',
  },
  {
    id: 'ruta-1-hito',
    order: 4,
    title: 'Prueba de ruta 1',
    subtitle: 'Cierre de ruta e integración',
    isMilestone: true,
  },
];
