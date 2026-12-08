# EJECUCIÓN DE MIGRACIONES EN SUPABASE (SQL EDITOR)

Estas instrucciones son para **ejecutar tú mismo** las migraciones desde el SQL Editor de Supabase. El proyecto local **no aplica cambios remotos** sin tu autorización.

## Antes de empezar

1. Entra a <https://supabase.com/dashboard> y abre tu proyecto.
2. Verifica que `.env.local` ya tenga:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (o la anon JWT clásica).
3. **No uses la clave `service_role`** en la app ni en el navegador.

## Orden de ejecución

En **SQL Editor → New query**, pega el contenido de un archivo, pulsa **Run** y espera `Success. No rows returned` (o el mensaje equivalente). Repite en este orden:

| # | Archivo fuente | Archivo listo para pegar | Qué crea |
|---|----------------|--------------------------|----------|
| 1 | `migrations/20261130000000_schema.sql` | `BLOQUE_1.sql` | Tablas de perfiles, estaciones, reportes, fotos, mensajería, favoritos, bloqueos, notificaciones y denuncias; índices y comentarios. |
| 2 | `migrations/20261130000001_functions_triggers.sql` | `BLOQUE_2.sql` | Perfil automático al registrarse, confiabilidad, límites de frecuencia, notificaciones y permisos de conversación. |
| 3 | `migrations/20261130000002_rls_policies.sql` | `BLOQUE_3.sql` | Row Level Security: lectura pública, escritura solo con sesión y administración con rol. |
| 4 | `migrations/20261130000003_storage_realtime.sql` | `BLOQUE_4.sql` | Buckets Storage, políticas por usuario y publicación Realtime de las tablas necesarias. |
| 5 | `seed.sql` | `BLOQUE_5.sql` | Las **26 estaciones operativas** y un chat por estación. **No crea usuarios ni reportes ficticios.** |
| 6 | `migrations/20261203000000_security_hardening.sql` | `BLOQUE_6_CORRECCION_SEGURIDAD.sql` | Endurecimiento de RLS: invitaciones privadas, perfil protegido, imágenes del autor y fechas del servidor. **No borra tablas ni datos.** |
| 7 | `migrations/20261205000000_own_reports_management.sql` | `BLOQUE_7_MIS_REPORTES.sql` | Borrado de reportes propios sin límite de tiempo, contador de reportes y ocultamiento del reporte ficticio de pruebas. **No elimina información de otras cuentas.** |
| 8 | `migrations/20261208000000_roles_administration.sql` | `BLOQUE_8_ROLES_ADMINISTRACION.sql` | Administrador único, motivos de suspensión, configuración operativa, auditoría, RPC de moderación, límites anti-spam y privacidad de conversaciones y fotos. **No borra tablas ni datos.** |

Los archivos `BLOQUE_*.sql` están en la raíz del proyecto y contienen solo SQL ejecutable, sin comentarios ni encabezados.

> **Proyecto ya existente:** si ya ejecutaste los bloques 1–7, **no los repitas**. Ejecuta únicamente el bloque 8. Es idempotente: crea lo que falta, reemplaza funciones y políticas y regulariza los roles. El archivo `BLOQUE_8_REVERSION.sql` documenta cómo desactivar el bloque sin borrar la auditoría.

Los archivos están diseñados para poder repetirse: usan `create table if not exists`, `create or replace function`, `drop policy if exists` y `on conflict do nothing`. La semilla **no sobrescribe estaciones existentes**. No hay `drop table`, `delete from`, `truncate` ni borrado de columnas. Aun así, ejecútalos una sola vez por proyecto.

## Verificación después de cada paso

Puedes pegar estas consultas en el SQL Editor para comprobar:

```sql
-- 1. Tablas creadas
select tablename
from pg_tables
where schemaname = 'public'
order by tablename;
```

Deben aparecer, entre otras: `profiles`, `stations`, `reports`, `report_confirmations`, `report_images`, `station_chats`, `conversations`, `conversation_members`, `messages`, `notifications`, `favorites`, `user_blocks`, `content_reports`.

