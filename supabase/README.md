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

Los archivos `BLOQUE_*.sql` están en la raíz del proyecto y contienen solo SQL ejecutable, sin comentarios ni encabezados.

> **Proyecto ya existente:** si ya ejecutaste los bloques 1–6, **no los repitas**. Ejecuta únicamente el bloque 7. Es idempotente: reemplaza la política de borrado, agrega el disparador del contador y oculta el reporte ficticio solo si conserva exactamente los datos de prueba.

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

Deben aparecer `avatars`, `message-images` (privado) y `report-images` (público).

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
- Moderadores y administradores pueden ocultar reportes y resolver denuncias, pero no borrar reportes ajenos desde la aplicación.
- Al borrar un reporte propio se eliminan sus fotos de Storage, se descuenta el contador del perfil y la estación se recalcula con los reportes vigentes.
- Roles y suspensiones solo los puede cambiar un administrador.
- El bloque 6 impide que un invitado se acepte a sí mismo, que mueva su membresía a otra conversación, que altere su reputación/contadores o que adjunte fotos a reportes ajenos.
- Las fechas de reportes y mensajes las fija el servidor; los clientes no pueden publicar con fechas futuras para mantener información «vigente» artificialmente.

### Storage y Realtime

- `report-images` y `avatars`: lectura pública; escritura solo en la carpeta del usuario (`<user_id>/...`).
- `message-images`: privado; lectura según chat general, estación o conversación aceptada.
- Las fotos se comprimen en el navegador y se convierten a WebP, eliminando EXIF.
- Realtime se limita a las tablas que la interfaz necesita actualizar.

## Después de ejecutar

1. Reinicia `npm run dev` si estaba abierto.
2. Entra a `/estaciones`: ya no debe aparecer el aviso de configuración pendiente.
3. Si aún no hay reportes, el estado debe decir **«Sin información»**: eso es correcto.
4. Regístrate con correo o Google y prueba `/reportar`, `/chat`, `/mensajes` y `/perfil`.
5. Para ver el panel administrativo, cambia tu rol a `admin` desde SQL Editor **solo para tu usuario**:

```sql
update public.profiles
set role = 'admin'
where username = 'TU_USUARIO';
```

Luego entra a `/admin`.
