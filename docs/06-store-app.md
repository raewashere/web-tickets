---
title: "Store App — Blueprint"
description: "Tienda pública de BoletoCoqueto: rutas, features, checkout, PayPal y Mis Boletos."
updated: 2026-12-06
---

# Store App — Blueprint

> Tienda pública de **BoletoCoqueto** (`boletocoqueto.com`). Angular 22 standalone components, TailwindCSS (tokens Material Design 3), Supabase.

---

## Diseño

La Store usa el sistema de diseño descrito en [`03-design-system.md`](./03-design-system.md). No se hardcodean colores: se usan los tokens de `ticketflow/tailwind.config.js`.

| Rol | Light | Dark | Uso en la Store |
|-----|-------|------|-----------------|
| Primary (aubergine) | `#210B2C` | `#DCBCE7` | Botones principales, enlaces activos, pestaña activa, borde de orden seleccionada |
| Secondary (lavanda) | `#BC96E6` | `#DBB8FF` | Chips de categoría, contenedores suaves |
| Tertiary (ámbar) | `#FFD166` | `#EDC157` | CTAs destacados, precios, badges *Válido* / *Confirmada*, logo |
| Inverse surface | `#210B2C` | `#E7E1E4` | Navbar, footer, tarjeta del pase QR |
| Error | `#B3261E` | `#FFB4AB` | Errores, reembolsos, urgencia del temporizador |

- **Tipografía:** Quicksand (texto) y JetBrains Mono (precios, números de orden, códigos QR).
- **Tokens:** prefijos `brand-*`, `light-*`, `dark-*`, `gutter-*`; esquinas `rounded-md|lg|xl`.
- **Tema:** clase `dark` en `<html>`; preferencia persistida en `bc-theme` (se mantiene `tf_theme` sincronizado).

---

## Architecture

**Vertical Slicing** — each feature is fully self-contained. No NgModules. All routes lazy-loaded.

---

## App File Structure

```
apps/store/src/
├── app/
│   ├── app.component.ts           # Root shell: navbar + router-outlet + footer
│   ├── app.config.ts              # provideRouter, provideHttpClient, provideSupabase
│   └── app.routes.ts              # Top-level lazy routes
├── features/
│   ├── auth/
│   │   ├── login/
│   │   │   └── login.component.ts
│   │   ├── register/
│   │   │   └── register.component.ts
│   │   └── auth.service.ts
│   ├── home/
│   │   ├── home.component.ts      # Hero + featured events + categories
│   │   └── home.service.ts
│   ├── search/
│   │   ├── search-results.component.ts   # Reads URL query params
│   │   ├── filter-panel.component.ts
│   │   ├── search.service.ts
│   │   └── search.routes.ts
│   ├── event-detail/
│   │   ├── event-detail.component.ts
│   │   ├── ticket-selector.component.ts   # Quantity steppers per ticket type
│   │   ├── venue-map.component.ts         # Google Maps embed
│   │   ├── event-detail.service.ts
│   │   └── event-detail.routes.ts
│   ├── checkout/
│   │   ├── cart-summary.component.ts      # Step 1: review + coupon
│   │   ├── coupon-input.component.ts
│   │   ├── payment.component.ts           # Step 2: PayPal
│   │   ├── order-confirmation.component.ts # Step 3: success
│   │   ├── checkout.service.ts
│   │   └── checkout.routes.ts
│   └── my-tickets/
│       ├── my-tickets.component.ts
│       ├── ticket-detail.component.ts
│       ├── my-tickets.service.ts
│       └── my-tickets.routes.ts
└── shared/
    ├── layout/
    │   ├── navbar.component.ts
    │   └── footer.component.ts
    ├── ui/
    │   ├── event-card.component.ts         # Used in home + search
    │   └── countdown-timer.component.ts    # Ticket lock countdown
    └── guards/
        └── auth.guard.ts                   # Redirect to /login if unauthenticated
```

---

## Route Structure

