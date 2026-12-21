export {
  type AuthActionResult,
  type AuthUseCaseDeps,
  createAuthUseCases,
  GUEST_MIGRATION_HINT,
} from './authUseCases';
export {
  ONBOARDING_SLIDES,
  type OnboardingSlideItem,
} from './onboardingSlides';
export { useAuthActions } from './useAuthActions';
export { usePasswordRecovery } from './usePasswordRecovery';
export {
  buildAuthAccessHref,
  buildEmailAuthHref,
  resolvePostAuthRoute,
  sanitizeReturnTo,
} from './authNavigation';
export {
  ALIAS_MAX_LENGTH,
  ALIAS_MIN_LENGTH,
  type AuthValidationErrors,
  isAuthCancelledError,
  isEmailConfirmationNotice,
  mapAuthErrorMessage,
  normalizeAlias,
  normalizeEmail,
  PASSWORD_MIN_LENGTH,
  validateAlias,
  validateEmail,
  validateLoginForm,
  validatePassword,
  validatePasswordResetForm,
  validateRegisterForm,
  type ValidationResult,
} from './validation';
