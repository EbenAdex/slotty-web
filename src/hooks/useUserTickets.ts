import { useQuery } from "@tanstack/react-query";
import { DigitalTicket } from "@/types";

async function fetchUserTickets(): Promise<DigitalTicket[]> {
  const response = await fetch("/api/v1/tickets");
  if (!response.ok) {
    throw new Error("Failed to fetch digital tickets.");
  }
  const result = await response.json();
  return result.data ?? [];
}

export function useUserTickets() {
  return useQuery({
    queryKey: ["user-tickets"],
    queryFn: fetchUserTickets,
  });
}