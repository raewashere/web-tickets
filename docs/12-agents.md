---
title: "Agents Guide — BoletoCoqueto (TicketFlow)"
description: "Guía de contexto, convenciones y flujos para agentes de IA que trabajan en el repositorio."
updated: 2026-12-20
---

# Agents Guide — BoletoCoqueto (TicketFlow)

> Este documento está escrito para agentes de IA que trabajarán en el código de TicketFlow. Su propósito es darte todo el contexto necesario para entender el proyecto, sus convenciones y cómo navegar el código eficientemente.

---

## 1. Qué es BoletoCoqueto (TicketFlow)

BoletoCoqueto (`boletocoqueto.com`, repositorio *TicketFlow*) es una **plataforma de venta de boletos online** para artistas independientes en Latinoamérica. Es un **monorepo Nx** con:
- **3 apps Angular 22** (`apps/admin`, `apps/backoffice` y `store/`)
- **1 proyecto Supabase** (PostgreSQL + Auth + Storage + Edge Functions Deno)
- **3 librerías compartidas** (`@ticketflow/data-access`, `@ticketflow/models`, `@ticketflow/shared-ui`)
- **Skills y MCP oficiales de Angular** instalados en `.agents/skills/` (`angular-developer`, `angular-new-app`) y `.agents/plugins/angular-cli/` (`ng mcp`)

---

## 2. Cómo Navegar el Código (Graphify First)

> **Regla Graphify:** Antes de hacer búsquedas amplias (`grep`/`find`) en el repositorio, lee primero **`/home/rtorres/tickets/web-tickets/graphify-out/GRAPH_REPORT.md`** (y opcionalmente **`graphify-out/graph.json`**). Ahí están mapeados los *God Nodes*, las 8 comunidades funcionales y las aristas entre componentes Angular, Edge Functions y RPCs de PostgreSQL.

### Raíz del workspace

```
/home/rtorres/tickets/web-tickets/
├── graphify-out/            ← Grafo de conocimiento (GRAPH_REPORT.md + graph.json)
├── docs/                    ← Documentación técnica, backlog y especificaciones
└── ticketflow/              ← AQUÍ está el código del monorepo Nx
    ├── apps/admin/           ← Portal del artista y doorman
    ├── apps/backoffice/      ← Portal Super-Admin
    ├── store/                ← Tienda pública (compradores e invitados)
    ├── data-access/          ← @ticketflow/data-access (SupabaseService, AuthService)
    ├── models/               ← @ticketflow/models (interfaces TS + database.types.ts)
    ├── shared-ui/            ← @ticketflow/shared-ui (componentes UI compartidos)
    └── supabase/             ← Migraciones SQL (001–022) + Edge Functions Deno
```

### Aliases de Path (TypeScript)

| Alias | Ubicación real |
|-------|----------------|
| `@ticketflow/data-access` | `ticketflow/data-access/src/index.ts` |
| `@ticketflow/models` | `ticketflow/models/src/index.ts` |
| `@ticketflow/shared-ui` | `ticketflow/shared-ui/src/index.ts` |

---

## 3. Patrones del Código

### Patrón de Feature (Vertical Slice)

Cada funcionalidad es un directorio autocontenido. Este es el patrón SIEMPRE seguido:

```
features/mi-feature/
├── mi-feature-list/
│   └── mi-feature-list.component.ts   ← standalone: true
├── mi-feature-form/
│   └── mi-feature-form.component.ts   ← standalone: true
├── mi-feature.service.ts            ← @Injectable({ providedIn: 'root' })
├── mi-feature.model.ts             ← interfaces TypeScript
└── mi-feature.routes.ts            ← loadComponent / loadChildren
```

**Regla clave:** NUNCA crear carpetas globales de componentes. Todo va en su feature.

### Patrón de Componente (Angular 22 + Official Angular Skills)

