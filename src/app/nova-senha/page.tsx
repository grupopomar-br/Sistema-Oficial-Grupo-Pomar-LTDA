import { AuthLayout, SetupPage } from "@/components/auth-layout";
import { PasswordForm } from "@/components/auth-forms";
import { sensitiveOwner, AccessError } from "@/lib/server/access";
import { redirect } from "next/navigation";
import { parseEnvironment } from "@/lib/config/environment";
export default async function Page() {
  try {
    parseEnvironment(process.env);
  } catch {
    return <SetupPage />;
  }
  try {
    await sensitiveOwner(true);
  } catch (error) {
    if (error instanceof AccessError && error.code === "MFA_REQUIRED")
      redirect("/seguranca?next=/nova-senha");
    if (error instanceof AccessError && error.status === 401)
      redirect("/entrar");
    if (error instanceof AccessError)
      return <SetupPage message={error.message} />;
    throw error;
  }
  return (
    <AuthLayout>
      <span className="eyebrow">ATUALIZAR SENHA</span>
      <h2>Reforce seu acesso.</h2>
      <p>
        Escolha uma senha exclusiva com pelo menos 12 caracteres. Você precisará
        entrar novamente depois.
      </p>
      <PasswordForm />
    </AuthLayout>
  );
}
