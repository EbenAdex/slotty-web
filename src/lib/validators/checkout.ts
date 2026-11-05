import { z } from "zod";

export const checkoutDetailsSchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email address"),
  phoneNumber: z
    .string()
    .min(10, "Phone number must be at least 10 digits")
    .regex(/^[+]?[0-9\s-]+$/, "Invalid phone number format"),
});

export type CheckoutDetailsInput = z.infer<typeof checkoutDetailsSchema>;