import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import { Event } from "@/types";

interface UseEventsParams {
  search?: string;
  category?: string;
}

async function fetchEvents({ search, category }: UseEventsParams): Promise<Event[]> {
  const params = new URLSearchParams();
  if (search) params.append("search", search);
  if (category && category !== "All") params.append("category", category);

  const qs = params.toString();
  return apiRequest<Event[]>(`/api/v1/events${qs ? `?${qs}` : ""}`, {
    skipAuth: true,
  });
}

export function useEvents(params: UseEventsParams) {
  return useQuery({
    queryKey: ["events", params.search, params.category],
    queryFn: () => fetchEvents(params),
  });
}