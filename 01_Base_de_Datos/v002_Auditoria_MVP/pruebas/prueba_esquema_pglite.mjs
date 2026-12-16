import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

const dir = new URL('../', import.meta.url);
const up = fs.readFileSync(new URL('001_esquema_mvp_up.sql', dir), 'utf8');
const down = fs.readFileSync(new URL('001_esquema_mvp_down.sql', dir), 'utf8');

const db = new PGlite();
await db.exec(`
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE SCHEMA storage;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
CREATE TABLE auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, raw_user_meta_data jsonb DEFAULT '{}');
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
`);

let ok = 0, fail = 0;
const t = async (name, fn, expectError) => {
  try { const r = await fn(); if (expectError) { fail++; console.log('FAIL (esperaba error):', name); } else { ok++; console.log('ok  ', name, r && r.rows ? '' : (r ?? '')); } }
  catch (e) { if (expectError && (!(expectError instanceof RegExp) || expectError.test(e.message))) { ok++; console.log('ok  ', name, '-> error esperado:', e.message.slice(0, 70)); } else { fail++; console.log('FAIL', name, e.message); } }
};
const as = async (role, uid, sql, params) => {
  await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '${uid ?? ''}', false); SET ROLE ${role};`);
  try { return await db.query(sql, params); } finally { await db.exec('RESET ROLE'); }
};

await t('UP', () => db.exec(up));
await t('DOWN', () => db.exec(down));
await t('UP (de nuevo)', () => db.exec(up));

const ids = {};
for (const n of ['a', 'b', 'c', 'd', 'e']) {
  const r = await db.query(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, $2) RETURNING id`, [`${n}@x.com`, JSON.stringify(n === 'e' ? { alias: 'x'.repeat(500) } : { full_name: 'Usuario ' + n })]);
  ids[n] = r.rows[0].id;
}
await t('trigger alta: 5 perfiles + 5 preferencias', async () => (await db.query(`SELECT (SELECT count(*) FROM perfiles) p, (SELECT count(*) FROM preferencias_usuario) f`)).rows[0]);
await t('alias largo saneado a 40', async () => (await db.query(`SELECT char_length(alias) l FROM perfiles WHERE id=$1`, [ids.e])).rows[0]);

// catálogo (service_role / postgres)
const cat = (await db.query(`INSERT INTO categorias (nombre, grupo, icono, orden) VALUES ('Saludos y cortesía','INTERACCION','hand-waving',1) RETURNING id`)).rows[0].id;
const sena = (await db.query(`INSERT INTO senas (categoria_id, glosa, nombre_comun, tipo, configuracion_mano, punto_articulacion, orientacion_palma, movimiento_trazo, orden_en_categoria)
  VALUES ($1,'GRACIAS','Gracias','DINAMICA','Mano plana','Barbilla','Hacia abajo','Arco hacia adelante',1) RETURNING id`, [cat])).rows[0].id;
await t('glosa en minúsculas rechazada', () => db.query(`INSERT INTO senas (categoria_id, glosa, nombre_comun, tipo, configuracion_mano, punto_articulacion, orientacion_palma, movimiento_trazo, orden_en_categoria) VALUES ($1,'hola','Hola','ESTATICA','a','b','c','d',2)`, [cat]), true);

await t('anon lee catálogo', async () => (await as('anon', null, `SELECT count(*)::int n FROM senas`)).rows[0]);
await t('anon NO escribe catálogo', () => as('anon', null, `INSERT INTO categorias (nombre,grupo,icono) VALUES ('x','BASICAS','i')`), true);
await t('authenticated NO escribe catálogo', () => as('authenticated', ids.a, `UPDATE senas SET glosa='X'`), true);
await t('anon no lee preferencias', () => as('anon', null, `SELECT * FROM preferencias_usuario`), true);
await t('anon lee alias pero no otras columnas de perfiles', () => as('anon', null, `SELECT created_at FROM perfiles`), true);
await t('anon lee id,alias', async () => (await as('anon', null, `SELECT id, alias FROM perfiles`)).rows.length);

// sincronización idempotente
const ses = '11111111-1111-4111-8111-111111111111';
const ahora = new Date(Date.now() - 3600e3).toISOString();
const payload = [JSON.stringify({ id: ses, tipo_actividad: 'CAMARA', categoria_id: cat, ocurrio_en: ahora, duracion_segundos: 90, dispositivo_modelo: 'Moto G' }),
  JSON.stringify([1, 2, 3, 4].map((i) => ({ id: `22222222-2222-4222-8222-22222222222${i}`, sena_id: sena, resultado: i < 4 ? 'ACIERTO' : 'FALLO', tiempo_ms: 1600, confianza_ia: 0.9, ocurrio_en: ahora })))];
