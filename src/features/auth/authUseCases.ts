import type { LocalUserSession } from '@/data/repositories/authRepository';
import {
  type AuthValidationErrors,
  isAuthCancelledError,
  isEmailConfirmationNotice,
  mapAuthErrorMessage,
  normalizeAlias,
  normalizeEmail,
  validateLoginForm,
  validatePasswordResetForm,
  validateRegisterForm,
} from './validation';

export type AuthActionResult =
  | { status: 'guest'; session: LocalUserSession }
  | { status: 'authenticated' }
  | { status: 'confirmation_required'; message: string }
  | { status: 'sent'; message: string }
  | { status: 'cancelled'; message: string }
  | { status: 'offline'; message: string }
  | {
      status: 'validation_error';
      fieldErrors: AuthValidationErrors;
      message: string;
    }
  | { status: 'error'; message: string };

export interface AuthUseCaseDeps {
  isOnline: () => boolean;
  completeOnboarding: () => Promise<void>;
  enterAsGuest: () => Promise<LocalUserSession | null>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (alias: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: ( ) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendSignupConfirmation?: (email: string) => Promise<void>;
  migrateGuestProgress: () => Promise<boolean>;
  clearError: () => void;
}

export const GUEST_MIGRATION_HINT =
  'Si ya practicaste como invitado, tu avance se conserva automáticamente.';

const OFFLINE_AUTH_MESSAGE =
  'Sin conexión a internet. Verifica tu red o continúa como invitado.';

export function createAuthUseCases(deps: AuthUseCaseDeps) {
  let authInFlight: Promise<AuthActionResult> | null = null;
  let resetInFlight: Promise<AuthActionResult> | null = null;

  function runSingleAuth(
    task: () => Promise<AuthActionResult>,
  ): Promise<AuthActionResult> {
    if (authInFlight) {
      return authInFlight;
    }
    authInFlight = task().finally(() => {
      authInFlight = null;
    });
    return authInFlight;
  }

  return {
    async enterAsGuest(): Promise<AuthActionResult> {
      return runSingleAuth(async () => {
        deps.clearError();
        try {
          await deps.completeOnboarding().catch(() => {});
          const session = await deps.enterAsGuest();
          if (!session) {
            return {
              status: 'error',
              message:
                'No pudimos preparar tu sesión local de invitado. Intenta de nuevo.',
            };
          }
          return { status: 'guest', session };
        } catch {
          return {
            status: 'error',
            message:
              'No pudimos preparar tu sesión local de invitado. Intenta de nuevo.',
          };
        }
      });
    },

    async loginWithEmail(input: {
      email: string;
      password: string;
    }): Promise<AuthActionResult> {
      return runSingleAuth(async () => {
        deps.clearError();
        const email = normalizeEmail(input.email);
        const validation = validateLoginForm({ email, password: input.password });
        if (!validation.valid) {
          return {
            status: 'validation_error',
            fieldErrors: validation.errors,
            message: validation.firstError ?? 'Revisa los datos ingresados.',
          };
        }

        if (!deps.isOnline()) {
          return {
            status: 'offline',
            message: OFFLINE_AUTH_MESSAGE,
          };
        }

        try {
          await deps.signInWithEmail(email, input.password);
          await deps.completeOnboarding().catch(() => {});
          return { status: 'authenticated' };
        } catch (err) {
          return {
            status: 'error',
            message: mapAuthErrorMessage(err),
          };
        }
      });
    },

    async registerWithEmail(input: {
      alias: string;
      email: string;
      password: string;
    }): Promise<AuthActionResult> {
      return runSingleAuth(async () => {
        deps.clearError();
        const alias = normalizeAlias(input.alias);
        const email = normalizeEmail(input.email);
        const validation = validateRegisterForm({
          alias,
          email,
          password: input.password,
        });
        if (!validation.valid) {
          return {
            status: 'validation_error',
            fieldErrors: validation.errors,
            message: validation.firstError ?? 'Revisa los datos del formulario.',
          };
        }

        if (!deps.isOnline()) {
          return {
            status: 'offline',
            message: OFFLINE_AUTH_MESSAGE,
          };
        }

        try {
          await deps.signUpWithEmail(alias, email, input.password);
          await deps.completeOnboarding().catch(() => {});
          return { status: 'authenticated' };
        } catch (err) {
          if (isEmailConfirmationNotice(err)) {
            return {
              status: 'confirmation_required',
              message: mapAuthErrorMessage(err),
            };
          }
          return {
            status: 'error',
            message: mapAuthErrorMessage(err),
          };
        }
      });
    },

    async continueWithGoogle(): Promise<AuthActionResult> {
      return runSingleAuth(async () => {
        deps.clearError();
        if (!deps.isOnline()) {
          return {
            status: 'offline',
            message: OFFLINE_AUTH_MESSAGE,
          };
        }

        try {
          await deps.signInWithGoogle();
          await deps.completeOnboarding().catch(() => {});
          return { status: 'authenticated' };
        } catch (err) {
          if (isAuthCancelledError(err)) {
            return {
              status: 'cancelled',
              message: mapAuthErrorMessage(err),
            };
          }
          return {
            status: 'error',
            message: mapAuthErrorMessage(err),
          };
        }
      });
    },

    async requestPasswordReset(rawEmail: string): Promise<AuthActionResult> {
      if (resetInFlight) {
        return resetInFlight;
      }

      resetInFlight = (async (): Promise<AuthActionResult> => {
        deps.clearError();
        const email = normalizeEmail(rawEmail);
        const validation = validatePasswordResetForm(email);
        if (!validation.valid) {
          return {
            status: 'validation_error',
            fieldErrors: { email: validation.error ?? undefined },
            message: validation.error ?? 'Escribe un correo válido.',
          };
        }

        if (!deps.isOnline()) {
          return {
            status: 'offline',
            message: OFFLINE_AUTH_MESSAGE,
          };
        }

        try {
          await deps.sendPasswordReset(email);
          return {
            status: 'sent',
            message:
              'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.',
          };
        } catch (err) {
          return {
            status: 'error',
            message: mapAuthErrorMessage(err),
          };
        }
      })().finally(() => {
        resetInFlight = null;
      });

      return resetInFlight;
    },

    async resendVerificationEmail(rawEmail: string): Promise<AuthActionResult> {
      if (resetInFlight) {
        return resetInFlight;
      }

      resetInFlight = (async (): Promise<AuthActionResult> => {
        deps.clearError();
        const email = normalizeEmail(rawEmail);
        const validation = validatePasswordResetForm(email);
        if (!validation.valid) {
          return {
            status: 'validation_error',
            fieldErrors: { email: validation.error ?? undefined },
            message: validation.error ?? 'Escribe un correo válido.',
          };
        }

        if (!deps.isOnline()) {
          return {
            status: 'offline',
            message: OFFLINE_AUTH_MESSAGE,
          };
        }

        if (!deps.resendSignupConfirmation) {
          return {
            status: 'error',
            message: 'No pudimos reenviar el correo en este momento.',
          };
        }

        try {
          await deps.resendSignupConfirmation(email);
          return {
            status: 'sent',
            message:
              'Reenviamos el correo de confirmación. Revisa tu bandeja o spam.',
          };
        } catch (err) {
          return {
            status: 'error',
            message: mapAuthErrorMessage(err),
          };
        }
      })().finally(() => {
        resetInFlight = null;
      });

      return resetInFlight;
    },

    async retryPendingMigration(): Promise<boolean> {
      if (!deps.isOnline()) {
        return false;
      }
      return deps.migrateGuestProgress();
    },
  };
}
