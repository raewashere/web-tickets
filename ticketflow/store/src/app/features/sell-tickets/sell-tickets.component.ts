import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { SeoService } from '../../core/services/seo.service';

interface OrganizerPillar {
  icon: string;
  title: string;
  description: string;
  badge: string;
}

interface OrganizerFaq {
  question: string;
  answer: string;
}

interface CalculatorPreset {
  label: string;
  price: number;
  count: number;
}

@Component({
  selector: 'store-sell-tickets',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      <!-- B2B Hero -->
      <section class="bg-light-inverse-surface text-light-inverse-on-surface border-b border-light-outline-variant/20">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div class="lg:col-span-7 flex flex-col gap-5">
              <div class="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-light-tertiary/15 border border-light-tertiary/30 text-light-tertiary font-label text-label-sm font-bold">
                <i class="fa-solid fa-bolt" aria-hidden="true"></i>
                <span>Para Artistas, Promotores y Foros en México</span>
              </div>

              <h1 class="font-headline text-display-sm sm:text-display-md text-light-inverse-on-surface text-balance leading-tight">
                Vende boletos online para conciertos, stand-up y teatro en México
              </h1>

              <p class="font-body text-body-lg text-light-inverse-on-surface/80 max-w-2xl text-pretty">
                Publica tu evento en menos de 5 minutos, sin contratos forzosos ni exclusividad. Tus fans pagan el precio exacto del boleto con <strong class="text-light-tertiary font-semibold">$0 cargos ocultos</strong> y reciben su pase QR antifraude al instante.
              </p>

              <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <a
                  href="https://admin.boletocoqueto.com/?utm_source=store&utm_medium=landing_vender&utm_campaign=hero"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center justify-center gap-2 bg-light-tertiary text-light-on-tertiary px-6 py-3.5 rounded-md font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-inverse-on-surface transition-opacity shadow-lg"
                >
                  <i class="fa-solid fa-microphone-lines" aria-hidden="true"></i>
                  <span>Crear cuenta de organizador gratis</span>
                </a>

                <a
                  href="#calculadora"
                  class="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-md border border-light-inverse-on-surface/30 text-light-inverse-on-surface font-label text-label-lg font-medium hover:bg-light-inverse-on-surface/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-tertiary transition-colors"
                >
                  <i class="fa-solid fa-calculator" aria-hidden="true"></i>
                  <span>Simular ganancias en MXN</span>
                </a>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-light-inverse-on-surface/15">
                <div class="flex items-center gap-2.5">
                  <i class="fa-solid fa-circle-check text-light-tertiary" aria-hidden="true"></i>
                  <span class="font-label text-label-md text-light-inverse-on-surface/85">Sin costo fijo mensual</span>
                </div>
                <div class="flex items-center gap-2.5">
                  <i class="fa-solid fa-circle-check text-light-tertiary" aria-hidden="true"></i>
                  <span class="font-label text-label-md text-light-inverse-on-surface/85">Escáner QR offline en puerta</span>
                </div>
                <div class="flex items-center gap-2.5">
                  <i class="fa-solid fa-circle-check text-light-tertiary" aria-hidden="true"></i>
                  <span class="font-label text-label-md text-light-inverse-on-surface/85">Meta Pixel propio por artista</span>
                </div>
              </div>
            </div>

            <!-- Hero Highlight Card -->
            <div class="lg:col-span-5">
              <div class="bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface rounded-xl p-6 sm:p-7 border border-light-outline-variant dark:border-dark-outline-variant shadow-xl">
                <div class="flex items-center justify-between gap-3 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <div>
                    <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                      Transparencia total
                    </p>
                    <h2 class="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                      Modelo diseñado para vender más
                    </h2>
                  </div>
                  <span class="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container">
                    <i class="fa-solid fa-ticket text-lg" aria-hidden="true"></i>
                  </span>
                </div>

                <dl class="mt-5 flex flex-col gap-4">
                  <div class="flex items-baseline justify-between gap-4">
                    <dt class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Cargo extra al comprador en checkout
                    </dt>
                    <dd class="font-mono font-bold text-title-md text-light-secondary dark:text-dark-secondary tabular-nums">
                      $0.00 MXN
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-4">
                    <dt class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Comisión todo incluido (pago + plataforma)
                    </dt>
                    <dd class="font-mono font-bold text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      20% retenido
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-4">
                    <dt class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Tu ingreso neto garantizado
                    </dt>
                    <dd class="font-mono font-bold text-title-md text-light-primary dark:text-dark-primary tabular-nums">
                      80% en MXN
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-4">
                    <dt class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Emisión de cortesías y listas VIP
                    </dt>
                    <dd class="font-mono font-bold text-title-md text-light-secondary dark:text-dark-secondary tabular-nums">
                      Gratis
                    </dd>
                  </div>
                </dl>

                <p class="mt-5 pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Sin sorpresas en el carrito: menos carritos abandonados y mayor conversión en tus campañas de redes sociales.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Interactive MXN Payout Calculator -->
      <section id="calculadora" class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-16 scroll-mt-20">
        <div class="max-w-2xl mb-8">
          <span class="font-label text-label-md text-light-primary dark:text-dark-primary font-bold uppercase tracking-wider">
            Calculadora en MXN
          </span>
          <h2 class="mt-1 font-headline text-headline-md sm:text-headline-lg text-light-on-surface dark:text-dark-on-surface text-balance">
            Calcula cuánto recibes neto por tu evento
          </h2>
          <p class="mt-2 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Ajusta el precio del boleto y tu aforo estimado. Tus compradores siempre pagan el precio exacto publicado, sin recargos sorpresa.
          </p>
        </div>

        <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 sm:p-8 shadow-sm">
          <!-- Presets -->
          <div class="flex flex-wrap items-center gap-2 mb-6">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1">
              Ejemplos rápidos:
            </span>
            @for (preset of presets; track preset.label) {
              <button
                type="button"
                (click)="applyPreset(preset)"
                class="px-3 py-1.5 rounded-full text-label-sm font-label border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors"
              >
                {{ preset.label }}
              </button>
            }
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <!-- Controls -->
            <div class="lg:col-span-7 flex flex-col gap-6">
              <div>
                <div class="flex items-center justify-between gap-4 mb-2">
                  <label
                    for="calc-ticket-price"
                    class="font-label text-label-lg font-semibold text-light-on-surface dark:text-dark-on-surface"
                  >
                    Precio por boleto (MXN)
                  </label>
                  <div class="flex items-center gap-1.5 bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md px-3 py-1.5">
                    <span class="font-mono text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">$</span>
                    <input
                      id="calc-ticket-price-number"
                      type="number"
                      min="50"
                      max="10000"
                      step="10"
                      [value]="ticketPrice()"
                      (input)="onPriceInput($event)"
                      aria-label="Precio por boleto en pesos mexicanos"
                      class="w-20 bg-transparent font-mono font-bold text-body-md text-right text-light-on-surface dark:text-dark-on-surface focus:outline-none tabular-nums"
                    />
                    <span class="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">MXN</span>
                  </div>
                </div>
                <input
                  id="calc-ticket-price"
                  type="range"
                  min="50"
                  max="3000"
                  step="10"
                  [value]="clampedPriceSlider()"
                  (input)="onPriceInput($event)"
                  class="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
                />
                <div class="flex justify-between font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 tabular-nums">
                  <span>$50</span>
                  <span>$1,500</span>
                  <span>$3,000+</span>
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between gap-4 mb-2">
                  <label
                    for="calc-ticket-count"
                    class="font-label text-label-lg font-semibold text-light-on-surface dark:text-dark-on-surface"
                  >
                    Boletos vendidos estimados
                  </label>
                  <div class="flex items-center gap-1.5 bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md px-3 py-1.5">
                    <input
                      id="calc-ticket-count-number"
                      type="number"
                      min="1"
                      max="20000"
                      step="10"
                      [value]="ticketCount()"
                      (input)="onCountInput($event)"
                      aria-label="Cantidad estimada de boletos vendidos"
                      class="w-20 bg-transparent font-mono font-bold text-body-md text-right text-light-on-surface dark:text-dark-on-surface focus:outline-none tabular-nums"
                    />
                    <span class="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">boletos</span>
                  </div>
                </div>
                <input
                  id="calc-ticket-count"
                  type="range"
                  min="10"
                  max="2000"
                  step="10"
                  [value]="clampedCountSlider()"
                  (input)="onCountInput($event)"
                  class="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
                />
                <div class="flex justify-between font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 tabular-nums">
                  <span>10</span>
                  <span>1,000</span>
                  <span>2,000+</span>
                </div>
              </div>

              <div class="rounded-lg bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex items-start gap-3">
                <i class="fa-solid fa-shield-halved text-light-secondary dark:text-dark-secondary mt-0.5" aria-hidden="true"></i>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Tu público paga exactamente <strong class="text-light-on-surface dark:text-dark-on-surface font-mono tabular-nums">{{ formatMxn(ticketPrice()) }}</strong> por boleto (<strong class="text-light-secondary dark:text-dark-secondary">$0.00 MXN</strong> de comisión extra en el carrito). La comisión del 20% incluye procesamiento de pago, infraestructura, envío de boletos por correo y soporte al comprador.
                </p>
              </div>
            </div>

            <!-- Live Breakdown Output -->
            <div class="lg:col-span-5 bg-light-inverse-surface text-light-inverse-on-surface rounded-xl p-6 flex flex-col gap-5 shadow-md">
              <div>
                <p class="font-label text-label-sm uppercase tracking-wider text-light-tertiary font-bold">
                  Tu ingreso neto estimado
                </p>
                <p class="mt-1 font-mono text-display-sm font-bold text-light-inverse-on-surface tabular-nums">
                  {{ formatMxn(organizerNet()) }}
                </p>
                <p class="font-body text-body-sm text-light-inverse-on-surface/75 mt-1">
                  Equivalente a <span class="font-mono tabular-nums font-semibold text-light-tertiary">{{ formatMxn(netPerTicket()) }}</span> netos por cada boleto vendido
                </p>
              </div>

              <dl class="pt-4 border-t border-light-inverse-on-surface/15 flex flex-col gap-2.5 text-body-sm">
                <div class="flex items-center justify-between gap-2">
                  <dt class="text-light-inverse-on-surface/75">Venta bruta ({{ ticketCount() }} boletos)</dt>
                  <dd class="font-mono font-semibold tabular-nums">{{ formatMxn(grossSales()) }}</dd>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <dt class="text-light-inverse-on-surface/75">Cargo adicional al fan</dt>
                  <dd class="font-mono font-semibold text-light-tertiary tabular-nums">$0.00 MXN</dd>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <dt class="text-light-inverse-on-surface/75">Comisión BoletoCoqueto (20%)</dt>
                  <dd class="font-mono font-semibold tabular-nums">-{{ formatMxn(platformCommission()) }}</dd>
                </div>
              </dl>

              <a
                href="https://admin.boletocoqueto.com/?utm_source=store&utm_medium=landing_vender&utm_campaign=calculadora"
                target="_blank"
                rel="noopener noreferrer"
                class="w-full inline-flex items-center justify-center gap-2 bg-light-tertiary text-light-on-tertiary px-5 py-3 rounded-md font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-inverse-on-surface transition-opacity"
              >
                <span>Publicar mi evento ahora</span>
                <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
              </a>
            </div>
          </div>
        </div>
      </section>

      <!-- 6 Product Pillars -->
      <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div class="max-w-2xl mb-10">
          <span class="font-label text-label-md text-light-primary dark:text-dark-primary font-bold uppercase tracking-wider">
            Herramientas profesionales
          </span>
          <h2 class="mt-1 font-headline text-headline-md sm:text-headline-lg text-light-on-surface dark:text-dark-on-surface text-balance">
            Todo lo que necesitas para llenar tu recinto
          </h2>
          <p class="mt-2 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Desde el lanzamiento en redes hasta el último escaneo en la puerta del foro, sin instalar software complicado.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          @for (pillar of pillars; track pillar.title) {
            <article class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
              <div class="flex items-center justify-between gap-3">
                <span class="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container">
                  <i [class]="'fa-solid ' + pillar.icon + ' text-lg'" aria-hidden="true"></i>
                </span>
                <span class="px-2.5 py-0.5 rounded-full bg-light-surface dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {{ pillar.badge }}
                </span>
              </div>
              <h3 class="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                {{ pillar.title }}
              </h3>
              <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                {{ pillar.description }}
              </p>
            </article>
          }
        </div>
      </section>

      <!-- How It Works (3 Steps) -->
      <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div class="max-w-2xl mb-10">
          <span class="font-label text-label-md text-light-primary dark:text-dark-primary font-bold uppercase tracking-wider">
            Así de simple
          </span>
          <h2 class="mt-1 font-headline text-headline-md sm:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            De cero a tu primera venta en 3 pasos
          </h2>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-3">
            <span class="font-mono text-headline-sm font-bold text-light-primary dark:text-dark-primary tabular-nums">01</span>
            <h3 class="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">Crea tu cuenta gratis</h3>
            <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Regístrate en el panel de organizadores, personaliza tu perfil artístico y conecta opcionalmente tu Meta Pixel.
            </p>
          </div>

          <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-3">
            <span class="font-mono text-headline-sm font-bold text-light-primary dark:text-dark-primary tabular-nums">02</span>
            <h3 class="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">Configura tus localidades</h3>
            <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Sube tu flyer, define fases (Preventa, General, VIP), fechas múltiples o giras y crea cupones promocionales o cortesías.
            </p>
          </div>

          <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-3">
            <span class="font-mono text-headline-sm font-bold text-light-primary dark:text-dark-primary tabular-nums">03</span>
            <h3 class="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">Vende y valida en puerta</h3>
            <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Comparte tu enlace oficial en Instagram, TikTok o WhatsApp, monitorea tus ventas en tiempo real y escanea los boletos QR con tu staff.
            </p>
          </div>
        </div>
      </section>

      <!-- Interactive FAQ -->
      <section id="preguntas-frecuentes" class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div class="text-center mb-10">
          <span class="font-label text-label-md text-light-primary dark:text-dark-primary font-bold uppercase tracking-wider">
            Preguntas frecuentes
          </span>
          <h2 class="mt-1 font-headline text-headline-md sm:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Resolvemos tus dudas antes de publicar
          </h2>
        </div>

        <div class="flex flex-col gap-3">
          @for (faq of faqs; track faq.question; let i = $index) {
            <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl overflow-hidden">
              <button
                type="button"
                (click)="toggleFaq(i)"
                [attr.aria-expanded]="openFaqIndex() === i"
                class="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-light-surface-container-high/50 dark:hover:bg-dark-surface-container-high/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <span class="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {{ faq.question }}
                </span>
                <i
                  class="fa-solid fa-chevron-down text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant transition-transform duration-200 shrink-0"
                  [class.rotate-180]="openFaqIndex() === i"
                  aria-hidden="true"
                ></i>
              </button>

              @if (openFaqIndex() === i) {
                <div class="px-5 pb-5 pt-1 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                  <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                    {{ faq.answer }}
                  </p>
                </div>
              }
            </div>
          }
        </div>
      </section>

      <!-- Final CTA Banner -->
      <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div class="bg-light-inverse-surface text-light-inverse-on-surface rounded-xl p-8 lg:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-xl">
          <div class="max-w-2xl flex flex-col gap-2">
            <h2 class="font-headline text-headline-md lg:text-headline-lg text-light-inverse-on-surface text-balance">
              ¿Listo para lanzar tu próximo sold out?
            </h2>
            <p class="font-body text-body-md text-light-inverse-on-surface/80 text-pretty">
              Abre tu panel de organizador en segundos y comienza a recibir pagos seguros en MXN hoy mismo.
            </p>
          </div>
          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <a
              href="https://admin.boletocoqueto.com/?utm_source=store&utm_medium=landing_vender&utm_campaign=footer_cta"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center justify-center gap-2 bg-light-tertiary text-light-on-tertiary px-6 py-3 rounded-md font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-inverse-on-surface transition-opacity shadow-md"
            >
              <i class="fa-solid fa-rocket" aria-hidden="true"></i>
              <span>Ir al Panel de Organizadores</span>
            </a>
            <a
              routerLink="/search"
              class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md border border-light-inverse-on-surface/30 text-light-inverse-on-surface font-label text-label-lg font-medium hover:bg-light-inverse-on-surface/10 transition-colors"
            >
              <span>Ver cartelera activa</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class SellTicketsComponent implements OnInit, OnDestroy {
  private readonly seoService = inject(SeoService);

  private readonly COMMISSION_RATE = 0.2;

  readonly ticketPrice = signal(350);
  readonly ticketCount = signal(150);
  readonly openFaqIndex = signal<number | null>(0);

  readonly clampedPriceSlider = computed(() =>
    Math.min(3000, Math.max(50, this.ticketPrice()))
  );

  readonly clampedCountSlider = computed(() =>
    Math.min(2000, Math.max(10, this.ticketCount()))
  );

  readonly grossSales = computed(() => this.ticketPrice() * this.ticketCount());

  readonly platformCommission = computed(
    () => this.grossSales() * this.COMMISSION_RATE
  );

  readonly organizerNet = computed(
    () => this.grossSales() - this.platformCommission()
  );

  readonly netPerTicket = computed(
    () => this.ticketPrice() * (1 - this.COMMISSION_RATE)
  );

  readonly presets: CalculatorPreset[] = [
    { label: 'Stand-up íntimo · 80 × $250', price: 250, count: 80 },
    { label: 'Concierto foro · 300 × $450', price: 450, count: 300 },
    { label: 'Teatro / Festival · 1,000 × $750', price: 750, count: 1000 },
  ];

  readonly pillars: OrganizerPillar[] = [
    {
      icon: 'fa-rocket',
      badge: 'Autoservicio',
      title: 'Publica en 5 minutos sin contratos forzosos',
      description:
        'Sin exclusividad, sin cuotas mensuales y sin esperar semanas de aprobación. Crea tu evento, sube tu flyer y comparte tu enlace directo al instante.',
    },
    {
      icon: 'fa-qrcode',
      badge: 'Offline + Porteros',
      title: 'Control de Acceso QR firmado y modo offline',
      description:
        'Valida entradas desde cualquier celular con códigos QR firmados criptográficamente (BC2). Invita a tus porteros con permisos aislados solo para puerta.',
    },
    {
      icon: 'fa-chart-line',
      badge: 'Marketing',
      title: 'Tu propio Meta Pixel y atribución UTM',
      description:
        'Conecta tu Meta Pixel en tu perfil de artista y mide eventos de PageView, ViewContent, InitiateCheckout y Purchase en MXN para escalar tus anuncios.',
    },
    {
      icon: 'fa-tags',
      badge: 'Conversión',
      title: 'Cupones, cortesías y Lista de Espera automática',
      description:
        'Lanza códigos de descuento porcentuales o fijos, emite cortesías con QR oficial sin costo y captura leads automáticamente cuando tus localidades se agotan.',
    },
    {
      icon: 'fa-repeat',
      badge: 'Antifraude',
      title: 'Transferencia segura anti-duplicado',
      description:
        'Si un asistente transfiere su boleto a un amigo, el sistema revoca el QR anterior y genera uno nuevo firmado, evitando reventa fraudulenta en la entrada.',
    },
    {
      icon: 'fa-shield-halved',
      badge: 'Pagos en MXN',
      title: 'Cobro con PayPal y liquidaciones claras',
      description:
        'Tus compradores pagan en pesos mexicanos sin necesidad de crear cuenta en menos de un minuto, con confirmación automática por correo y panel de finanzas en vivo.',
    },
  ];

  readonly faqs: OrganizerFaq[] = [
    {
      question: '¿Cuánto cuesta publicar y vender boletos en BoletoCoqueto?',
      answer:
        'Publicar tu evento y crear tu cuenta de organizador es 100% gratis, sin rentas mensuales ni costos ocultos. Solo retenemos una comisión del 20% sobre los boletos efectivamente vendidos; tus compradores pagan el precio exacto publicado ($0 MXN de cargos sorpresa) y tú recibes el 80% neto en MXN.',
    },
    {
      question: '¿Puedo emitir cortesías o boletos gratuitos sin comisión?',
      answer:
        'Sí. Desde tu panel de organizador puedes emitir boletos de cortesía con código QR oficial para invitados, prensa o patrocinadores totalmente gratis, sin ningún cargo ni comisión.',
    },
    {
      question: '¿Qué pasa si falla el internet en la entrada del foro o recinto?',
      answer:
        'Nuestro módulo de Control de Acceso permite descargar el manifiesto de boletos de tu evento antes de abrir puertas para escanear códigos QR firmados en modo offline y sincronizar automáticamente en cuanto vuelva la conexión.',
    },
    {
      question: '¿Puedo dar acceso a mi equipo de puerta sin que vean mis ganancias?',
      answer:
        'Sí. Puedes invitar a miembros de tu staff con el rol específico de Portero (Control de Acceso). Ellos únicamente pueden entrar al escáner QR de los eventos que les asignes y no tienen acceso a reportes financieros, precios ni configuración.',
    },
    {
      question: '¿Cómo funciona la integración con Meta Pixel para mis campañas?',
      answer:
        'En la configuración de tu perfil de organizador solo pega tu ID de Meta Pixel. BoletoCoqueto disparará automáticamente los eventos de conversión en MXN (incluyendo Purchase con el monto real) y guardará parámetros UTM de tus anuncios.',
    },
    {
      question: '¿Cuándo y cómo recibo el dinero de mis boletos vendidos?',
      answer:
        'En tu panel de Finanzas puedes consultar tus ventas brutas, comisión retenida y saldo neto en tiempo real y solicitar tu liquidación en pesos mexicanos (MXN) una vez concluido tu evento conforme al calendario de dispersión acordado.',
    },
  ];

  ngOnInit(): void {
    this.seoService.updateTags({
      title: 'Vende Boletos Online para Conciertos, Stand-up y Teatro en México',
      description:
        'Publica tu evento en 5 minutos sin contratos forzosos. $0 cargos ocultos al comprador, escáner QR offline, Meta Pixel propio y liquidaciones claras en MXN.',
      keywords:
        'vender boletos online mexico, plataforma para vender boletos de conciertos, boletera independiente mexico, boletos qr para eventos, boletera sin exclusividad',
      canonicalUrl: 'https://boletocoqueto.com/vender',
      type: 'website',
    });

    this.seoService.setJsonLd([
      {
        '@type': 'FAQPage',
        mainEntity: this.faqs.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Inicio',
            item: 'https://boletocoqueto.com/',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Vender Boletos',
            item: 'https://boletocoqueto.com/vender',
          },
        ],
      },
    ]);
  }

  ngOnDestroy(): void {
    this.seoService.setJsonLd(null);
  }

  applyPreset(preset: CalculatorPreset): void {
    this.ticketPrice.set(preset.price);
    this.ticketCount.set(preset.count);
  }

  onPriceInput(event: Event): void {
    const raw = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(raw)) {
      this.ticketPrice.set(Math.max(0, Math.min(50000, Math.round(raw))));
    }
  }

  onCountInput(event: Event): void {
    const raw = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(raw)) {
      this.ticketCount.set(Math.max(1, Math.min(50000, Math.round(raw))));
    }
  }

  toggleFaq(index: number): void {
    this.openFaqIndex.set(this.openFaqIndex() === index ? null : index);
  }

  formatMxn(amount: number): string {
    return (
      new Intl.NumberFormat('es-MX', {
        style: 'currency',
        currency: 'MXN',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount) + ' MXN'
    );
  }
}
