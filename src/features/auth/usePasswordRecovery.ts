import { useCallback, useState } from 'react';
import { authRepository } from '@/data/repositories/authRepository';
import { mapAuthErrorMessage, validatePassword } from './validation';

export function usePasswordRecovery() {
  const [establishing, setEstablishing] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const establishFromUrl = useCallback(async (url: string): Promise<boolean> => {
    if (!url) return false;
    setEstablishing(true);
    setError(null);
    try {
      const ready = await authRepository.completeRecoveryFromUrl(url);
      if (!ready) {
        setError(
          'El enlace de recuperación no es válido o ya expiró. Solicita uno nuevo.',
        );
        return false;
      }
      return true;
    } catch (err) {
      setError(mapAuthErrorMessage(err));
      return false;
    } finally {
      setEstablishing(false);
    }
  }, []);

  const updatePassword = useCallback(
    async (password: string, confirmation: string): Promise<boolean> => {
      const passwordError = validatePassword(password);
      if (passwordError) {
        setError(passwordError);
        return false;
      }
      if (password !== confirmation) {
        setError('Las contraseñas no coinciden.');
        return false;
      }
      setError(null);
      setUpdating(true);
      try {
        await authRepository.updatePassword(password);
        await authRepository.clearRecoverySession();
        return true;
      } catch (err) {
        setError(mapAuthErrorMessage(err));
        return false;
      } finally {
        setUpdating(false);
      }
    },
    [],
  );

  return {
    establishing,
    updating,
    error,
    establishFromUrl,
    updatePassword,
    clearError: () => setError(null),
  };
}