> Antes de generar o refactorizar componentes, formularios, rutas o tests, consulta el skill oficial instalado en **`.agents/skills/angular-developer/SKILL.md`** y sus referencias en `.agents/skills/angular-developer/references/`.

Reglas obligatorias en componentes:
- **Standalone sin `CommonModule`**: Importar únicamente los pipes/directivas usados (`DatePipe`, `CurrencyPipe`, `RouterLink`, etc.). **Nunca** importar `CommonModule`.
- **Control Flow nativo**: Usar exclusivamente `@if`, `@for` (siempre con `track`), `@switch` y `@defer`. **Prohibido** usar `*ngIf`, `*ngFor` o `*ngSwitch`.
- **Self-closing tags**: Usar siempre etiquetas auto-cerradas cuando un componente no proyecta contenido (`<tf-spinner />`, `<router-outlet />`).
- **Signals API completa**:
  - Estado y derivados: `signal()`, `computed()`, `linkedSignal()`.
  - Entradas/salidas/queries: `input()`, `input.required()`, `model()`, `output()` (sin prefijo `on`), `viewChild()`, `contentChild()`. **No** usar `@Input()`, `@Output()` ni `@ViewChild()` en código nuevo.
  - Carga asíncrona reactiva: Preferir `resource()` cuando la consulta depende de signals reactivos.
- **Host bindings**: Usar `host: { ... }` en `@Component` en lugar de `@HostBinding` / `@HostListener`.
- **Inyección de dependencias**: Siempre `inject()` como inicializador de campo; **cero** DI por constructor.

```typescript
import { Component, inject, input, output, resource } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'admin-event-list',
  imports: [DatePipe, RouterLink],
  template: `
    @if (eventsResource.isLoading()) {
      <tf-spinner />
    } @else if (eventsResource.error()) {
      <p class="text-light-error dark:text-dark-error">Error cargando eventos</p>
    } @else if (eventsResource.hasValue()) {
      @for (ev of eventsResource.value(); track ev.id) {
        <article>
          <h3>{{ ev.title }}</h3>
          <span>{{ ev.event_date | date: 'dd/MM/yyyy HH:mm' }}</span>
          <button type="button" (click)="eventSelected.emit(ev.id)">Ver</button>
        </article>
      } @empty {
        <tf-empty-state title="Sin eventos registrados" />
      }
    }
  `,
})
export class EventListComponent {
  private readonly eventsService = inject(EventsService);

  readonly artistId = input.required<string>();
  readonly eventSelected = output<string>();

  protected readonly eventsResource = resource({
    params: () => ({ artistId: this.artistId() }),
    loader: ({ params }) => this.eventsService.getMyEvents(params.artistId),
  });
}
```

### Patrón de Formularios (Signal Forms en Angular 22)

- **Formularios nuevos**: Usar **Signal Forms** (`form`, `FormField`, `submit` desde `@angular/forms/signals`). Definir el modelo en un `signal({...})` con valores iniciales tipados (**nunca** `null` ni `undefined`). Ver `.agents/skills/angular-developer/references/signal-forms.md`.
- **Formularios existentes**: Mantener la estrategia actual del archivo (`FormsModule` o `ReactiveFormsModule`) salvo que se esté migrando el feature completo.

### Patrón de Servicio

En servicios nuevos en Angular 22 se puede usar `@Service()` (o mantener `@Injectable({ providedIn: 'root' })` por consistencia en servicios existentes), exponiendo estado mutable solo mediante `.asReadonly()`:

```typescript
import { Service, inject, signal } from '@angular/core';
import { SupabaseService } from '@ticketflow/data-access';

@Service()
export class EventsService {
  private readonly supabase = inject(SupabaseService).client;
  private readonly selectedIdSignal = signal<string | null>(null);
  readonly selectedId = this.selectedIdSignal.asReadonly();

  async getMyEvents(artistId: string): Promise<Event[]> {
    const { data, error } = await this.supabase
      .from('events')
      .select('*, venues(*), ticket_types(*)')
      .eq('artist_id', artistId)
      .order('event_date', { ascending: false });

    if (error) throw error;
    return data ?? [];
  }
}
```

