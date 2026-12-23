import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/axios";
import type { Produit } from "../types/stock.types";

export const useProduits = () => {
  return useQuery({
    queryKey: ["produits"],
    queryFn: async () => {
      const { data } = await apiClient.get<Produit[]>("/produits");
      return data;
    },
  });
};