await t('sincronizar_sesion', () => as('authenticated', ids.a, `SELECT sincronizar_sesion($1::jsonb,$2::jsonb)`, payload));
await t('sincronizar_sesion reintento idempotente', () => as('authenticated', ids.a, `SELECT sincronizar_sesion($1::jsonb,$2::jsonb)`, payload));
await t('conteo tras reintento (1 sesión, 4 intentos)', async () => (await db.query(`SELECT (SELECT count(*) FROM sesiones_practica)::int s, (SELECT count(*) FROM intentos_sena)::int i`)).rows[0]);
await t('fecha_local generada', async () => (await db.query(`SELECT fecha_local::text FROM sesiones_practica`)).rows[0]);
await t('resumen_perfil (3 aciertos => practicada y dominada, racha 1)', async () => (await as('authenticated', ids.a, `SELECT * FROM resumen_perfil()`)).rows[0]);
await t('otro usuario no ve mi progreso', async () => (await as('authenticated', ids.b, `SELECT * FROM resumen_perfil()`)).rows[0]);
await t('suplantación: b no puede insertar sesión como a', () => as('authenticated', ids.b, `INSERT INTO sesiones_practica (id, usuario_id, tipo_actividad, ocurrio_en, duracion_segundos) VALUES (gen_random_uuid(), $1, 'CAMARA', now(), 5)`, [ids.a]), true);
await t('futuro rechazado', () => as('authenticated', ids.a, `INSERT INTO sesiones_practica (id, usuario_id, tipo_actividad, ocurrio_en, duracion_segundos) VALUES (gen_random_uuid(), $1, 'CAMARA', now() + interval '1 day', 5)`, [ids.a]), /futuro/);
await t('UPDATE sesiones prohibido', () => as('authenticated', ids.a, `UPDATE sesiones_practica SET duracion_segundos=1`), true);
await t('DELETE intentos prohibido', () => as('authenticated', ids.a, `DELETE FROM intentos_sena`), true);
await t('anon no puede llamar RPC', () => as('anon', null, `SELECT * FROM resumen_perfil()`), true);

// racha de varios días
for (const d of [1, 2, 3]) await db.query(`INSERT INTO sesiones_practica (id, usuario_id, tipo_actividad, ocurrio_en, duracion_segundos) VALUES (gen_random_uuid(), $1, 'ADIVINA_SENA', now() - ($2 || ' days')::interval, 60)`, [ids.b, String(d)]);
await t('racha: ayer, antier, hace 3 días => 3', async () => (await as('authenticated', ids.b, `SELECT racha_actual FROM resumen_perfil()`)).rows[0]);
await db.query(`INSERT INTO sesiones_practica (id, usuario_id, tipo_actividad, ocurrio_en, duracion_segundos) VALUES (gen_random_uuid(), $1, 'ADIVINA_SENA', now() - interval '10 days', 60)`, [ids.c]);
await t('racha rota (última hace 10 días) => 0', async () => (await as('authenticated', ids.c, `SELECT racha_actual FROM resumen_perfil()`)).rows[0]);

// perfiles / seguridad de columnas
await t('a cambia su alias', () => as('authenticated', ids.a, `UPDATE perfiles SET alias='Nuevo Alias' WHERE id=$1`, [ids.a]));
await t('a NO cambia alias de b (0 filas)', async () => (await as('authenticated', ids.a, `UPDATE perfiles SET alias='hack' WHERE id=$1 RETURNING id`, [ids.b])).rows.length);

