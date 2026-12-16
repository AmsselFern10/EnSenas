# Guía de Sincronización con Google Drive — `App_EnSeñas`

Esta carpeta utiliza `rclone` junto con `sync_drive.ps1` y `.rcloneignore` para sincronizar la documentación técnica y respaldos con **`gdrive:EnSeñas/App_EnSeñas`**.

---

## 1. Primera vez en tu PC (bajar todo desde Drive)

Si aún no tienes los archivos de `App_EnSeñas` en tu computadora (o acabas de crear la carpeta vacía), **NO ejecutes `.\sync_drive.ps1`** todavía. Primero baja todo desde Google Drive:

```powershell
rclone copy "gdrive:EnSeñas/App_EnSeñas" "C:\Users\<TU_USUARIO>\Documents\EnSeñas\App_EnSeñas" -P
```

*(Ejemplo para tu compañero: reemplaza `<TU_USUARIO>` por `DTG`).*

---

## 2. Bajar cambios recientes de Drive a tu PC

Si tu compañero subió documentación nueva a Drive y quieres actualizar tu carpeta local:

```powershell
# Simular primero (opcional, para ver qué cambiaría)
rclone sync "gdrive:EnSeñas/App_EnSeñas" "C:\Users\<TU_USUARIO>\Documents\EnSeñas\App_EnSeñas" --filter-from "C:\Users\<TU_USUARIO>\Documents\EnSeñas\App_EnSeñas\.rcloneignore" --dry-run

# Bajar cambios reales
rclone sync "gdrive:EnSeñas/App_EnSeñas" "C:\Users\<TU_USUARIO>\Documents\EnSeñas\App_EnSeñas" --filter-from "C:\Users\<TU_USUARIO>\Documents\EnSeñas\App_EnSeñas\.rcloneignore" -P
```

---

## 3. Subir tus cambios de tu PC a Drive

Cuando hayas hecho cambios en tu PC y quieras subirlos a Google Drive:

```powershell
cd "C:\Users\<TU_USUARIO>\Documents\EnSeñas\App_EnSeñas"

# Simular primero (recomendado)
.\sync_drive.ps1 -DryRun

# Subir cambios reales
.\sync_drive.ps1 -Verbose
```

> **Importante:** `.\sync_drive.ps1` hace `rclone sync` **de tu PC hacia Drive** (espejo). Asegúrate de haber bajado los últimos cambios antes de subir si otra persona editó archivos recientemente.

---

## 4. Qué se ignora automáticamente (`.rcloneignore`)

El archivo `.rcloneignore` excluye dependencias y archivos pesados generados al programar:
- `node_modules/**`, `.expo/**`, `android/build/**`, `ios/build/**`, `dist/**`, `build/**`
- `.git/**`, `.env.local`, `.env.*.local`
- Logs (`*.log`, `sync_log.txt`) y archivos temporales del sistema.

---

## 5. Nota sobre programación en equipo

Cuando ambos estén editando **código fuente** al mismo tiempo, usen **Git / GitHub** para controlar ramas y evitar sobrescribirse cambios, dejando Google Drive / `rclone` como respaldo de documentación y entregables.
