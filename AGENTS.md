---
description: Reglas principales de arquitectura y Angular 22 para BoletoCoqueto (TicketFlow).
---

# TicketFlow (BoletoCoqueto) — Workspace Agent Rules

1. **Contexto y Navegación (Graphify First)**:
   - Antes de explorar ampliamente el repositorio, consulta `graphify-out/GRAPH_REPORT.md` y la guía completa en `docs/12-agents.md`.
   - El código fuente del monorepo Nx + Angular 22 vive en `ticketflow/` (`apps/admin`, `apps/backoffice`, `store`, `data-access`, `models`, `shared-ui`, `supabase`).

2. **Estándares Obligatorios de Angular 22 (`angular-developer` skill)**:
   - Activa y sigue las referencias de `.agents/skills/angular-developer/SKILL.md` al crear o modificar código Angular.
   - **Naming**: Mantener la convención existente del proyecto (`.component.ts`, `.service.ts`, `.guard.ts`, `.model.ts`, `.routes.ts`).
   - **Templates**: Usar exclusivamente `@if`, `@for` (con `track`), `@switch`, `@defer` y etiquetas auto-cerradas (`<tf-spinner />`, `<router-outlet />`). Prohibido `*ngIf`, `*ngFor`, `*ngSwitch` e importar `CommonModule` completo (importar solo pipes puntuales como `DatePipe`, `CurrencyPipe`).
   - **Signals & DI**: Usar `inject()` en campos de clase (cero DI en constructores), `signal()`, `computed()`, `linkedSignal()`, `resource()`, `input()`, `output()` (sin prefijo `on`) y `viewChild()`. No introducir `@Input()`, `@Output()`, `@ViewChild()`, `@HostBinding` ni `@HostListener` nuevos (usar `host: { ... }`).
   - **Formularios y Servicios**: En formularios nuevos de Angular 22 preferir Signal Forms (`@angular/forms/signals`); en servicios nuevos usar `@Service()` (o `@Injectable({ providedIn: 'root' })`) exponiendo estado con `.asReadonly()`.
   - **Design System**: Usar siempre los tokens M3 de `ticketflow/tailwind.config.js` (`brand-*`, `light-*`, `dark:*`) con soporte claro/oscuro (`docs/03-design-system.md`).
   - **Verificación**: Tras generar o editar código Angular, verificar que `nx run-many -t build --configuration=development` en `ticketflow/` compile sin errores.
