# Reporte Estación

Plataforma web/PWA **colaborativa e independiente** para consultar y reportar en tiempo real la congestión, colas, esperas e incidencias de la **Línea 1 del Metro de Lima y Callao**.

> No es un canal oficial del Metro de Lima y Callao ni de la ATU. Las esperas son estimaciones aportadas por pasajeros, no tiempos oficiales.

## Estado del proyecto

- ✅ FASE 1 — Arquitectura Next.js 16 + TypeScript + Tailwind 4, catálogo verificado de 26 estaciones, PWA y UI base.
- ✅ FASE 2 — Migraciones SQL, RLS, Storage, Realtime, autenticación (correo y Google), perfil y recuperación.
- ✅ FASE 3 — Reportes con foto opcional, confianza, confirmaciones, detalle de estación, geolocalización opcional y rutas alternativas.
- ✅ FASE 4 — Chat general L1, chat por estación, mensajería privada con aceptación, bloqueos, denuncias y notificaciones.
- ✅ FASE 5 — Panel administrativo con autorización en servidor + RLS, estadísticas, tendencias y moderación.
- ✅ FASE 6 — Conexión verificada con Supabase, pruebas automatizadas y endurecimiento de RLS.
- ✅ FASE 7 — «Mis reportes», eliminación de reportes propios con confirmación, borrado seguro de fotografías y RLS de propiedad.
- ✅ FASE 8 — Administrador único, panel `/admin` con dashboard y secciones, auditoría inmutable, motivos de suspensión, privacidad de conversaciones y fotos con URLs firmadas.
- ⏳ Despliegue — GitHub y Vercel (requiere autorización explícita).

## Requisitos

- Node.js 20.9 o superior (probado con v24.21.0).
- npm 11 o superior.
- Un proyecto de Supabase con PostgreSQL, Auth, Storage y Realtime.

## Instalación local

```bash
npm install
cp .env.example .env.local
npm run dev
```

Abre <http://localhost:3000>.

## Variables de entorno

Copia `.env.example` a `.env.local` y completa **solo datos públicos**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_TU_CLAVE_PUBLICA
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Si tu proyecto usa la clave anon JWT clásica, cambia la segunda línea por `NEXT_PUBLIC_SUPABASE_ANON_KEY=...`. La app acepta ambos formatos.

⚠️ Nunca coloques la clave `service_role` en `.env.local`, en el repositorio ni en el cliente. La seguridad se aplica con RLS y verificaciones en el servidor. `.env.local` está ignorado por Git.

## Configuración de Supabase

1. En **Project Settings → API**, copia la URL y la clave pública (`publishable` o `anon public`).
2. En **SQL Editor**, ejecuta en orden los archivos de la raíz del proyecto:
   1. `BLOQUE_1.sql`
   2. `BLOQUE_2.sql`
   3. `BLOQUE_3.sql`
   4. `BLOQUE_4.sql`
   5. `BLOQUE_5.sql`
   6. `BLOQUE_6_CORRECCION_SEGURIDAD.sql`
   7. `BLOQUE_7_MIS_REPORTES.sql`
   8. `BLOQUE_8_ROLES_ADMINISTRACION.sql`
3. Los bloques equivalen a `supabase/migrations/` y `supabase/seed.sql`. La semilla registra únicamente las 26 estaciones operativas y sus chats; **no crea usuarios ni reportes ficticios**.
4. Si ya ejecutaste los bloques 1–7 en un proyecto existente, ejecuta **solo** `BLOQUE_8_ROLES_ADMINISTRACION.sql`. Crea la auditoría, la configuración y las RPC de moderación, protege la cuenta principal y retira el acceso administrativo a conversaciones privadas. No borra tablas ni datos. El procedimiento de reversión está en `BLOQUE_8_REVERSION.sql`.
5. En **Authentication → Providers → Email**, mantén activa la confirmación de correo.
6. En **Authentication → URL Configuration**, registra:
   - `http://localhost:3000/auth/callback`
   - `http://localhost:3000/auth/confirm`
   - las mismas rutas con tu dominio de producción.
7. En **Authentication → Email Templates**, para que la verificación funcione también si el enlace se abre en otro dispositivo, usa enlaces `token_hash`:
   - Confirmación: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
   - Recuperación: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/nueva-clave`
8. En **Authentication → Providers → Google**, activa el proveedor y pega el `Client ID` y `Client Secret` de Google Cloud.
9. En Google Cloud Console:
   - crea un proyecto y habilita la API de Google Identity/OAuth2;
   - configura la pantalla de consentimiento;
   - crea credenciales de **ID de cliente OAuth web**;
   - autoriza como URI de redirección el **Callback URL** que muestra Supabase, por ejemplo `https://TU-REF.supabase.co/auth/v1/callback`.

La guía completa también está en la ruta `/documentacion` de la aplicación.

## Scripts

```bash
npm run dev        # servidor de desarrollo
npm run build      # compilación de producción
npm start          # servidor de producción
npm run typecheck  # verificación de tipos
npm run lint       # ESLint
npm test           # pruebas unitarias (Vitest)
npm run test:watch # pruebas en modo observación
```

## Decisiones de diseño

- **Sin estados inventados:** si no hay reportes dentro de la ventana de 30 minutos, la estación se muestra como «Sin información».
- **Confiabilidad transparente:** se calcula con antigüedad, confirmaciones, contradicciones y reputación; es una orientación, no una verdad oficial.
- **Privacidad:** la geolocalización es opcional y se procesa solo en el dispositivo. Las fotos se comprimen en el navegador y se eliminan metadatos EXIF.
- **Reportes propios:** cada usuario ve y elimina únicamente sus reportes desde `/perfil`, con confirmación previa. Al borrar se retiran también sus fotos y el estado de la estación se recalcula con los reportes vigentes.
- **Seguridad:** consulta pública; publicar exige sesión verificada. RLS, Zod, rutas de redirect validadas, cabeceras de seguridad y buckets con políticas por usuario.
- **Realtime eficiente:** se usan canales por sala y se evita cachear respuestas autenticadas en el service worker.
- **Rendimiento:** consultas limitadas, índices en SQL, imágenes bajo demanda y actualizaciones con debounce.

## Repositorio y despliegue

El repositorio ya está vinculado a `https://github.com/carrillocordovaf-tech/REPORTE-ESTACION.git`.

- No se hacen `push` a GitHub sin autorización explícita.
- No se aplican migraciones remotas, se modifican servicios externos ni se despliega sin autorización explícita.
- Para Vercel configura **solo variables públicas**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://wihimcoqowhmmrdaxmwb.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
NEXT_PUBLIC_SITE_URL=https://TU-DOMINIO.vercel.app
```

- En Supabase → **Authentication → URL Configuration**, agrega `https://TU-DOMINIO.vercel.app/auth/callback` y `https://TU-DOMINIO.vercel.app/auth/confirm`. Mantén las URLs de `localhost` mientras sigas probando en local.
- El **Client ID/Secret de Google** y `service_role` nunca van en Vercel ni en el repositorio; el secreto de Google se pega únicamente en Supabase.
- En Google Cloud, el **Redirect URI** sigue siendo el callback de Supabase (`https://TU-REF.supabase.co/auth/v1/callback`), no el dominio de Vercel.

Hecho con **FACC** para los pasajeros.