| Route | Component / Handler | Guard / Notas |
|-------|---------------------|---------------|
| `/` | `HomeComponent` | Pública (cartelera destacada + banner organizadores) |
| `/login` | `LoginComponent` | `noindex` |
| `/register` | `RegisterComponent` | `noindex` |
| `/search` | `SearchResultsComponent` | Pública (filtros con `<tf-date-time-input>` `dd/MM/yyyy`) |
| `/events/:id` | `EventDetailComponent` (humanos) / `/api/event-og` (crawlers) | Pública (`MusicEvent` JSON-LD, mapa Leaflet/OSM, Meta Pixel MXN) |
| `/vender` (alias `/organizadores`) | `SellTicketsComponent` | Pública (landing B2B, calculadora MXN 80/20, `FAQPage` JSON-LD) |
| `/checkout` | `CartSummaryComponent` | Paso 1: carrito, cupón, datos de invitado o usuario (`noindex`) |
| `/checkout/payment` | `PaymentComponent` | Paso 2: pago PayPal en MXN (`noindex`) |
| `/checkout/confirmation/:orderId` | `OrderConfirmationComponent` | Confirmación de orden (`noindex`) |
| `/ticket/:orderId` | `PublicTicketComponent` | Pase público con `?token=` (`Referrer-Policy: no-referrer`, QR `BC2`) |
| `/transfer/:token` | `TransferTicketComponent` | Aceptación segura de transferencia (`Referrer-Policy: no-referrer`) |
| `/my-tickets` | `MyTicketsComponent` | `authGuard` (`noindex`) |
| `/my-tickets/:orderId` | `TicketDetailComponent` | `authGuard` (`noindex`, QR `BC2`) |
| `/thank-you` (alias `/gracias`) | `ThankYouComponent` | Confirmación + evento `Purchase` Meta Pixel MXN (`noindex`) |
| `/privacy` (alias `/privacidad`) | `PrivacyPolicyComponent` | Aviso de privacidad y Garantía del Comprador |
| `/sitemap.xml` | `/api/sitemap` (Vercel Serverless) | XML dinámico con rutas públicas + eventos publicados en Supabase |

### Routing Tree

```mermaid
graph TD
    Root["/"] --> Home["HomeComponent"]
    Root --> Login["/login · LoginComponent"]
    Root --> Register["/register · RegisterComponent"]
    Root --> Search["/search · SearchResultsComponent"]
    Root --> EventDetail["/events/:id · EventDetailComponent"]
    Root --> Checkout["/checkout (authGuard)"]
    Checkout --> CartSummary["CartSummaryComponent (default)"]
    Checkout --> Payment["/payment · PaymentComponent"]
    Checkout --> Confirmation["/confirmation/:orderId · OrderConfirmationComponent"]
    Root --> MyTickets["/my-tickets (authGuard)"]
    MyTickets --> TicketDetail["/:orderId · TicketDetailComponent"]
```

---

## Feature Descriptions

### Feature 1: Auth (Customer)

**Purpose:** Register and authenticate public customers.

```typescript
@Injectable({ providedIn: 'root' })
export class AuthService {
  private supabase = inject(SupabaseService).client;
  readonly currentUser = signal<User | null>(null);

  constructor() {
    this.supabase.auth.onAuthStateChange((_, session) => {
      this.currentUser.set(session?.user ?? null);
    });
  }

  async register(name: string, email: string, password: string): Promise<void>
  // 1. supabase.auth.signUp({ email, password, options: { data: { full_name: name } } })
  // 2. Trigger creates profile automatically
  // 3. INSERT user_roles { user_id, role: 'customer' }

  async login(email: string, password: string): Promise<void>
  // supabase.auth.signInWithPassword({ email, password })

  async socialLogin(provider: 'google'): Promise<void>
  // supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin } })

  async logout(): Promise<void>
  // supabase.auth.signOut()
}
```

**UI Notes:**
- After login → redirect to previous page (stored via `Router` extras state) or `/`
- After register → redirect to `/` (email confirmation notice shown)
- Error messages displayed with `light-error` / `dark-error`

---

### Feature 2: Home

**Purpose:** Landing page. First impression, featured events, search entry point.

