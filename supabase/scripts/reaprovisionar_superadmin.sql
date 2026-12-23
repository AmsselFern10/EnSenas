-- ============================================================================
-- EnSeñas — Re-aprovisionamiento del SUPER_ADMIN tras reinicio (solo manual)
-- Proyecto: hybxbsvboterhjsjxzdx
--
-- ⚠️  NO EJECUTAR AUTOMÁTICAMENTE. Ejecutar manualmente, con un rol privilegiado
--     (p. ej. service_role), ÚNICAMENTE después de aplicar la línea base
--     consolidada y el seed provisional.
--
-- Objetivo (idempotente, NO crea ni borra la cuenta de autenticación):
--   1. Localiza el id real de `fernandoamssel@gmail.com` en auth.users.
--   2. Crea/sincroniza su registro en perfiles y preferencias_usuario,
--      compensando que el disparador handle_new_user no corre para cuentas
--      preexistentes.
--   3. Inserta/reactiva su fila en admin_usuarios con rol SUPER_ADMIN y activo.
--   4. Muestra la verificación recomendada del metadato protegido de aplicación
--      (app_metadata.admin_role) para conservar el rol y el MFA intactos.
--
-- Nota: NO se manipulan credenciales, contraseñas ni factores MFA. La cuenta
--       de autenticación y su MFA permanecen tal cual; solo se reconcilian las
--       filas de la base de datos.
-- ============================================================================

DO $$
DECLARE
    v_uid uuid;
BEGIN
    SELECT u.id INTO v_uid
      FROM auth.users AS u
     WHERE lower(u.email) = 'fernandoamssel@gmail.com'
     ORDER BY u.created_at ASC
     LIMIT 1;

    IF v_uid IS NULL THEN
        RAISE NOTICE 'No se encontró la cuenta fernandoamssel@gmail.com en auth.users; no se realizó ningún cambio.';
        RETURN;
    END IF;

    -- 2. Perfil: no sobrescribe un alias ya elegido por el usuario; solo garantiza
    --    cuenta ACTIVA (limpia cualquier suspensión previa del entorno).
    INSERT INTO public.perfiles (id, alias, estado_cuenta, motivo_suspension, suspendido_en)
    VALUES (v_uid, 'Fernando Amssel', 'ACTIVO', NULL, NULL)
    ON CONFLICT (id) DO UPDATE
        SET estado_cuenta = 'ACTIVO',
            motivo_suspension = NULL,
            suspendido_en = NULL;

    -- Preferencias por defecto (compensa que el trigger no corrió).
    INSERT INTO public.preferencias_usuario (usuario_id)
    VALUES (v_uid)
    ON CONFLICT (usuario_id) DO NOTHING;

    -- 3. Control administrativo: SUPER_ADMIN activo.
    INSERT INTO public.admin_usuarios (usuario_id, rol, activo)
    VALUES (v_uid, 'SUPER_ADMIN', true)
    ON CONFLICT (usuario_id) DO UPDATE
        SET rol = 'SUPER_ADMIN',
            activo = true;

    RAISE NOTICE 'SUPER_ADMIN % re-aprovisionado correctamente.', v_uid;
END;
$$;

-- ----------------------------------------------------------------------------
-- Verificación recomendada (lectura): rol en app_metadata + filas reconciliadas.
-- El app_metadata lo gestiona Supabase Auth, NO se modifica por SQL en producción.
-- ----------------------------------------------------------------------------
SELECT
    u.id,
    u.email,
    COALESCE(u.raw_app_meta_data ->> 'admin_role', '(sin admin_role)') AS admin_role_actual,
    a.rol                                                          AS rol_en_admin_usuarios,
    a.activo                                                       AS activo_en_admin_usuarios,
    p.estado_cuenta                                                AS estado_cuenta_perfil
FROM auth.users AS u
LEFT JOIN public.admin_usuarios AS a ON a.usuario_id = u.id
LEFT JOIN public.perfiles       AS p ON p.id = u.id
WHERE lower(u.email) = 'fernandoamssel@gmail.com';

-- ----------------------------------------------------------------------------
-- SI `admin_role_actual` NO es 'SUPER_ADMIN', corregir mediante la Admin API de
-- Supabase (mantiene MFA intacto y evita tocar auth.users por SQL):
--
--   const { error } = await supabase.auth.admin.updateUserById(
--     '<id del usuario>',
--     { app_metadata: { admin_role: 'SUPER_ADMIN' } }
--   );
--
-- Equivalentemente desde la CLI:
--   supabase functions serve  (o el Dashboard: Authentication > Users > app_metadata)
--
-- NO usar: UPDATE auth.users SET raw_app_meta_data = ... (fuera de contrato en producción).
-- ----------------------------------------------------------------------------
