import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'store-privacy-policy',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <main class="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col gap-gutter-lg">
      <!-- Header -->
      <div class="space-y-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 pb-6">
        <span class="font-label text-label-sm uppercase tracking-wider text-light-on-primary-container bg-light-primary-container dark:text-dark-on-primary-container dark:bg-dark-primary-container px-3.5 py-1 rounded-full inline-block">
          Legal, Privacidad & Garantía
        </span>
        <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          Política de Privacidad y Garantía del Comprador
        </h1>
        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Última actualización: Octubre de 2026
        </p>
      </div>

      <!-- Content Sections -->
      <div class="bg-light-surface-container dark:bg-dark-surface-container rounded-xl border border-light-outline-variant dark:border-dark-outline-variant p-6 sm:p-10 shadow-sm space-y-8 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <!-- 1. Responsable -->
        <section class="space-y-3">
          <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2.5">
            <i class="fa-solid fa-building text-light-primary dark:text-dark-primary" aria-hidden="true"></i> 1. Responsable del Tratamiento de Datos
          </h2>
          <p>
            <strong class="text-light-on-surface dark:text-dark-on-surface">BoletoCoqueto</strong> (en adelante "nosotros" o "la plataforma"), con portal oficial de venta directa de boletos para espectáculos en vivo, es responsable del tratamiento y protección de tus datos personales en estricto apego a la legislación aplicable de protección de datos.
          </p>
        </section>

        <!-- 2. Datos que recopilamos -->
        <section class="space-y-3">
          <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2.5">
            <i class="fa-solid fa-clipboard-list text-light-primary dark:text-dark-primary" aria-hidden="true"></i> 2. Información que Recopilamos
          </h2>
          <p>Para brindarte acceso a la compra de entradas, ya sea como invitado o con cuenta registrada, recopilamos únicamente los datos indispensables:</p>
          <ul class="list-disc pl-6 space-y-1.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <li><strong class="text-light-on-surface dark:text-dark-on-surface">Datos de identificación y entrega:</strong> Nombre completo, correo electrónico para el envío de tus boletos digitales y, opcionalmente, foto de perfil al iniciar sesión con Google OAuth.</li>
            <li><strong class="text-light-on-surface dark:text-dark-on-surface">Datos de transacciones y órdenes:</strong> Historial de boletos reservados, tipos de entradas adquiridas, identificador único de orden y montos pagados.</li>
            <li><strong class="text-light-on-surface dark:text-dark-on-surface">Datos técnicos y antifraude:</strong> Registros de validación en puertas de acceso y tokens criptográficos asociados a tus códigos QR.</li>
          </ul>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface dark:bg-dark-surface-container-low p-4 rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <i class="fa-solid fa-lock text-light-primary dark:text-dark-primary mr-1" aria-hidden="true"></i> <em>Nota sobre pagos:</em> BoletoCoqueto nunca almacena ni procesa números de tarjetas de crédito o débito en sus propios servidores. Todas las transacciones se procesan de forma cifrada mediante <strong class="text-light-on-surface dark:text-dark-on-surface">PayPal</strong>.
          </p>
        </section>

        <!-- 3. Finalidad del tratamiento -->
        <section class="space-y-3">
          <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2.5">
            <i class="fa-solid fa-bullseye text-light-primary dark:text-dark-primary" aria-hidden="true"></i> 3. Finalidades del Tratamiento
          </h2>
          <p>Tus datos personales se utilizan exclusivamente para:</p>
          <ul class="list-disc pl-6 space-y-1.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <li>Generar, emitir y validar tus códigos QR oficiales de acceso a conciertos, festivales y recintos.</li>
            <li>Enviarte tus pases digitales, confirmaciones de orden, alertas de listas de espera y avisos importantes sobre el evento.</li>
            <li>Prevenir la clonación de entradas, reventa ilegal y fraudes transaccionales.</li>
            <li>Procesar solicitudes de reembolso y brindarte soporte directo.</li>
          </ul>
        </section>

        <!-- 4. Seguridad de los datos -->
        <section class="space-y-3">
          <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2.5">
            <i class="fa-solid fa-shield-halved text-light-primary dark:text-dark-primary" aria-hidden="true"></i> 4. Seguridad y Almacenamiento
          </h2>
          <p>
            Implementamos políticas de seguridad a nivel de fila (Row Level Security en Supabase), cifrado SSL/TLS de 256 bits, bloqueos atómicos de inventario durante tu compra y tokens únicos de acceso para compradores invitados.
          </p>
        </section>

        <!-- 5. Garantía del Comprador y Reembolsos -->
        <section id="garantia" class="space-y-3 p-5 rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-secondary/60 dark:border-dark-secondary/40">
          <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2.5">
            <i class="fa-solid fa-award text-light-primary dark:text-dark-primary" aria-hidden="true"></i> 5. Garantía Oficial del Comprador y Reembolsos
          </h2>
          <p>
            Todas las entradas adquiridas en <strong class="text-light-on-surface dark:text-dark-on-surface">BoletoCoqueto</strong> están respaldadas por nuestra Garantía del Comprador:
          </p>
          <ul class="list-disc pl-6 space-y-1.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <li><strong class="text-light-on-surface dark:text-dark-on-surface">Autenticidad 100% garantizada:</strong> Tus boletos se generan directamente desde el inventario oficial del artista o productor del espectáculo.</li>
            <li><strong class="text-light-on-surface dark:text-dark-on-surface">Cancelación o reprogramación:</strong> En caso de cancelación definitiva del espectáculo, tienes derecho al reembolso íntegro (100%) del valor de tus boletos.</li>
            <li><strong class="text-light-on-surface dark:text-dark-on-surface">Solicitud desde tu pase digital:</strong> Puedes iniciar una solicitud de reembolso directamente desde la sección <a routerLink="/my-tickets" class="text-light-primary dark:text-dark-primary font-semibold hover:underline">Mis Boletos</a> o desde el enlace de tu pase digital recibido por correo.</li>
          </ul>
        </section>

        <!-- 6. Derechos ARCO -->
        <section class="space-y-3">
          <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2.5">
            <i class="fa-solid fa-scale-balanced text-light-primary dark:text-dark-primary" aria-hidden="true"></i> 6. Ejercicio de Derechos ARCO
          </h2>
          <p>
            Tienes derecho a conocer qué datos personales conservamos y cómo los utilizamos (Acceso), solicitar su corrección (Rectificación), pedir su eliminación (Cancelación) u oponerte a su uso para fines específicos (Oposición).
          </p>
          <p class="font-body text-body-sm">
            Para ejercer tus derechos ARCO o resolver dudas sobre tu compra, escríbenos a:
            <a href="mailto:privacidad@boletocoqueto.com" class="font-semibold text-light-primary dark:text-dark-primary hover:underline">privacidad&#64;boletocoqueto.com</a>.
          </p>
        </section>

        <!-- 7. Cookies y Almacenamiento Local -->
        <section class="space-y-3">
          <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2.5">
            <i class="fa-solid fa-cookie-bite text-light-primary dark:text-dark-primary" aria-hidden="true"></i> 7. Uso de Cookies y Almacenamiento Local
          </h2>
          <p>
            Utilizamos almacenamiento local en el navegador (<code class="font-mono text-mono-md text-light-primary dark:text-dark-primary">sessionStorage</code> y <code class="font-mono text-mono-md text-light-primary dark:text-dark-primary">localStorage</code>) para mantener tu sesión activa, recordar tu preferencia de tema visual (claro/oscuro) y resguardar temporalmente tu selección de boletos durante los 15 minutos de reserva en el checkout.
          </p>
        </section>
      </div>

      <!-- Return Button -->
      <div class="text-center pt-2">
        <a routerLink="/">
          <button
            type="button"
            class="px-6 py-3 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity shadow-sm inline-flex items-center justify-center gap-2"
          >
            <i class="fa-solid fa-arrow-left text-sm" aria-hidden="true"></i>
            <span>Volver al Inicio</span>
          </button>
        </a>
      </div>
    </main>
  `,
})
export class PrivacyPolicyComponent {}
