import { assertEquals } from 'jsr:@std/assert@1';
import { STALE_UPDATE_CODE, staleUpdateError } from './concurrency.ts';

Deno.test('concurrencia: el conflicto de versión devuelve 409 STALE_UPDATE', () => {
  const error = staleUpdateError();
  assertEquals(error.status, 409);
  assertEquals(error.code, STALE_UPDATE_CODE);
  assertEquals(error.message.includes('Otro administrador modificó'), true);
});
