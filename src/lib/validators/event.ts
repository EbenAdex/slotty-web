import { z } from "zod";

export const ticketTierSchema = z.object({
  name: z.string().min(2, "Tier name must be at least 2 characters"),
  price: z.number().min(0, "Price cannot be negative"),
  capacity: z.number().int().min(1, "Tier capacity must be at least 1"),
  maxPerOrder: z
    .number()
    .int()
    .min(1, "Max per order must be at least 1")
    .max(20, "Maximum 20 tickets per order"),
});

export const createEventSchema = z
  .object({
    title: z.string().min(5, "Event title must be at least 5 characters"),
    description: z.string().min(20, "Please provide a detailed description (min 20 chars)"),
    category: z.enum(["Music", "Nightlife", "Tech", "Arts", "Food & Drink", "Business"]),
    venue: z.string().min(3, "Venue location is required"),
    city: z.string().min(2, "City name is required"),
    isVirtual: z.boolean(),
    startDate: z.string().min(1, "Start date and time are required"),
    endDate: z.string().min(1, "End date and time are required"),
    bannerUrl: z
      .string()
      .url("Please enter a valid image URL")
      .or(z.string().min(1, "Banner URL is required")),
    ticketTiers: z.array(ticketTierSchema).min(1, "At least one ticket tier is required"),
  })
  .refine((data) => new Date(data.endDate) > new Date(data.startDate), {
    message: "End date must be after start date",
    path: ["endDate"],
  });

export type CreateEventInput = z.infer<typeof createEventSchema>;