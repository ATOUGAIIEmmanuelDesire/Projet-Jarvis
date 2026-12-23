import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/axios";
import type { Vente } from "../types/vente.types";

export const useVentes = () => {
  return useQuery({
    queryKey: ["ventes"],
    queryFn: async () => {
      const { data } = await apiClient.get<Vente[]>("/ventes");
      return data;
    },
  });
};
