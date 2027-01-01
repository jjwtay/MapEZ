import type { LoginReason } from "../../types.js";
import { loginsOfPage, type SignedRequest } from "./logins.js";

/** An error that a server has answered with. */
export class ServerError extends Error {
  /** The number in the answer, if it has one. */
  readonly code: number | undefined;
  /** The HTTP status, if that is all there is. */
  readonly status: number | undefined;

  constructor(
    message: string,
    { code, status }: { readonly code?: number | undefined; readonly status?: number } = {},
  ) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/** The error when a server wants a login, or another one: {@link logIn}. */
export class RefusedError extends Error {
  /** Why. */
  readonly reason: LoginReason;

  constructor(message: string, reason: LoginReason) {
    super(message);
    this.reason = reason;
  }
}

/** Not allowed, without and with a login. 498 and 499 are those of ArcGIS. */
const REFUSALS: ReadonlySet<unknown> = new Set([401, 403, 498, 499]);

/** Whether an error is about the login. */
function isRefusal({ code, status }: ServerError, hasLogin: boolean): boolean {
  // A server can have other reasons for the status 403, such as too many requests.
  return REFUSALS.has(code ?? (status === 403 && !hasLogin ? undefined : status));
}

/** A message without the login, which a server can repeat. */
function withoutSecret(message: string, secret: string | undefined): string {
  const secrets = secret ? [secret, encodeURIComponent(secret)] : [];
  return secrets.reduce((text, one) => text.replaceAll(one, "…"), message);
}

/**
 * Sends a request, along with the login for its server if there is one.
 *
 * @param read - Reads the answer. It throws a {@link ServerError} for one that is an error.
 * @throws {@link RefusedError} when the server wants a login or another one.
 */
export async function withLogin<T>(
  url: string,
  signal: AbortSignal | undefined,
  read: (response: Response) => Promise<T>,
  isLastTry = false,
): Promise<T> {
  const logins = loginsOfPage();
  const login = logins.find(url);
  const signed: SignedRequest | undefined = await login?.access?.sign(url);
  try {
    return await read(
      await fetch(signed?.url ?? url, { ...signed?.init, ...(signal && { signal }) }),
    );
  } catch (error) {
    if (!(error instanceof ServerError)) {
      throw error;
    }
    error.message = withoutSecret(error.message, signed?.secret);
    const { message, code, status } = error;
    if (!isRefusal(error, signed !== undefined)) {
      throw error;
    }
    if (!signed || !login) {
      throw new RefusedError(message, login && !login.access ? "ended" : "missing");
    }
    if ((code ?? status) === 403) {
      throw new RefusedError(message, "denied");
    }
    if (!isLastTry && login.access?.renew(signed)) {
      return withLogin(url, signal, read, true);
    }
    logins.end(login);
    throw new RefusedError(message, "ended");
  }
}
