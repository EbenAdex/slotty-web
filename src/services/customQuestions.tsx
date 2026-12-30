import { apiRequest, apiRequestWithMeta, formatApiError } from "@/lib/api-client";

export type FieldType = "TEXT" | "SELECT" | "CHECKBOX" | "RADIO";

export interface CustomQuestion {
  id: string;
  label: string;
  fieldType: FieldType;
  options?: string[]; // Used for SELECT and RADIO field types
  isRequired: boolean;
  placeholder?: string;
}

export interface CustomAnswer {
  questionId: string;
  label: string;
  value: string | string[];
}

const MOCK_QUESTIONS: CustomQuestion[] = [
  {
    id: "q-01",
    label: "T-Shirt Size",
    fieldType: "SELECT",
    options: ["Small (S)", "Medium (M)", "Large (L)", "X-Large (XL)", "XX-Large (2XL)"],
    isRequired: fontSelectionRequired(true),
    placeholder: "Select your preferred size",
  },
  {
    id: "q-02",
    label: "Dietary Preferences / Allergies",
    fieldType: "TEXT",
    isRequired: false,
    placeholder: "e.g. Vegetarian, Nut Allergy, Halal",
  },
  {
    id: "q-03",
    label: "How did you hear about this event?",
    fieldType: "RADIO",
    options: ["Instagram / X (Twitter)", "Friend / Referral", "Email Newsletter", "Radio / Billboard"],
    isRequired: true,
  },
];

function fontSelectionRequired(val: boolean): boolean {
  return val;
}

const HAS_EXPLICIT_API_URL = Boolean((process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, ""));

export async function fetchEventCustomQuestionsApi(eventId: string): Promise<CustomQuestion[]> {
  if (!HAS_EXPLICIT_API_URL) return MOCK_QUESTIONS;

  try {
    const data = await apiRequest<CustomQuestion[] | null>(
      `/events/${encodeURIComponent(eventId)}/questions`
    );
    return data || MOCK_QUESTIONS;
  } catch {
    return MOCK_QUESTIONS;
  }
}

export async function saveEventCustomQuestionsApi(
  eventId: string,
  questions: CustomQuestion[]
): Promise<{ success: boolean; message: string }> {
  if (!HAS_EXPLICIT_API_URL) {
    return {
      success: true,
      message: `${questions.length} custom registration question(s) saved for event.`,
    };
  }

  try {
    const res = await apiRequestWithMeta<{ success?: boolean; message?: string } | null>(
      `/events/${encodeURIComponent(eventId)}/questions`,
      {
        method: "PUT",
        body: { questions },
      }
    );
    const ok = res.data?.success !== false;
    const message =
      res.message && res.message !== "OK"
        ? res.message
        : res.data?.message || `${questions.length} custom registration question(s) saved for event.`;
    return { success: ok, message };
  } catch (err) {
    return {
      success: false,
      message: formatApiError(err, "Could not save custom questions."),
    };
  }
}