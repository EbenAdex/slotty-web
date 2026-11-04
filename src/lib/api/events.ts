import { Event } from "@/types";
import { MOCK_EVENTS } from "@/mocks/handlers";

export async function getEventBySlug(slug: string): Promise<Event | null> {
  // If mocks are enabled, resolve directly from mock data during Server-Side Rendering
  if (process.env.NEXT_PUBLIC_ENABLE_API_MOCKS === "true") {
    const mockEvent = MOCK_EVENTS.find((e) => e.slug === slug);
    return mockEvent ?? null;
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  try {
    const response = await fetch(`${baseUrl}/api/v1/events/${slug}`, {
      cache: "no-store",
    });

    if (!response.ok) {
      return MOCK_EVENTS.find((e) => e.slug === slug) ?? null;
    }

    const result = await response.json();
    return result.data ?? null;
  } catch (error) {
    console.error("Failed to fetch event by slug from API:", error);
    // Fallback to mock data if network request fails
    return MOCK_EVENTS.find((e) => e.slug === slug) ?? null;
  }
}