### Patrón de Rutas

```typescript
// Siempre lazy-loaded
export const eventsRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./event-list/event-list.component')
      .then(m => m.EventListComponent),
  },
  {
    path: ':id',
    loadComponent: () => import('./event-detail/event-detail.component')
      .then(m => m.EventDetailComponent),
  },
];
```

---

## 4. Convenciones de Nomenclatura

| Elemento | Convención | Ejemplo |
|----------|------------|--------|
| Componentes | `kebab-case` + sufijo `.component.ts` | `event-form.component.ts` |
| Servicios | `kebab-case` + sufijo `.service.ts` | `events.service.ts` |
| Guards | `kebab-case` + sufijo `.guard.ts` | `auth.guard.ts` |
| Modelos/Interfaces | `kebab-case` + sufijo `.model.ts` | `event.model.ts` |
| Rutas | `kebab-case` + sufijo `.routes.ts` | `events.routes.ts` |
| Selectores Admin | `admin-*` | `admin-event-list` |
| Selectores Store | `store-*` | `store-ticket-selector` |
| Selectores Shared | `tf-*` | `tf-button`, `tf-skeleton` |
| Signals (variables) | camelCase sin `$` | `events`, `isLoading`, `error` |
| Migraciones SQL | `YYYYMMDD000000_nombre.sql` | `20250121000000_guest_checkout.sql` |

---

## 5. Tecnologías Clave

| Capa | Tecnología | Versión |
|------|-----------|--------|
| Frontend | Angular | 22 |
| Monorepo | Nx | 23 |
| Styling | TailwindCSS | 3.x con custom tokens |
| Estado | Angular Signals | nativo |
| Backend / DB | Supabase (PostgreSQL) | Latest |
| Auth | Supabase Auth | Email + Google OAuth |
| Storage | Supabase Storage | 3 buckets |
| Edge Functions | Supabase Deno | TypeScript |
| Pagos | PayPal JS SDK | v2 |
| Mapas | Google Maps API (@angular/google-maps) | Latest |
| Email | Resend (Edge Function send-ticket-email) | — |
| QR | `qrcode` npm package | Latest |
| Language | TypeScript | 5+ strict mode |

---

## 6. La Base de Datos

### Tablas que modificarás más frecuentemente

| Tabla | Cuándo tocarla |
|-------|----------------|
| `events` | Crear/editar eventos, cambiar status |
| `ticket_types` | Definir localidades, precios, stock |
| `orders` + `order_items` | Flujo de compra y confirmación |
| `ticket_locks` | Reserva de inventario durante checkout |
| `artists` | Perfil del artista |
| `venues` + `venue_configurations` | Recintos y sus configuraciones |

### Cómo acceder a Supabase desde un servicio

```typescript
import { inject } from '@angular/core';
import { SupabaseService } from '@ticketflow/data-access';

class MiServicio {
  private supabase = inject(SupabaseService).client;

  // Query simple
  async getEventos() {
    const { data, error } = await this.supabase
      .from('events')
      .select('*')
      .eq('status', 'published');
    if (error) throw error;
    return data;
  }

  // Con join
  async getEventoConArtista(id: string) {
    const { data, error } = await this.supabase
      .from('events')
      .select('*, artists(*), venues(*)')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  }

  // RPC (función SQL)
  async reservarBoletos(ticketTypeId: string, qty: number, sessionId: string) {
    const { data, error } = await this.supabase.rpc('reserve_tickets', {
      p_ticket_type_id: ticketTypeId,
      p_quantity: qty,
      p_session_id: sessionId,
    });
    if (error) throw error;
    return data;
  }

  // Edge Function
  async crearOrden(body: object) {
    const { data, error } = await this.supabase.functions.invoke('create-order', { body });
    if (error) throw error;
    return data;
  }
}
```