```sql
-- 2. Políticas RLS activas
select tablename, policyname
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
```

```sql
-- 3. Buckets Storage
select id, name, public, file_size_limit
from storage.buckets
order by name;
```

Deben aparecer `avatars` (público), `message-images` (privado) y `report-images` (privado; la app usa URLs firmadas).

```sql
-- 4. Realtime
select tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
order by tablename;
```

Deben aparecer `reports`, `report_confirmations`, `report_images`, `messages`, `notifications`.

```sql
-- 5. Semilla
select count(*) as total_estaciones from public.stations;
select name from public.stations order by order_index limit 3;
select count(*) as chats from public.station_chats;
```

`total_estaciones` debe ser **26** y `chats` **26**. Las primeras estaciones deben ser Bayóvar, Santa Rosa y San Martín.

```sql
-- 6. Borrado de reportes propios y contador
select policyname, cmd, qual
from pg_policies
where schemaname = 'public' and tablename = 'reports'
order by policyname;

select tgname
from pg_trigger
where tgrelid = 'public.reports'::regclass
  and tgname = 'reports_decrement_count';
```

Debe existir la política `usuario elimina su reporte` con condición `user_id = auth.uid()` y el disparador `reports_decrement_count`.

```sql
-- 7. Bloque 8: administrador único, auditoría y privacidad
select id, username, role, is_suspended
from public.profiles
order by created_at;

select key, value from public.app_settings order by key;

select action, target_type, created_at
from public.admin_audit_log
order by created_at desc
limit 10;

select policyname, cmd
from pg_policies
where schemaname = 'public'
  and tablename in ('conversations', 'conversation_members', 'messages')
order by tablename, policyname;

-- 8. Endurecimiento: las funciones internas no deben ser ejecutables por clientes
select p.proname, r.rolname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join (values ('anon'), ('authenticated')) as r(rolname)
where n.nspname = 'public'
  and p.proname in (
    'handle_new_user', 'enforce_rate_limit', 'refresh_report_scores',
    'protect_profile_privileged_fields', 'protect_primary_admin_fields',
    'prevent_self_role_change'
  )
  and has_function_privilege(r.rolname, p.oid, 'execute')
order by p.proname, r.rolname;
```

La última consulta debe devolver **0 filas**. Si devuelve alguna, el bloque 8 no se aplicó por completo.

La cuenta principal debe ser la única con `role = 'admin'`; el resto debe tener `role = 'user'`. Si una base antigua conserva cuentas con `role = 'moderator'`, el bloque 8 las mantiene para no romper datos, pero **no les concede acceso al panel ni privilegios RLS**. Las políticas de conversaciones y mensajes **no deben mencionar** `is_admin()` ni `is_moderator()`. La tabla `admin_audit_log` se llena automáticamente al usar el panel.

El bloque 8 también revoca `EXECUTE` de las funciones internas y de trigger: solo `is_admin()`, `is_suspended()`, `current_user_role()`, `can_access_conversation()` y `can_read_message_image()` quedan disponibles para evaluar políticas RLS. Los límites anti-spam y la denuncia duplicada se serializan por usuario con un bloqueo transaccional (`pg_advisory_xact_lock`), de modo que dos solicitudes simultáneas no pueden superar el límite. El índice único de denuncias se crea solo si no existen duplicados previos; si los hubiera, no se borra nada y un trigger impide que se acumulen nuevos.

Para comprobar la protección de la cuenta principal, intenta desde el SQL Editor:

```sql
update public.profiles set role = 'user'
where id = 'b684db5f-fc6d-4353-b1ca-0ef3fff5ceb6';
```

Debe responder con un error de protección. **No uses `service_role` para saltar esta protección.**

## Qué hace cada bloque

### Esquema

