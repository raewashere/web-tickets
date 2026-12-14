export { SupabaseService, SUPABASE_CONFIG } from './lib/supabase.service';
export type { SupabaseConfig } from './lib/supabase.service';
export { AuthService } from './lib/auth.service';
export type { AuthState } from './lib/auth.service';
export { GoogleMapsLoaderService } from './lib/google-maps-loader.service';
export type { GeocodeResult } from './lib/google-maps-loader.service';

export {
  AppError,
  ValidationError,
  AuthError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  TimeoutError,
  NetworkError,
  UpstreamError,
  CircuitOpenError,
  redactString,
  redactSensitive,
  classifyError,
  toUserMessage,
  reportError,
  reportWarn,
} from './lib/errors/app-errors';
export type {
  AppErrorCode,
  AppErrorOptions,
  ErrorContext,
} from './lib/errors/app-errors';

export {
  CircuitBreaker,
  getCircuitBreaker,
  resilientFetch,
  safeParseJson,
  httpResponseToAppError,
} from './lib/errors/resilient-fetch';
export type {
  CircuitBreakerOptions,
  ResilientFetchOptions,
} from './lib/errors/resilient-fetch';

export {
  ErrorRateTracker,
  GlobalErrorHandler,
  GLOBAL_ERROR_CONFIG,
  provideGlobalErrorHandling,
} from './lib/errors/global-error-handler';
export type {
  ErrorRateAlertPayload,
  GlobalErrorConfig,
} from './lib/errors/global-error-handler';

export {
  API_VERSION,
  normalizePagination,
  buildPaginatedResult,
} from './lib/api/pagination';
export type {
  PaginationParams,
  NormalizedPagination,
  PaginatedResult,
} from './lib/api/pagination';

export { RequestCacheService } from './lib/cache/request-cache.service';
export { optimizeImageToWebp } from './lib/media/image-optimizer';
export type { ImageOptimizeOptions } from './lib/media/image-optimizer';