### Storage Buckets disponibles

| Bucket | Para qué |
|--------|----------|
| `artist-photos` | Foto de perfil del artista |
| `event-flyers` | Flyer / imagen del evento |
| `venue-maps` | Mapa del recinto |

```typescript
// Subir archivo
const { data, error } = await this.supabase.storage
  .from('event-flyers')
  .upload(`${eventId}/flyer`, file, { upsert: true });

// Obtener URL pública
const { data: { publicUrl } } = this.supabase.storage
  .from('event-flyers')
  .getPublicUrl(`${eventId}/flyer`);
```

---

## 7. Flujos Críticos a Entender

### Flujo de Compra (el más complejo)

```
EventDetailComponent
  └→ TicketSelectorComponent (selección de cantidades)
       └→ "Add to Cart" button
            └→ EventDetailService.lockTickets()
                 └→ supabase.rpc('reserve_tickets') ← crea ticket_lock
                      └→ Router.navigate('/checkout')
                           └→ CartSummaryComponent
                                └→ CheckoutService.applyCoupon() [opcional]
                                     └→ supabase.functions.invoke('apply-coupon')
                                └→ Router.navigate('/checkout/payment')
                                     └→ PaymentComponent
                                          └→ CheckoutService.initiatePayPalOrder()
                                               └→ supabase.functions.invoke('create-paypal-order')
                                          └→ PayPal SDK onApprove
                                               └→ CheckoutService.finalizeOrder()
                                                    └→ supabase.functions.invoke('create-order')
                                                         └→ Router.navigate('/checkout/confirmation/:id')
```

### Flujo de Auth (Guard)

```
app.routes.ts define rutas con canActivate: [authGuard]
  authGuard: comprueba AuthService.currentUser() signal
    Si null → redirect a /login
    Si existe → permite acceso

  artistRoleGuard: además verifica AuthService.roles().includes('artist' | 'admin')
  doormanGuard: verifica roles incluyendo 'doorman'
  superAdminGuard: verifica role === 'admin'
```

---

## 8. Sistema de Diseño (Tokens)

Especificación completa en [`03-design-system.md`](./03-design-system.md). TailwindCSS usa tokens Material Design 3 definidos en `ticketflow/tailwind.config.js`. **Siempre** usar clases de token, nunca hardcodear colores:

| Grupo | Ejemplos de clase | Uso |
|-------|-------------------|-----|
| `brand-*` | `bg-brand-aubergine`, `text-brand-amber` | Semillas de marca: aubergine `#210B2C`, lavanda `#BC96E6`, ámbar `#FFD166` |
| `light-*` | `bg-light-primary`, `text-light-on-surface`, `bg-light-tertiary` | Modo claro (por defecto) |
| `dark-*` | `dark:bg-dark-surface`, `dark:text-dark-on-surface` | Modo oscuro (clase `dark` en `<html>`) |
| `gutter-*` | `gap-gutter-md` | Espaciado del sistema |

Reglas rápidas:
- Primary para acciones principales; tertiary (ámbar) para CTAs destacados, precios y badges positivos; error para acciones destructivas o urgentes.
- Tipografía: Quicksand (`font-body`, `font-headline`), JetBrains Mono (`font-mono`) para precios, códigos y números de orden.
- Todo componente nuevo debe soportar modo claro y oscuro.
- La preferencia de tema se guarda en `bc-theme` (sincronizada con `tf_theme` en `ThemeService`).

---

## 9. Migraciones SQL

Las migraciones viven en `ticketflow/supabase/migrations/`. La numeración es secuencial:

```
20250101000000_initial_schema.sql          ← Schema base
20250102000000_create_order_atomic.sql     ← Órdenes atómicas
...
20250121000000_guest_checkout.sql          ← Última aplicada
```