// foro
const hilo = (await as('authenticated', ids.a, `INSERT INTO hilos_foro (usuario_id,titulo,cuerpo,etiqueta) VALUES ($1,'¿Cómo practico?','Cuerpo','DUDAS_SENAS') RETURNING id`, [ids.a])).rows[0].id;
await t('autor no fija votos_count', () => as('authenticated', ids.a, `INSERT INTO hilos_foro (usuario_id,titulo,cuerpo,etiqueta,votos_count) VALUES ($1,'Titulo largo','c','COMUNIDAD',99)`, [ids.a]), /permission/);
await t('autor no edita estado', () => as('authenticated', ids.a, `UPDATE hilos_foro SET estado='ACTIVO'`), true);
await t('anon lee hilo activo', async () => (await as('anon', null, `SELECT count(*)::int n FROM hilos_foro`)).rows[0]);
await t('b comenta', () => as('authenticated', ids.b, `INSERT INTO comentarios_foro (hilo_id,usuario_id,contenido) VALUES ($1,$2,'hola')`, [hilo, ids.b]));
const com = (await db.query(`SELECT id FROM comentarios_foro`)).rows[0].id;
await t('respuesta nivel 2 ok', () => as('authenticated', ids.a, `INSERT INTO comentarios_foro (hilo_id,comentario_padre_id,usuario_id,contenido) VALUES ($1,$2,$3,'resp')`, [hilo, com, ids.a]));
const nivel2 = (await db.query(`SELECT id FROM comentarios_foro WHERE comentario_padre_id IS NOT NULL`)).rows[0].id;
await t('nivel 3 rechazado', () => as('authenticated', ids.b, `INSERT INTO comentarios_foro (hilo_id,comentario_padre_id,usuario_id,contenido) VALUES ($1,$2,$3,'n3')`, [hilo, nivel2, ids.b]), /2 niveles/);
await t('v_hilos_foro: respuestas_count=2', async () => (await as('anon', null, `SELECT respuestas_count::int FROM v_hilos_foro`)).rows[0]);
await t('b vota UP', () => as('authenticated', ids.b, `INSERT INTO votos_foro (usuario_id,hilo_id,tipo_voto) VALUES ($1,$2,'UP')`, [ids.b, hilo]));
await t('b cambia a DOWN => votos_count -1', async () => { await as('authenticated', ids.b, `UPDATE votos_foro SET tipo_voto='DOWN'`); return (await db.query(`SELECT votos_count FROM hilos_foro`)).rows[0]; });
await t('b NO puede mover su voto a otro destino', () => as('authenticated', ids.b, `UPDATE votos_foro SET hilo_id=NULL, comentario_id=$1`, [com]), /permission/);
await t('voto doble rechazado', () => as('authenticated', ids.b, `INSERT INTO votos_foro (usuario_id,hilo_id,tipo_voto) VALUES ($1,$2,'UP')`, [ids.b, hilo]), /duplicate|unique/);
await t('b borra voto => votos_count 0', async () => { await as('authenticated', ids.b, `DELETE FROM votos_foro`); return (await db.query(`SELECT votos_count FROM hilos_foro`)).rows[0]; });
await t('autor no puede reportar su hilo', () => as('authenticated', ids.a, `INSERT INTO reportes_moderacion (usuario_reporta_id,hilo_id,motivo) VALUES ($1,$2,'SPAM')`, [ids.a, hilo]), /propio/);
for (const u of ['b', 'c']) await as('authenticated', ids[u], `INSERT INTO reportes_moderacion (usuario_reporta_id,hilo_id,motivo) VALUES ($1,$2,'SPAM')`, [ids[u], hilo]);
await t('2 reportes: sigue ACTIVO', async () => (await db.query(`SELECT estado FROM hilos_foro`)).rows[0]);
await t('reporte duplicado rechazado', () => as('authenticated', ids.b, `INSERT INTO reportes_moderacion (usuario_reporta_id,hilo_id,motivo) VALUES ($1,$2,'OTRO')`, [ids.b, hilo]), /duplicate|unique/);
await as('authenticated', ids.d, `INSERT INTO reportes_moderacion (usuario_reporta_id,hilo_id,motivo) VALUES ($1,$2,'SPAM')`, [ids.d, hilo]);
await t('3 reportes: OCULTO_PREVENTIVO', async () => (await db.query(`SELECT estado FROM hilos_foro`)).rows[0]);
await t('anon ya no ve el hilo', async () => (await as('anon', null, `SELECT count(*)::int n FROM hilos_foro`)).rows[0]);
await t('autor sí ve su hilo oculto', async () => (await as('authenticated', ids.a, `SELECT count(*)::int n FROM hilos_foro`)).rows[0]);
await t('no se comenta en hilo oculto', () => as('authenticated', ids.b, `INSERT INTO comentarios_foro (hilo_id,usuario_id,contenido) VALUES ($1,$2,'x')`, [hilo, ids.b]), /no admite/);
await t('autor elimina su hilo (RPC)', () => as('authenticated', ids.a, `SELECT eliminar_propio_hilo($1)`, [hilo]));
await t('estado ELIMINADO', async () => (await db.query(`SELECT estado FROM hilos_foro`)).rows[0]);
await t('ELIMINADO es terminal', () => db.query(`UPDATE hilos_foro SET estado='ACTIVO'`), /Transición/);
await t('autor ya no ve su hilo eliminado', async () => (await as('authenticated', ids.a, `SELECT count(*)::int n FROM hilos_foro`)).rows[0]);

