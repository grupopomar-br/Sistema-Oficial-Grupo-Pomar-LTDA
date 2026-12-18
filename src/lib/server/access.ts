import "server-only";
import { hasRecentMfa, touchOwnerSession } from "../domain/security";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../supabase/server";
import { parseEnvironment } from "../config/environment";
export class AccessError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 403, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = "AccessError";
  }
}
function unavailableAuth(
  error: { name?: string; status?: number } | null | undefined,
) {
  return (
    error &&
    (error.name === "AuthRetryableFetchError" ||
      error.status === 0 ||
      (error.status !== undefined && error.status >= 500))
  );
}
export async function verifiedOwner(readOnlyCookies = true) {
  const config = parseEnvironment(process.env);
  const supabase = await createSupabaseServerClient(readOnlyCookies);
  const { data, error } = await supabase.auth.getUser();
  if (unavailableAuth(error))
    throw new AccessError(
      "Não foi possível verificar sua sessão agora. Tente novamente.",
      503,
    );
  if (error || !data.user)
    throw new AccessError("Sua sessão expirou. Entre novamente.", 401);
  if (data.user.id !== config.ownerUserId)
    throw new AccessError(
      "Este usuário não está autorizado a acessar a Central.",
      403,
    );
  const claims = await supabase.auth.getClaims();
  if (unavailableAuth(claims.error))
    throw new AccessError(
      "Não foi possível verificar sua sessão agora. Tente novamente.",
      503,
    );
  if (
    claims.error ||
    !claims.data?.claims ||
    claims.data.claims.sub !== data.user.id
  )
    throw new AccessError("Não foi possível validar a sessão.", 401);
  return { config, supabase, user: data.user, claims: claims.data.claims };
}
export async function authorizedOwner(readOnlyCookies = true) {
  const owner = await verifiedOwner(readOnlyCookies);
  const session = await touchOwnerSession((name) => owner.supabase.rpc(name));
  if (session.error || !session.policy)
    throw new AccessError(
      "O banco precisa das migrações de segurança desta versão.",
      503,
    );
  if (
    session.status === "needs_mfa" ||
    (session.policy.idleTimeoutMs !== null && owner.claims.aal !== "aal2")
  )
    throw new AccessError(
      "Confirme novamente o código do autenticador.",
      403,
      "MFA_REQUIRED",
    );
  if (session.status !== "granted")
    throw new AccessError(
      "Sua sessão foi encerrada ou revogada. Entre novamente.",
      401,
    );
  // The guarded touch already authorizes this session. Each data RPC/table read
  // also enforces RLS, so a second permission round trip adds no protection.
  return { ...owner, sessionPolicy: session.policy };
}
export async function ownerPage(requireMfa = true, next = "/central") {
  try {
    return requireMfa ? await authorizedOwner() : await verifiedOwner();
  } catch (error) {
    if (error instanceof AccessError && error.status === 401)
      redirect("/entrar");
    if (error instanceof AccessError && error.message.includes("autenticador"))
      redirect(`/seguranca?next=${encodeURIComponent(next)}`);
    throw error;
  }
}
export function requireOrigin(request: Request, appUrl: string) {
  if (request.headers.get("origin") !== new URL(appUrl).origin)
    throw new AccessError("Origem da requisição não autorizada.", 403);
}

export async function sensitiveOwner(readOnlyCookies = false) {
  const owner = await authorizedOwner(readOnlyCookies);
  if (
    !hasRecentMfa(
      owner.claims,
      Date.now(),
      owner.sessionPolicy.sensitiveMfaSeconds,
    )
  )
    throw new AccessError(
      "Confirme novamente o código do autenticador antes desta operação.",
      403,
      "MFA_REQUIRED",
    );
  return owner;
}
