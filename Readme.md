# VibePeak API Gateway

API REST pública para gestionar trabajos de procesamiento de imágenes de forma asíncrona. Incluye autenticación por API key, créditos, idempotencia, límites de concurrencia por plan y entrega de resultados vía webhook.

## Cómo ejecutar

### Con Docker (recomendado)

```bash
docker compose up --build
```

- **Postgres** en `localhost:5440` (usuario/DB: `vibepeak`, password: `vibepeak`).
- **API** en `http://localhost:3000`.
- Al arrancar el servicio `api` se ejecutan las migraciones y luego se inicia el servidor.

Comprobar: `GET http://localhost:3000/health`.

### En local (sin Docker)

1. Postgres corriendo (por ejemplo solo el contenedor: `docker compose up -d postgres`).
2. Variables de entorno (o `.env` a partir de `.env.example`):

   ```bash
   cp .env.example .env
   # Ajustar DB_PORT=5440 si Postgres está en 5440
   ```

3. Instalar y arrancar:

   ```bash
   pnpm install
   pnpm run migrate:latest
   pnpm run seed:run
   pnpm run dev
   ```

- **API key de prueba:** `Authorization: Bearer pk_test_12345` (usuario basic, 10 créditos).

### Tests manuales

- Archivo **`api.http`** (REST Client en VS Code/Cursor): requests de ejemplo para health, auth, crear job, idempotencia, SSRF, GET job, webhook y callback interno.

### Tests automatizados

Requisito: Postgres corriendo con migraciones y seed aplicados (mismo entorno que desarrollo).

```bash
pnpm run migrate:latest
pnpm run seed:run
pnpm test
```

**Qué se testea**

- **SSRF (unit):** `validateUrl` y `validateWebhookUrl`: URLs públicas permitidas; rangos privados, loopback, link-local y webhook sin HTTPS rechazados.
- **Auth (integración):** Sin header → 401; token inválido → 401.
- **POST /v1/jobs (integración):** Idempotencia (misma key → misma respuesta); 202 con jobId/statusUrl; 400 por SSRF y por webhook no HTTPS; 429 al superar concurrencia del plan.
- **GET /v1/jobs/:id (integración):** 404 para job inexistente; 200 con body correcto cuando el job existe y pertenece al usuario.

**Qué no se testea (alcance del challenge)**

- Webhook (HMAC, reintentos): requiere mock de `fetch` y varios escenarios.
- Callback interno aislado: cubierto de forma indirecta por el flujo.
- Validación exhaustiva de body (Zod u otro).
- Migraciones.

---

## Nota de arquitectura

**Stack:** Node.js + TypeScript, Express, PostgreSQL, Knex.js (migraciones y queries), pnpm.

**Estructura:** Rutas delgadas que delegan en servicios; middleware de auth (Bearer → usuario por hash SHA-256 de la key) aplicado a `/v1`; error handler global. La lógica de negocio está en `services/` (jobs, webhook, procesador). Las tablas usan `id` serial como PK interno y `uuid` como identificador público (nunca se expone el id numérico).

**Base de datos:** Tablas `plans` (límites por plan), `users` (key_hash, key_secret, plan_id, credits), `jobs` (status enum QUEUED/PROCESSING/COMPLETED/FAILED), `idempotency_cache`. Las migraciones se ejecutan al levantar el contenedor API.

**Procesador:** Interfaz en `services/processing/types.ts`; el mock implementa esa interfaz (delay 3–5 s, ~20 % fallos, llama a `POST /internal/callback`). Se puede sustituir por una cola real (Cloud Tasks, Bull, etc.) sin cambiar el resto del API.

**Seguridad:** Validación anti-SSRF en `imageUrl` y `webhookUrl` (rangos privados RFC 1918, loopback, link-local); `webhookUrl` exige HTTPS. API keys almacenadas como SHA-256.

**Webhook:** Tras actualizar el job en el callback interno, si el job tiene `webhook_url` se envía el payload firmado con HMAC-SHA256 (cabeceras `X-Signature`, `X-Timestamp`) y hasta 3 reintentos con backoff 1s, 2s, 4s; no se reintenta en 4xx.

**Trade-offs:** Idempotencia guardada en tabla (simple; con más tráfico podría ser Redis). Callback interno en el mismo proceso (el mock hace fetch a la propia API); en producción el procesador real llamaría desde otro servicio. No hay rate limiting global ni protección específica del endpoint `/internal/callback` más allá de la red (en producción convendría lista blanca de IPs o API key interna).

---

## Qué haría diferente con más tiempo

- **Cola real:** Sustituir el mock por una cola (Redis/Bull, Cloud Tasks, SQS) para desacoplar el despacho del ciclo de vida del request y escalar el procesamiento.
- **Protección del callback interno:** Autenticación (API key interna o mTLS) o restricción por IP para `POST /internal/callback`.
- **Rate limiting:** Límite global por API key (p. ej. req/min) además del límite de concurrencia por plan.
- **Observabilidad:** Logs estructurados, métricas (trabajos creados/completados/fallidos, latencia del webhook) y health que compruebe conexión a DB.
- **Tests:** Ampliar cobertura (webhook con mock de fetch, 402 por créditos) y tests E2E con contenedores.
- **Validación de entrada:** Schema validation (p. ej. Zod) en el body de POST `/v1/jobs` y del callback interno.
