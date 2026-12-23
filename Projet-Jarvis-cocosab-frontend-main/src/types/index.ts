import type { UserRole } from "@/config/roles";

export interface User {
  id: string;
  nom: string;
  prenom: string;
  email: string;
  role: UserRole;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
}