```typescript
export class HomeService {
  async getFeaturedEvents(): Promise<EventSummary[]>
  // SELECT events (with min ticket price) WHERE status = 'published'
  // AND event_date > now() ORDER BY event_date ASC LIMIT 12

  async getEventTypes(): Promise<EventType[]>
  // SELECT * FROM event_types ORDER BY name
}
```

**UI Layout (`#inicio`, `#eventos`, `#vender`):**
1. **Hero** — fondo aubergine (`brand-aubergine`), titular en `light-inverse-on-surface`, acento en ámbar
   - Buscador por texto + filtro de ciudad
2. **Chips de categoría** — activo en `primary`, inactivo como píldora con borde
3. **Grid de descubrimiento** — 3 columnas en desktop, 1 en móvil (6 tarjetas); `EventCardComponent` con badges y precio en ámbar
4. **Estado vacío** cuando no hay resultados
5. **Banner para organizadores** — CTA hacia el Admin App
- Si Supabase no devuelve eventos, se muestran datos de demostración para evitar pantalla vacía.

---

### Feature 3: Search

**Purpose:** Full-text + filtered browsing of published events.

**URL State:** All filters live in URL query params → shareable, browser-back works.

```
/search?q=coldplay&type=<uuid>&dateFrom=2025-06-01&dateTo=2025-12-31&page=1
```

```typescript
export class SearchService {
  async searchEvents(params: SearchParams): Promise<{ events: EventSummary[]; total: number }> {
    let query = supabase
      .from('events')
      .select('*, artists(name), venues(name), ticket_types(price)', { count: 'exact' })
      .eq('status', 'published')
      .gt('event_date', new Date().toISOString());

    if (params.query) {
      query = query.or(`name.ilike.%${params.query}%,artists.name.ilike.%${params.query}%,venues.name.ilike.%${params.query}%`);
    }
    if (params.eventTypeId) query = query.eq('event_type_id', params.eventTypeId);
    if (params.dateFrom) query = query.gte('event_date', params.dateFrom);
    if (params.dateTo) query = query.lte('event_date', params.dateTo);

    const { data, count } = await query
      .range((page - 1) * pageSize, page * pageSize - 1)
      .order('event_date');
    
    return { events: data!, total: count! };
  }
}

interface SearchParams {
  query?: string;
  eventTypeId?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}
```

**UI Notes:**
- `FilterPanelComponent` — collapsible on mobile
- Results shown as `EventCardComponent` grid
- Debounce text input 300ms before triggering search
- Empty state with illustration + "Try a different search" suggestion
- Loading: skeleton cards (3 rows of 3)

---

### Feature 4: Event Detail

**Purpose:** Full event info, venue location map, and ticket selection with lock.

```typescript
export class EventDetailService {
  async getEvent(id: string): Promise<EventDetail>
  // SELECT events WITH artist, venue, venue_configuration, ticket_types (active only)

  async lockTickets(selections: TicketSelection[]): Promise<LockResult> {
    const sessionId = this.getOrCreateSessionId();
    const results = [];
    for (const sel of selections) {
      const { data } = await supabase.rpc('reserve_tickets', {
        p_ticket_type_id: sel.ticketTypeId,
        p_quantity: sel.quantity,
        p_session_id: sessionId,
      });
      results.push(data);
    }
    return results.every(r => r.success)
      ? { success: true, locks: results }
      : { success: false, error: 'insufficient_stock' };
  }

  private getOrCreateSessionId(): string {
    let id = sessionStorage.getItem('tf_session_id');
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem('tf_session_id', id);
    }
    return id;
  }
}

interface TicketSelection { ticketTypeId: string; quantity: number; }
interface LockResult {
  success: boolean;
  locks?: Array<{ lock_id: string; locked_until: string }>;
  error?: string;
}
```

**Components:**

| Component | Description |
|-----------|-------------|
| `EventDetailComponent` | Main container — flyer, description, artist bio |
| `TicketSelectorComponent` | Per ticket type: name, price badge, quantity stepper, availability |
| `VenueMapComponent` | Google Maps embed with marker at `venue.latitude/longitude` |