**Cómo crear una nueva migración:**
```bash
# 1. Crear archivo con timestamp siguiente
touch supabase/migrations/20250122000000_mi_nueva_feature.sql

# 2. Escribir el SQL (siempre con IF NOT EXISTS, CREATE OR REPLACE)

# 3. Aplicar
supabase db push

# 4. Regenerar tipos TypeScript
supabase gen types typescript --project-id <ref> > libs/models/src/database.types.ts
```

**Regla:** Siempre usar `CREATE OR REPLACE` para funciones y `IF NOT EXISTS` para tablas/índices para hacer las migraciones idempotentes.

---

## 10. Edge Functions

Viven en `ticketflow/supabase/functions/<nombre>/index.ts`. Corren en Deno.

```typescript
// Patrón básico de Edge Function
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req: Request) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,  // service role para bypassear RLS
    );

    const body = await req.json();
    // ... lógica de la función

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
```

**Deploy:**
```bash
supabase functions deploy nombre-de-la-funcion
```

---

## 11. Reglas de Calidad del Código

1. **TypeScript strict** — no usar `any`, no silenciar errores con `!` a menos que sea inevitable
2. **Sin NgModules ni `CommonModule`** — todo es standalone e importa únicamente los pipes/directivas puntuales que usa
3. **Control Flow moderno y `<tag />`** — usar siempre `@if`, `@for` (`track`), `@switch`, `@defer` y etiquetas auto-cerradas (`<comp />`, `<router-outlet />`); prohibido `*ngIf` / `*ngFor`
4. **Signals de punta a punta** — `signal()`, `computed()`, `linkedSignal()`, `resource()`, `input()`, `output()`, `viewChild()` (no introducir `@Input()`, `@Output()` ni `@ViewChild()` nuevos)
5. **Signal Forms en formularios nuevos** — preferir `@angular/forms/signals` en vistas nuevas de Angular 22
6. **`inject()` sobre constructor DI** — usar `inject(MyService)` en inicializadores de propiedades (0 constructores con DI)
7. **`host: { ... }` sobre decoradores legacy** — no usar `@HostBinding` ni `@HostListener`
8. **`async/await` sobre `.then()`** — en servicios y handlers async
9. **Manejo de errores** — siempre capturar `error` de Supabase y hacer `throw error` (o clasificar con `reportError` de `@ticketflow/data-access`)
10. **Sin comentarios innecesarios** — el código debe ser autoexplicativo; solo comentar SQL o invariantes complejos
11. **Lazy loading** — todas las rutas deben usar `loadComponent` o `loadChildren`
12. **No imports circulares** — `admin`, `backoffice` y `store` no se importan entre sí; solo consumen `@ticketflow/*`
13. **Verificación obligatoria de build** — después de generar o modificar código Angular, verificar compilación con `nx run-many -t build --configuration=development` en `ticketflow/`

---

## 12. Archivos Importantes de Referencia

| Archivo | Por qué es importante |
|---------|----------------------|
| `.agents/skills/angular-developer/SKILL.md` | Skill oficial de Angular 22 (patrones, referencias y migraciones) |
| `.agents/plugins/angular-cli/mcp_config.json` | Configuración del servidor MCP oficial de Angular CLI (`ng mcp`) |
| `graphify-out/GRAPH_REPORT.md` | Grafo arquitectónico del sistema (God Nodes y 8 comunidades) |
| `ticketflow/apps/admin/src/app/app.routes.ts` | Todas las rutas del portal de artistas/doorman con sus guards |
| `ticketflow/apps/backoffice/src/app/app.routes.ts` | Rutas del portal Super-Admin |
| `ticketflow/store/src/app/app.routes.ts` | Todas las rutas de la tienda pública |
| `ticketflow/data-access/src/lib/auth.service.ts` | `AuthService` con todos los signals de sesión y roles |
| `ticketflow/data-access/src/lib/supabase.service.ts` | Cliente Supabase singleton |
| `ticketflow/models/src/lib/models.ts` | Interfaces TypeScript compartidas |
| `ticketflow/models/src/database.types.ts` | Tipos generados por Supabase CLI |
| `ticketflow/supabase/migrations/` | Historial completo del schema de BD |
| `ticketflow/supabase/functions/` | Edge Functions Deno |
| `ticketflow/tailwind.config.js` | Tokens de diseño Material Design 3 (colores, fuentes) |
| `ticketflow/tsconfig.base.json` | Path aliases de TypeScript (`@ticketflow/*`) |

