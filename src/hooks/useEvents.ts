import { useQuery } from "@tanstack/react-query";
import { Event } from "@/types";

interface UseEventsParams {
  search?: string;
  category?: string;
}

async function fetchEvents({ search, category }: UseEventsParams): Promise<Event[]> {
  const params = new URLSearchParams();
  if (search) params.append("search", search);
  if (category && category !== "All") params.append("category", category);

  const response = await fetch(`/api/v1/events?${params.toString()}`);
  if (!response.ok) {
    throw new Error("Failed to load events from server.");
  }

  const result = await response.json();
  return result.data;
}

export function useEvents(params: UseEventsParams) {
  return useQuery({
    queryKey: ["events", params.search, params.category],
    queryFn: () => fetchEvents(params),
  });
}