**TicketSelectorComponent:**
```typescript
@Component({ selector: 'store-ticket-selector', standalone: true })
export class TicketSelectorComponent {
  @Input() ticketTypes!: TicketType[];
  @Output() selectionChanged = new EventEmitter<TicketSelection[]>();

  quantities = signal<Record<string, number>>({});

  available(tt: TicketType): number {
    return tt.stock - tt.sold - tt.reserved;
  }
  // Stepper: min=0, max=available(tt), disabled if available=0
  // Price badge: tertiary (ámbar)
  // "Sold Out" label: error
}
```

**UI Layout (dos columnas):**
- Izquierda: flyer hero, metadatos clave (fecha, recinto), bio del artista y galería, mapa del recinto.
- Derecha (sticky): selector de localidades con contador y botón de compra.
- SEO: JSON-LD Schema.org `MusicEvent`, Open Graph y Meta Pixel (`ViewContent`) se mantienen.

**UI Notes:**
- Botón de compra: `light-tertiary` / `light-primary`, deshabilitado si no hay cantidad seleccionada
- On lock failure → inline toast "Not enough tickets available, please select fewer"
- On success → navigate to `/checkout`, store lock IDs in CheckoutService signal

---

### Feature 5: Checkout

**Purpose:** Compra en una sola pantalla (`/checkout`): datos del comprador → cupón → pago (PayPal / tarjeta) → confirmación. `/checkout/payment` solo redirige a `/checkout`. Los "pasos" siguientes describen las fases lógicas, no páginas separadas.

#### Checkout Service (shared state across checkout steps)

```typescript
@Injectable({ providedIn: 'root' })
export class CheckoutService {
  readonly locks = signal<TicketLock[]>([]);
  readonly coupon = signal<AppliedCoupon | null>(null);
  readonly commissionRate = signal<number>(0.20);

  readonly subtotal = computed(() =>
    this.locks().reduce((sum, l) => sum + l.quantity * l.unit_price, 0)
  );
  readonly discount = computed(() =>
    this.coupon() ? this.coupon()!.discountAmount : 0
  );
  readonly commission = computed(() =>
    (this.subtotal() - this.discount()) * this.commissionRate()
  );
  readonly total = computed(() =>
    this.subtotal() - this.discount() + this.commission()
  );

  async applyCoupon(code: string, eventId: string): Promise<CouponResult> {
    const res = await supabase.functions.invoke('apply-coupon', {
      body: { couponCode: code, eventId, subtotal: this.subtotal() },
    });
    if (res.data.valid) this.coupon.set(res.data);
    return res.data;
  }

  async initiatePayPalOrder(): Promise<string> {
    const res = await supabase.functions.invoke('create-paypal-order', {
      body: { total: this.total(), currency: 'MXN' },
    });
    return res.data.paypalOrderId;
  }

  async finalizeOrder(paymentReference: string): Promise<Order> {
    const res = await supabase.functions.invoke('create-order', {
      body: {
        paymentReference,
        lockIds: this.locks().map(l => l.lockId),
        customerId: auth.currentUser()?.id,
        couponCode: this.coupon()?.code,
      },
    });
    return res.data;
  }

  async releaseAllLocks(): Promise<void> {
    for (const lock of this.locks()) {
      await supabase.rpc('release_ticket_lock', { p_lock_id: lock.lockId });
    }
    this.locks.set([]);
  }
}
```

#### Step 1: Cart Summary (`/checkout`)

**UI:**
- Line items table: Ticket name | Qty | Unit price | Line total
- Coupon input: text field + "Apply" button
  - On valid: show discount line in tertiary (ámbar)
  - On invalid: show error in `light-error`
- Summary box:
  ```
  Subtotal:              $1,000.00
  Discount (PROMO10):     -$100.00
  Service fee (20%):      +$180.00
  ─────────────────────────────────
  Total:               $1,080.00
  ```