- `profiles`: datos públicos del usuario. El correo permanece en `auth.users`.
- `stations`: catálogo de la Línea 1 con coordenadas referenciales y dirección.
- `reports`: nivel de congestión, personas aproximadas, cola en metros, rango de espera, dirección, incidencia, comentario y confianza.
- `report_confirmations`: confirmar/contradecir, con restricción de un voto por usuario y reporte.
- `report_images`: relación entre reportes y fotos subidas a Storage.
- `messages`: chat general L1, chat por estación y conversaciones privadas.
- `notifications`: avisos con `dedupe_key` para evitar repeticiones.
- `favorites`: estaciones favoritas y preferencias de alerta por estación.
- `user_blocks` y `content_reports`: bloqueos y denuncias para moderación.

### Funciones y disparadores

- `handle_new_user`: crea el perfil público cuando se registra un usuario.
- `calculate_db_reliability`: calcula confianza de 0 a 100 según antigüedad, votos y reputación.
- `report_confirmations_stats`: actualiza contadores y confianza al confirmar/contradecir.
- `enforce_rate_limit`: limita reportes y mensajes para reducir spam.
- `notify_report_created`: notifica congestión alta, mejorías e incidencias a usuarios con favoritos.
- `notify_private_message` y `notify_conversation_request`: avisos de mensajería.
- `can_access_conversation` y `can_read_message_image`: privacidad de fotos en conversaciones.

### RLS

- Consulta pública habilitada para estaciones, reportes visibles y perfiles.
- Publicar reportes o mensajes exige `auth.uid()` y cuenta no suspendida.
- Solo el autor puede borrar su mensaje (borrado lógico) o cualquier reporte propio; nadie puede borrar reportes de otra cuenta.
- El bloque 8 deja un único administrador: la cuenta principal. Las labores de moderación se ejecutan mediante RPC que validan el rol, exigen motivo y escriben en `admin_audit_log`. El valor heredado `moderator` se conserva sin privilegios para no romper cuentas antiguas.
- El administrador no puede leer conversaciones privadas ni mensajes privados ajenos. Una denuncia permite marcar el mensaje como eliminado sin exponer su contenido.
- Al borrar un reporte propio se eliminan sus fotos de Storage, se descuenta el contador del perfil y la estación se recalcula con los reportes vigentes.
- Suspensiones, retiros de reportes, denuncias, imágenes, estaciones y configuración solo se aplican por RPC auditadas; no hay escritura directa del panel sobre esas tablas.
- El bloque 6 impide que un invitado se acepte a sí mismo, que mueva su membresía a otra conversación, que altere su reputación/contadores o que adjunte fotos a reportes ajenos.
- Las fechas de reportes y mensajes las fija el servidor; los clientes no pueden publicar con fechas futuras para mantener información «vigente» artificialmente.

### Storage y Realtime

- `avatars`: lectura pública; escritura solo en la carpeta del usuario (`<user_id>/...`).
- `report-images`: **privado**. La app genera URLs firmadas de corta duración que respetan la moderación y ocultan las fotos de reportes retirados.
- `message-images`: privado; lectura según chat general, estación o conversación aceptada.
- Las fotos se comprimen en el navegador y se convierten a WebP, eliminando EXIF.
- Realtime se limita a las tablas que la interfaz necesita actualizar.

## Después de ejecutar

1. Reinicia `npm run dev` si estaba abierto.
2. Entra a `/estaciones`: ya no debe aparecer el aviso de configuración pendiente.
3. Si aún no hay reportes, el estado debe decir **«Sin información»**: eso es correcto.
4. Regístrate con correo o Google y prueba `/reportar`, `/chat`, `/mensajes` y `/perfil`.
5. Inicia sesión con la cuenta principal: su perfil se crea con rol `admin` automáticamente. Si el perfil ya existía, el bloque 8 lo regulariza. Abre `/admin`; la insignia y el botón **Panel administrativo** aparecen en el perfil y en la cabecera.

> No cambies roles manualmente. El bloque 8 impide que otra cuenta sea administradora y protege la cuenta principal contra suspensión, degradación o eliminación.
