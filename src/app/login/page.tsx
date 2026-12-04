import type { Metadata } from "next";
import LoginForm from "@/app/login/login-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return <LoginForm />;
}
