import { create } from "zustand";
import type { User } from "@/types";

interface AuthState {
  user: User | null;
  token: string | null;
  setAuth: (user: User, token: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: localStorage.getItem("jarvis_token"),
  setAuth: (user, token) => {
    localStorage.setItem("jarvis_token", token);
    set({ user, token });
  },
  logout: () => {
    localStorage.removeItem("jarvis_token");
    set({ user: null, token: null });
  },
}));
