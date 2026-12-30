import type { ImageSourcePropType } from 'react-native';

export interface OnboardingSlideItem {
  id: string;
  image: ImageSourcePropType;
  imageAlt: string;
  title: string;
  subtitle: string;
}

export const ONBOARDING_SLIDES: readonly OnboardingSlideItem[] = [
  {
    id: 'slide-1',
    image: require('../../../assets/media/Onboarding_01.webp'),
    imageAlt:
      'Ilustración de un joven practicando una seña frente a un reproductor con control de velocidad 0.5x',
    title: 'Estudia a tu ritmo',
    subtitle:
      'Explora señas del LSN con videos claros en cámara lenta, incluso sin internet.',
  },
  {
    id: 'slide-2',
    image: require('../../../assets/media/Onboarding_02.webp'),
    imageAlt:
      'Ilustración de validación en cámara mostrando la mano con malla de 21 puntos y verificación local',
    title: 'Practica con tu cámara',
    subtitle:
      'Descubre la práctica guiada con cámara en tu teléfono. Todo ocurrirá en memoria y nunca se graba video.',
  },
  {
    id: 'slide-3',
    image: require('../../../assets/media/Onboarding_03.webp'),
    imageAlt:
      'Ilustración de un minijuego visual de opciones múltiples para reforzar vocabulario LSN',
    title: 'Refuerza jugando',
    subtitle:
      'Pon a prueba tu memoria visual con minijuegos dinámicos y repasa las señas que más te cuestan.',
  },
  {
    id: 'slide-4',
    image: require('../../../assets/media/Onboarding_04.webp'),
    imageAlt:
      'Ilustración cultural con guía de historia del LSN y convivencia respetuosa con la comunidad Sorda',
    title: 'Comunícate con respeto',
    subtitle:
      'Conoce la historia del LSN, desmonta mitos, repasa normas de convivencia y ubica instituciones de apoyo. Es una guía de estudio inicial; no sustituye a docentes ni intérpretes.',
  },
];
