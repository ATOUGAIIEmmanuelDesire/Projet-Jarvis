import { apiClient } from "@/lib/axios";
import type { AuthResponse, LoginCredentials } from "../types/auth.types";

export const loginUser = async (credentials: LoginCredentials): Promise<AuthResponse> => {
  const { data } = await apiClient.post<AuthResponse>("/auth/login", credentials);
  return data;
};
