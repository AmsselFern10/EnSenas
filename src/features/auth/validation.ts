import { AUTH_LIMITS } from '@/core/constants';

export const ALIAS_MIN_LENGTH = AUTH_LIMITS.aliasMinLength;
export const ALIAS_MAX_LENGTH = AUTH_LIMITS.aliasMaxLength;
export const PASSWORD_MIN_LENGTH = AUTH_LIMITS.passwordMinLength;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeAlias(alias: string): string {
  return alias.trim().replace(/\s+/g, ' ');
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export interface AuthValidationErrors {
  alias?: string;
  email?: string;
  password?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: AuthValidationErrors;
  firstError: string | null;
}

export function validateAlias(alias: string): string | null {
  const clean = normalizeAlias(alias);
  if (!clean) {
    return 'Escribe tu nombre o alias para identificarte.';
  }
  if (clean.length < ALIAS_MIN_LENGTH) {
    return `Tu nombre o alias debe tener al menos ${ALIAS_MIN_LENGTH} caracteres.`;
  }
  if (clean.length > ALIAS_MAX_LENGTH) {
    return `Tu nombre o alias no puede superar los ${ALIAS_MAX_LENGTH} caracteres.`;
  }
  return null;
}

export function validateEmail(email: string): string | null {
  const clean = normalizeEmail(email);
  if (!clean) {
    return 'Escribe tu correo electrónico.';
  }
  if (!EMAIL_REGEX.test(clean)) {
    return 'Revisa tu correo electrónico; el formato no parece válido.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) {
    return 'Escribe tu contraseña.';
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  }
  return null;
}

function buildValidationResult(errors: AuthValidationErrors): ValidationResult {
  const firstError = errors.alias ?? errors.email ?? errors.password ?? null;
  return {
    valid: firstError === null,
    errors,
    firstError,
  };
}

export function validateLoginForm(input: {
  email: string;
  password: string;
}): ValidationResult {
  const errors: AuthValidationErrors = {};
  const emailError = validateEmail(input.email);
  const passwordError = validatePassword(input.password);

  if (emailError) errors.email = emailError;
  if (passwordError) errors.password = passwordError;

  return buildValidationResult(errors);
}

export function validateRegisterForm(input: {
  alias: string;
  email: string;
  password: string;
}): ValidationResult {
  const errors: AuthValidationErrors = {};
  const aliasError = validateAlias(input.alias);
  const emailError = validateEmail(input.email);
  const passwordError = validatePassword(input.password);

  if (aliasError) errors.alias = aliasError;
  if (emailError) errors.email = emailError;
  if (passwordError) errors.password = passwordError;

  return buildValidationResult(errors);
}

export function validatePasswordResetForm(email: string): {
  valid: boolean;
  error: string | null;
} {
  const error = validateEmail(email);
  return {
    valid: error === null,
    error,
  };
}

function extractRawMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return '';
}

export function isEmailConfirmationNotice(error: unknown): boolean {
  const normalized = extractRawMessage(error).toLowerCase();
  return normalized.includes('te enviamos un correo de confirmación');
}

export function isAuthCancelledError(error: unknown): boolean {
  const normalized = extractRawMessage(error).toLowerCase();
  return normalized.includes('cancelad') || normalized.includes('cancelled');
}

/**
 * Traduce mensajes técnicos de red o autenticación a avisos claros en español.
 */
export function mapAuthErrorMessage(error: unknown): string {
  const raw = extractRawMessage(error).trim();
  const normalized = raw.toLowerCase();

  if (!raw) {
    return 'Ocurrió un problema al validar tu cuenta. Inténtalo de nuevo.';
  }
  if (
    normalized.includes('invalid login credentials') ||
    normalized.includes('invalid_credentials')
  ) {
    return 'El correo o la contraseña no coinciden. Verifica tus datos.';
  }
  if (normalized.includes('email not confirmed')) {
    return 'Tu correo aún no ha sido verificado. Revisa tu bandeja de entrada.';
  }
  if (
    normalized.includes('user already registered') ||
    normalized.includes('already been registered')
  ) {
    return 'Este correo ya tiene una cuenta. Cambia a la pestaña Entrar.';
  }
  if (
    normalized.includes('password should be at least') ||
    normalized.includes('weak_password') ||
    normalized.includes('password is known to be weak')
  ) {
    return `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres y ser segura.`;
  }
  if (
    normalized.includes('over_email_send_rate_limit') ||
    normalized.includes('email rate limit exceeded')
  ) {
    return 'Has solicitado varios correos seguidos. Espera un minuto antes de intentar otra vez.';
  }
  if (normalized.includes('rate limit') || normalized.includes('too many requests')) {
    return 'Hiciste varios intentos seguidos. Espera un momento antes de volver a intentar.';
  }
  if (
    normalized.includes('otp_expired') ||
    normalized.includes('token has expired') ||
    normalized.includes('invalid_grant') ||
    normalized.includes('invalid grant') ||
    normalized.includes('expired')
  ) {
    return 'El enlace o la sesión expiró. Solicita uno nuevo e inténtalo otra vez.';
  }
  if (
    normalized.includes('email_address_invalid') ||
    normalized.includes('unable to validate email address') ||
    normalized.includes('invalid email')
  ) {
    return 'El correo electrónico no parece válido. Revísalo e inténtalo de nuevo.';
  }
  if (
    normalized.includes('signup_disabled') ||
    normalized.includes('email_provider_disabled')
  ) {
    return 'El registro con correo no está disponible en este momento.';
  }
  if (
    normalized.includes('network request failed') ||
    normalized.includes('failed to fetch') ||
    normalized.includes('networkerror') ||
    normalized.includes('timeout')
  ) {
    return 'Sin conexión a internet. Verifica tu red o continúa como invitado.';
  }
  if (normalized.includes('la conexión en la nube no está configurada')) {
    return 'El acceso en línea no está disponible en este momento. Puedes continuar como invitado.';
  }
  if (isAuthCancelledError(raw)) {
    return 'El acceso con Google fue cancelado.';
  }
  if (isEmailConfirmationNotice(raw)) {
    return raw;
  }
  if (
    normalized.includes('no fue posible iniciar flujo con google') ||
    normalized.includes('error al validar sesión de google') ||
    normalized.includes('no se recibió código de autorización de google')
  ) {
    return raw;
  }

  return 'No pudimos completar la validación en este momento. Verifica tu red o inténtalo de nuevo.';
}