// modelo vigente único
await db.query(`INSERT INTO versiones_modelo_ia (version_codigo, modelo_path, modelo_sha256, labels_path, num_clases, tamano_bytes, es_vigente) VALUES ('v1.0.0','m/a.tflite',repeat('a',64),'m/l.txt',20,250000,true)`);
await t('segundo modelo vigente rechazado', () => db.query(`INSERT INTO versiones_modelo_ia (version_codigo, modelo_path, modelo_sha256, labels_path, num_clases, tamano_bytes, es_vigente) VALUES ('v1.1.0','m/b.tflite',repeat('b',64),'m/l.txt',20,250000,true)`), /unique|duplicate/);
await t('sha256 en mayúsculas rechazado', () => db.query(`INSERT INTO versiones_modelo_ia (version_codigo, modelo_path, modelo_sha256, labels_path, num_clases, tamano_bytes) VALUES ('v1.2.0','m/c.tflite',repeat('A',64),'m/l.txt',20,250000)`), true);
await t('FAQ con dos destinos rechazada', () => db.query(`INSERT INTO preguntas_frecuentes (tema,pregunta,respuesta,sena_id,articulo_id) VALUES ('t','p','r',$1,gen_random_uuid())`, [sena]), true);
await t('intento con confianza fuera de rango rechazado', () => as('authenticated', ids.a, `INSERT INTO intentos_sena (id,sesion_id,usuario_id,sena_id,resultado,tiempo_ms,confianza_ia,ocurrio_en) VALUES (gen_random_uuid(),$1,$2,$3,'ACIERTO',1,1.5,now())`, [ses, ids.a, sena]), true);

// quiz cultural por apartado, 6 minijuegos + 2 modos cámara, advertencia y tabla recursos
await t('articulo con quiz_jsonb array válido', () => db.query(`INSERT INTO articulos_culturales (slug,tipo,titulo,cuerpo_markdown,quiz_jsonb) VALUES ('ley-675','MARCO_LEGAL','Ley 675','Texto','[{"p":"¿Año?","r":"2009"}]'::jsonb)`));
await t('articulo con quiz_jsonb no-array rechazado', () => db.query(`INSERT INTO articulos_culturales (slug,tipo,titulo,cuerpo_markdown,quiz_jsonb) VALUES ('ley-763','MARCO_LEGAL','Ley 763','Texto','{"invalido":true}'::jsonb)`), true);
await t('sena con advertencia y soporta_camara', () => db.query(`UPDATE senas SET advertencia='Evitar confundir con otra seña', soporta_camara=true WHERE id=$1`, [sena]));
await t('sesion con temporizador y CAMARA_DELETREO', () => as('authenticated', ids.a, `SELECT sincronizar_sesion($1::jsonb,'[]'::jsonb)`, [JSON.stringify({ id: '33333333-3333-4333-8333-333333333333', tipo_actividad: 'CAMARA_DELETREO', ocurrio_en: ahora, duracion_segundos: 45, con_temporizador: true })]));
await t('tabla recursos lectura pública y escritura bloqueada', async () => {
  await db.query(`INSERT INTO recursos (slug,titulo,tipo_recurso,es_local_bundle,orden) VALUES ('guia-lsn','Guía básica LSN','PDF',true,1)`);
  const rec = (await db.query(`SELECT id FROM recursos WHERE slug='guia-lsn'`)).rows[0].id;
  await db.query(`INSERT INTO preguntas_frecuentes (tema,pregunta,respuesta,recurso_id) VALUES ('Guías','¿Hay guía en PDF?','Sí, en Recursos.',$1)`, [rec]);
  const n = (await as('anon', null, `SELECT count(*)::int n FROM recursos`)).rows[0].n;
  if (n !== 1) throw new Error('Expected 1 recurso');
  return { n };
});
await t('anon NO escribe en recursos', () => as('anon', null, `INSERT INTO recursos (slug,titulo,es_local_bundle) VALUES ('x','X',true)`), true);
await t('6 minijuegos + camara activos en tipos_actividad', async () => {
  const n = (await db.query(`SELECT count(*)::int n FROM tipos_actividad WHERE activo`)).rows[0].n;
  if (n !== 7) throw new Error('Esperaba 7 tipos activos, obtuvo ' + n);
  return { activos: n };
});
await t('sesion en SELECCIONA_DIFERENTE aceptada', () => as('authenticated', ids.a, `INSERT INTO sesiones_practica (id,usuario_id,tipo_actividad,ocurrio_en,duracion_segundos) VALUES (gen_random_uuid(),$1,'SELECCIONA_DIFERENTE',now(),45)`, [ids.a]));

console.log(`\nRESULTADO: ${ok} ok, ${fail} fallos`);
console.log((await db.query(`SELECT count(*)::int n FROM pg_tables WHERE schemaname='public'`)).rows[0], 'tablas en public');
console.log((await db.query(`SELECT count(*)::int n FROM pg_tables WHERE schemaname='public' AND NOT rowsecurity`)).rows[0], 'tablas sin RLS');