- "Proceed to Payment" → navigate to `/checkout/payment`
- `CountdownTimerComponent` showing lock expiry (becomes red when < 2 min)

#### Step 2: Payment (`/checkout/payment`)

```typescript
@Component({ selector: 'store-payment', standalone: true })
export class PaymentComponent implements AfterViewInit {
  private checkout = inject(CheckoutService);
  private router = inject(Router);

  async ngAfterViewInit() {
    const paypal = await loadScript({ clientId: environment.paypalClientId });
    await paypal!.Buttons!({
      createOrder: () => this.checkout.initiatePayPalOrder(),
      onApprove: async (data) => {
        const order = await this.checkout.finalizeOrder(data.orderID);
        this.router.navigate(['/checkout/confirmation', order.id]);
      },
      onCancel: async () => {
        await this.checkout.releaseAllLocks();
        this.router.navigate(['/events', this.eventId]);
      },
      onError: (err) => {
        this.errorMessage.set('Payment failed. Please try again.');
      },
    }).render('#paypal-container');
  }
}
```

**UI:**
- Order summary sidebar (read-only) + `CountdownTimerComponent`
- PayPal button in `#paypal-container` div
- Warning banner if lock expires during payment (offer to restart)

#### Step 3: Confirmation (`/checkout/confirmation/:orderId`)

**UI:**
- ✅ Large success icon in `primary`
- Order ID in tertiary badge (JetBrains Mono)
- Purchased tickets list: event, date, venue, ticket types, quantities
- "View My Tickets" button
- "Share this event" link (optional for MVP)

---

#### Ticket Lock Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Requested: User clicks Add to Cart
    Requested --> Locked: reserve_tickets() success (reserved++)
    Requested --> SoldOut: insufficient_stock
    Locked --> Expired: 15 min elapses
    Expired --> Released: pg_cron runs (reserved--)
    Locked --> Purchased: create-order Edge Fn succeeds
    Purchased --> Sold: sold++, reserved--, lock deleted
    Locked --> Cancelled: User cancels / navigates away
    Cancelled --> Released: release_ticket_lock() (reserved--)
    Released --> [*]
    Sold --> [*]
    SoldOut --> [*]
```

---

#### Full Checkout Flow

```mermaid
graph TD
    A["Event Detail: Add to Cart"] --> B["reserve_tickets() for each type"]
    B --> C{All locks successful?}
    C -->|No| D["Show error: Not enough tickets"]
    C -->|Yes| E["Store lock IDs in CheckoutService"]
    E --> F["Navigate to /checkout"]
    F --> G["Cart Summary + Coupon"]
    G --> H["Navigate to /checkout/payment"]
    H --> I["Render PayPal Button"]
    I --> J{User action}
    J -->|Approves| K["create-order Edge Function"]
    J -->|Cancels| L["releaseAllLocks() → back to event"]
    J -->|Lock expires| M["Show warning, offer restart"]
    K --> N{Order created?}
    N -->|Yes| O["Navigate to /confirmation/:orderId"]
    N -->|No| P["Show error + retry option"]
```

---

#### PayPal Sequence

```mermaid
sequenceDiagram
    participant Browser
    participant EdgeFn as Supabase Edge Function
    participant PayPal
    participant DB as Supabase DB

    Browser->>EdgeFn: POST /create-paypal-order { total }
    EdgeFn->>PayPal: Create Order (amount, currency)
    PayPal-->>EdgeFn: { orderId }
    EdgeFn-->>Browser: { paypalOrderId }
    Browser->>PayPal: SDK renders button with orderId
    PayPal->>Browser: User approves → onApprove({ orderID })
    Browser->>EdgeFn: POST /create-order { paymentReference, lockIds, couponCode? }
    EdgeFn->>PayPal: Capture Order API
    PayPal-->>EdgeFn: Payment COMPLETED
    EdgeFn->>DB: BEGIN — Verify locks, create order, update inventory
    DB-->>EdgeFn: COMMIT success
    EdgeFn-->>Browser: { orderId, success: true }
    Browser->>Browser: Navigate to /checkout/confirmation/:orderId
