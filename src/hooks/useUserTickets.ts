import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import { DigitalTicket } from "@/types";

async function fetchUserTickets(): Promise<DigitalTicket[]> {
  const data = await apiRequest<DigitalTicket[] | null>("/api/v1/tickets");
  return data ?? [];
}

export function useUserTickets() {
  return useQuery({
    queryKey: ["user-tickets"],
    queryFn: fetchUserTickets,
  });
}