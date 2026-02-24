# VibePeak API Gateway

API REST pública para gestionar trabajos de procesamiento de imágenes de forma asíncrona. Incluye autenticación por API key, créditos, idempotencia, límites de concurrencia por plan y entrega de resultados vía webhook.

---

## Cómo ejecutar

### Con Docker (recomendado)

```bash
docker compose up --build
```

- **Postgres** en `localhost:5440` (usuario/DB: `vibepeak`, password: `vibepeak`).
- **API** en `http://localhost:3000`.
- Al arrancar el servicio `api` se ejecutan las migraciones y seeds automáticamente.

Comprobar: `GET http://localhost:3000/health`.

### En local (sin Docker)

1. Postgres corriendo (por ejemplo solo el contenedor: `docker compose up -d postgres`).
2. Variables de entorno (o `.env` a partir de `.env.example`):

   ```bash
   cp .env.example .env
   ```

3. Instalar y arrancar:

   ```bash
   pnpm install
   pnpm run migrate:latest
   pnpm run seed:run
   pnpm run dev
   ```

**API keys de prueba:**
- `pk_test_12345` — plan Basic (1 job simultáneo, 10 créditos)
- `pk_pro_67890` — plan Pro (5 jobs simultáneos, 100 créditos)

---

## Tests manuales

Archivo **`api.http`** (REST Client en VS Code/Cursor): requests de ejemplo para health, auth, crear job, idempotencia, SSRF, GET job, webhook y callback interno.

## Tests automatizados

Requisito: Postgres corriendo con migraciones y seed aplicados.

```bash
pnpm run seed:run
pnpm test
```

**Qué se testea:**
- SSRF (unit): URLs públicas permitidas; rangos privados, loopback, link-local y webhook sin HTTPS rechazados.
- Auth (integración): Sin header → 401; token inválido → 401.
- POST /v1/jobs (integración): Idempotencia, 202 con formato correcto, 400 por SSRF, 429 por concurrencia.
- GET /v1/jobs/:id (integración): 404 para job inexistente; 200 con body correcto.

**Qué no se testea (alcance del challenge):** webhook con mock de fetch, callback interno aislado, validación exhaustiva de body.

---

## Nota de arquitectura

**Stack:** Node.js + TypeScript, Express, PostgreSQL, Knex.js, pnpm.

**Estructura:** Rutas delgadas que delegan en servicios; middleware de auth (Bearer → hash SHA-256) aplicado a `/v1`; error handler global. La lógica de negocio está en `services/`. Las tablas usan `id` serial como PK interno y `uuid` como identificador público.

**Procesador:** Interfaz en `services/processing/types.ts`; el mock implementa esa interfaz (delay 3–5 s, ~20% fallos, llama a `POST /internal/callback`). Se puede sustituir por una cola real (Cloud Tasks, Bull, SQS) sin cambiar el código del API.

**Seguridad:** Validación anti-SSRF en `imageUrl` y `webhookUrl` (RFC 1918, loopback, link-local); `webhookUrl` exige HTTPS. API keys almacenadas como SHA-256. Webhooks firmados con HMAC-SHA256.

**Trade-offs:** Idempotencia en tabla (simple; con más tráfico convendría Redis). Callback interno en el mismo proceso; en producción el procesador real llamaría desde otro servicio. No hay protección de red en `/internal/callback` más allá de confiar en el entorno (en producción: VPC + lista blanca de IPs o mTLS).

---

## Qué haría diferente con más tiempo

### Corrección

- **Race condition en concurrencia:** Dos requests simultáneas pueden pasar el check al mismo tiempo y crear más jobs de los permitidos. La solución es un `SELECT FOR UPDATE` o advisory lock en Postgres para hacer el check atómico.
- **Job timeout:** Si el procesador nunca llama al callback, el job queda en `QUEUED` bloqueando el slot del usuario indefinidamente. Necesita un worker que marque como `FAILED` los jobs sin respuesta tras X minutos.
- **DNS rebinding (SSRF avanzado):** La URL se valida en el request pero el procesador la resuelve más tarde. Un atacante puede usar DNS rebinding para que apunte a una IP interna en el momento del procesamiento. La defensa real es resolver el DNS en el momento de la validación y usar esa IP resuelta.

### Resiliencia

- **Outbox pattern para webhooks:** Si el servidor se cae entre actualizar el job y entregar el webhook, la entrega se pierde. Un outbox (tabla `webhook_deliveries` + worker) garantiza at-least-once delivery.
- **Circuit breaker hacia el procesador:** Si el procesador está caído, fallar rápido con 503 sin llegar a descontar créditos.
- **Graceful shutdown:** Capturar SIGTERM y esperar a operaciones en vuelo antes de cerrar.
- **Cola real:** Sustituir el mock por Cloud Tasks, SQS o Bull para que el 202 sea inmediato y el procesamiento ocurra fuera del ciclo de vida del request.

### Seguridad

- **Rotación de API keys:** No hay forma de rotar una key comprometida sin borrar el usuario. En producción necesitas emitir una nueva key e invalidar la antigua con período de gracia.
- **Audit log:** Registrar quién hizo qué y cuándo — imprescindible para investigar cobros duplicados u otras incidencias.
- **Seguridad a nivel de arquitectura:** DB y callback interno dentro de VPC, WAF delante del API, secrets en gestor dedicado (Secret Manager), mTLS entre servicios internos.
- **Infra como código con Pulumi:** VPC, base de datos, contenedores y secrets en TypeScript con Pulumi para reproducir entornos (dev/staging/prod) de forma consistente.

### Escalabilidad

- **PgBouncer:** Connection pooling entre la API y Postgres — con múltiples instancias cada una abre su propio pool y Postgres tiene un límite de conexiones.
- **Redis para idempotencia y concurrencia:** La tabla `idempotency_cache` y el count de jobs activos no escalan bien con tráfico alto. Redis con operaciones atómicas es más adecuado.
- **Patrón repositorio:** Extraer las queries a `repositories/` con interfaces definidas — facilita cambiar de motor de DB y testear con mocks sin tocar la lógica de negocio.

### Operaciones y DX

- **Documentación:** Spec OpenAPI generada desde el código, playground interactivo (Swagger UI), y guía de verificación de firma de webhooks para desarrolladores externos.
- **Zero-downtime migrations:** Estrategia expand/contract para no bloquear la DB en deploys.
- **Rate limiting global:** Límite de requests por minuto por API key, además del límite de concurrencia por plan.
- **Reintentos de webhook desde admin:** `POST /admin/jobs/:id/retry-webhook` para reintentar manualmente entregas fallidas.
- **Expiración de jobs:** Limpiar jobs completados/fallidos antiguos para no crecer indefinidamente.
- **Observabilidad:** Logs estructurados con correlation ID, métricas de jobs y latencia de webhook, health check que verifique conexión a DB.
- **Tests:** Webhook con mock de `fetch`, 402 por créditos y tests E2E con contenedores reales.