---

## 13. Estándares de Documentación (`docs/`)

Todo agente que cree o modifique archivos Markdown dentro de `docs/` **debe** cumplir estas reglas:

1. **Nomenclatura de archivos:** Usar siempre el formato `NN-nombre-en-kebab-case.md` (dos dígitos + minúsculas en inglés). El único archivo sin prefijo numérico es [`README.md`](./README.md).
2. **Frontmatter YAML obligatorio:** Todo documento debe iniciar con:
   ```yaml
   ---
   title: "Título del Documento"
   description: "Resumen de una línea del propósito del archivo."
   updated: YYYY-MM-DD
   ---
   ```
   Siempre actualizar el campo `updated` al editar cualquier documento.
3. **Enlaces internos relativos:** Referenciar otros documentos usando rutas relativas (`./NN-archivo.md`). Si se agrega, renombra o elimina un documento, actualizar la tabla índice en [`README.md`](./README.md) y en [`00-project-overview.md`](./00-project-overview.md).
4. **Fuente única de verdad de Diseño:** La paleta, tipografía y tokens viven en [`03-design-system.md`](./03-design-system.md) y `ticketflow/tailwind.config.js` (Deep Aubergine `#210B2C`, Radiant Lavender `#BC96E6`, Golden Amber `#FFD166`, fuente Quicksand + JetBrains Mono). **Prohibido** reintroducir colores de prototipos anteriores (cian `#0bdef5`, magenta `#e11392`, etc.).
5. **Tecnologías vigentes:** El envío de correos transaccionales se realiza directamente con **Resend API** desde las Edge Functions (`send-ticket-email`, `process-refund`, `notify-waitlist`). **No** documentar ni reintroducir flujos o webhooks de N8N.
6. **Sincronización de estado:** Al completar una funcionalidad o cambio arquitectónico relevante, reflejar el avance en [`09-checkpoint.md`](./09-checkpoint.md) y marcar la tarea en [`10-backlog.md`](./10-backlog.md).

---

## 14. Documentación Relacionada

| Documento | Descripción |
|-----------|-------------|
| [`README.md`](./README.md) | Índice y convenciones de la documentación |
| [`00-project-overview.md`](./00-project-overview.md) | Overview del proyecto (inglés) |
| [`01-prd.md`](./01-prd.md) | Qué se construye, para quién y qué hace |
| [`02-architecture.md`](./02-architecture.md) | Cómo está estructurado el sistema |
| [`03-design-system.md`](./03-design-system.md) | Colores, tipografía, componentes UI (Material Design 3) |
| [`04-database-schema.md`](./04-database-schema.md) | Schema completo de BD con DDL y RLS |
| [`05-admin-app.md`](./05-admin-app.md) | Blueprint detallado del Admin App |
| [`06-store-app.md`](./06-store-app.md) | Blueprint detallado del Store App |
| [`07-supabase-setup.md`](./07-supabase-setup.md) | Configuración de Supabase y Edge Functions |
| [`08-development-plan.md`](./08-development-plan.md) | Roadmap de desarrollo y guía de setup |
| [`09-checkpoint.md`](./09-checkpoint.md) | Estado actual del proyecto |
| [`10-backlog.md`](./10-backlog.md) | Tareas pendientes por prioridad |
| [`11-post-mvp-improvements.md`](./11-post-mvp-improvements.md) | Mejoras técnicas posteriores al MVP |