```

---

### Feature 6: My Tickets

**Purpose:** Customer's confirmed order history.

```typescript
export class MyTicketsService {
  async getUserOrders(): Promise<OrderSummary[]> {
    const { data } = await supabase
      .from('orders')
      .select(`
        id, created_at, total, status,
        events (name, event_date, flyer_url, venues(name)),
        order_items (quantity, unit_price, ticket_types(name))
      `)
      .eq('customer_id', supabase.auth.getUser().then(r => r.data.user!.id))
      .eq('status', 'confirmed')
      .order('created_at', { ascending: false });
    return data!;
  }

  async getOrderDetail(orderId: string): Promise<OrderDetail>
}
```

**UI Layout (`#mis-boletos`):**
- Encabezado "Mis Boletos" y pestañas **Próximos (n)** / **Pasados (n)**.
- Columna izquierda (`lg:col-span-5`): *pase QR activo* sobre superficie inversa — flyer, badge *Válido*, selector de boletos (`Boleto X de Y · Localidad`), QR de alto contraste con identificador (`BC-9042-GEN-01`), metadatos (Fecha, Recinto, Asistente, Orden), botón **Enlace Público** (copia al portapapeles) y **Solicitar Reembolso**.
- Columna derecha (`lg:col-span-7`): **Historial de Órdenes** con tarjetas (la activa con `border-2 border-primary`, botón *Ver QR*) y panel inline de reembolso.
- Pestaña Pasados: órdenes con badge *Usado en puerta*.
- Funcionalidad conservada: `MyTicketsService.getMyOrders()` y `requestRefund(orderId, reason)`; el QR se genera con `generateQrDataUrl`. Si no hay órdenes se muestran datos de demostración.

---

## Shared UI Components

### `EventCardComponent`

```typescript
@Component({ selector: 'store-event-card', standalone: true })
export class EventCardComponent {
  @Input({ required: true }) event!: EventSummary;
  // Shows: flyer image, event name, artist name, venue, formatted date
  // Minimum ticket price with tertiary (ámbar) badge
  // Clicking navigates to /events/:id
  // "Sold Out" banner in error color when no active tickets
}
```

### `CountdownTimerComponent`

```typescript
@Component({ selector: 'store-countdown-timer', standalone: true })
export class CountdownTimerComponent implements OnInit, OnDestroy {
  @Input({ required: true }) lockedUntil!: string;  // ISO string
  @Output() expired = new EventEmitter<void>();

  private readonly remaining = signal(0);
  readonly formattedTime = computed(() => {
    const s = this.remaining();
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  });
  readonly isUrgent = computed(() => this.remaining() < 120);  // < 2 minutes

  // Updates every second via setInterval
  // Emits 'expired' when remaining reaches 0
  // Text turns error color when isUrgent()
}
```

---

## Edge Functions Required

| Function | Trigger | Description |
|----------|---------|-------------|
| `create-order` | POST after PayPal | Atomic order creation, inventory update |
| `apply-coupon` | POST | Validate coupon + calculate discount |
| `create-paypal-order` | POST | Server-side PayPal order creation |

See [`07-supabase-setup.md`](./07-supabase-setup.md) for full Edge Function implementations.

---

## Environment Variables

```env
# apps/store/.env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
VITE_PAYPAL_CLIENT_ID=AX...
VITE_GOOGLE_MAPS_API_KEY=AIza...
```

---

## Design System Usage Summary

| Feature | Primary (aubergine) | Tertiary (ámbar) | Error | Inverse surface |
|---------|---------------------|------------------|-------|-----------------|
| Home | Chips activos, botones | Precios, CTA, logo | — | Navbar, hero, footer |
| Search | Filtro activo | Precio en tarjetas | — | Navbar |
| Event Detail | Botón de compra | Precios de localidades | Agotado | Navbar |
| Checkout | Estados de éxito | Totales, ID de orden | Urgencia del timer, errores | Resumen de orden |
| My Tickets | Pestaña activa, orden activa | Badge *Válido*, enlace público | Reembolso | Tarjeta del pase QR |
