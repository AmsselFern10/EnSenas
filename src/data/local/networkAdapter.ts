import NetInfo, { NetInfoStateType } from '@react-native-community/netinfo';

/**
 * Encapsula la consulta de tipo de red fuera de la capa de UI.
 * Devuelve null cuando el estado no se puede determinar.
 */
export async function checkIsWifiConnection(): Promise<boolean | null> {
  try {
    const state = await NetInfo.fetch();
    return (
      state.type === NetInfoStateType.wifi ||
      state.type === NetInfoStateType.ethernet
    );
  } catch {
    return null;
  }
}
