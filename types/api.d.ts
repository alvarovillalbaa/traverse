export interface ApiOptions {
  /** Resolve paths against this HTTP(S) URL. Cross-origin requests are rejected. */
  baseURL: string;
  /** Supply native fetch or a local Request handler explicitly. */
  fetch: (request: Request) => Response | Promise<Response>;
  /** Per request, including body reads. Defaults to 5000 ms, maximum 30000 ms. */
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface ApiRequest {
  method?: 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS';
  headers?: RequestInit['headers'];
  /** Serialized JSON body, up to 64 KiB. Requires a method other than GET or HEAD. */
  json?: unknown;
}

/** Buffered UTF-8 response up to 64 KiB. All accessors are synchronous and repeatable. */
export interface ApiResponse {
  readonly status: number;
  header(name: string): string | null;
  text(): string;
  json(): unknown;
  expectStatus(expected: number): void;
}

export type Api = (path: string, init?: ApiRequest) => Promise<ApiResponse>;
export function createApi(options: ApiOptions): Api;
