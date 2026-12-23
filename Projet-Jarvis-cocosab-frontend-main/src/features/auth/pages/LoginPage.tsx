import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import type { LoginCredentials } from "../types/auth.types";

export function LoginPage() {
  const { register, handleSubmit } = useForm<LoginCredentials>();

  const onSubmit = (data: LoginCredentials) => {
    console.log("Tentative de connexion :", data);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-slate-700">
          Email
        </label>
        <input
          id="email"
          type="email"
          {...register("email", { required: true })}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          placeholder="gerant@cocosab.cm"
        />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-medium text-slate-700">
          Mot de passe
        </label>
        <input
          id="password"
          type="password"
          {...register("password", { required: true })}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          placeholder="••••••••"
        />
      </div>
      <Button type="submit" className="w-full">
        Se connecter
      </Button>
    </form>
  );
}
