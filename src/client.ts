import type { CherwellConfig } from "./config.js";
import type { TokenManager } from "./auth.js";
import { CherwellApiError } from "./errors.js";

export interface RequestOptions {
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
}

interface SendOptions {
  accept?: string;
  method?: "GET" | "POST" | "DELETE";
  payload?: string | Uint8Array<ArrayBuffer>;
  contentType?: string;
}

/**
 * HTTP layer for the Cherwell REST API: injects the bearer token and, on a 401,
 * invalidates the cached token and retries exactly once (mirrors the .NET
 * CherwellApiRequestExecutor behavior).
 */
export class CherwellClient {
  constructor(
    private readonly config: CherwellConfig,
    private readonly tokens: TokenManager
  ) {}

  /** Execute a request against a CherwellAPI-relative path, e.g. "api/V1/savebusinessobject". */
  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const response = await this.execute(path, {
      method: options.method,
      ...(options.body !== undefined
        ? { payload: JSON.stringify(options.body), contentType: "application/json" }
        : {}),
    });
    const text = await response.text();
    const result = (text ? JSON.parse(text) : {}) as T;
    assertNoInBandError(result, this.buildUrl(path));
    return result;
  }

  /** Download a file, refusing to buffer more than maxBytes. */
  async download(path: string, maxBytes: number): Promise<Buffer> {
    const url = this.buildUrl(path);
    const response = await this.execute(path, { accept: "*/*" });
    const tooLarge = (size: string) =>
      new CherwellApiError(`The file is ${size} bytes; the limit is ${maxBytes} bytes.`, undefined, undefined, url);

    const declared = Number(response.headers.get("content-length"));
    if (declared > maxBytes) {
      await response.body?.cancel();
      throw tooLarge(String(declared));
    }

    const chunks: Uint8Array[] = [];
    let received = 0;
    try {
      for await (const chunk of response.body ?? []) {
        received += chunk.length;
        if (received > maxBytes) {
          throw tooLarge(`more than ${maxBytes}`);
        }
        chunks.push(chunk);
      }
    } catch (error) {
      throw error instanceof CherwellApiError ? error : requestFailed(url, error);
    }

    const data = Buffer.concat(chunks);
    if (response.headers.get("content-type")?.includes("json")) {
      assertNoInBandError(tryParseJson(data.toString("utf8")), url);
    }
    return data;
  }

  /** Send raw bytes; returns the plain string Cherwell answers with (an ID, possibly JSON-quoted). */
  async upload(path: string, data: Uint8Array): Promise<string> {
    const response = await this.execute(path, {
      method: "POST",
      payload: new Uint8Array(data),
      contentType: "application/octet-stream",
    });
    const text = await response.text();
    const parsed = tryParseJson(text);
    assertNoInBandError(parsed, this.buildUrl(path));
    return typeof parsed === "string" ? parsed : text.trim();
  }

  /** Sends with one re-login on 401 and turns non-2xx responses into errors. */
  private async execute(path: string, options: SendOptions): Promise<Response> {
    let response = await this.send(path, options);

    if (response.status === 401) {
      this.tokens.invalidate();
      response = await this.send(path, options);
    }

    if (!response.ok) {
      const url = this.buildUrl(path);
      const text = await response.text();
      throw new CherwellApiError(
        `Cherwell API request failed (HTTP ${response.status} ${response.statusText}) for ${url}: ${truncate(text, 500)}`,
        response.status,
        undefined,
        url
      );
    }
    return response;
  }

  private async send(path: string, options: SendOptions): Promise<Response> {
    const token = await this.tokens.getAccessToken();
    const url = this.buildUrl(path);

    try {
      return await fetch(url, {
        method: options.method ?? "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: options.accept ?? "application/json",
          ...(options.contentType ? { "Content-Type": options.contentType } : {}),
        },
        body: options.payload,
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch (error) {
      throw requestFailed(url, error);
    }
  }

  private buildUrl(path: string): string {
    return `${this.config.baseUrl}/CherwellAPI/${path}`;
  }
}

/** Cherwell reports many failures in-band: HTTP 200 with hasError/errorMessage set. */
function assertNoInBandError(result: unknown, url: string): void {
  if (result && typeof result === "object" && "hasError" in result) {
    // V1 user and team responses carry the message in "error" instead of "errorMessage".
    const { hasError, errorMessage, error, errorCode } = result as {
      hasError?: boolean;
      errorMessage?: string | null;
      error?: string | null;
      errorCode?: string | null;
    };
    if (hasError) {
      throw new CherwellApiError(
        `Cherwell API returned an error for ${url}: ${errorMessage || error || "unknown error"}${errorCode ? ` (code ${errorCode})` : ""}`,
        undefined,
        errorCode ?? undefined,
        url
      );
    }
  }
}

function requestFailed(url: string, error: unknown): CherwellApiError {
  return new CherwellApiError(
    `Request to ${url} failed: ${error instanceof Error ? error.message : String(error)}`,
    undefined,
    undefined,
    url
  );
}

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
