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

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

export async function fetchEventCustomQuestionsApi(eventId: string): Promise<CustomQuestion[]> {
  if (!API_BASE_URL) return MOCK_QUESTIONS;

  try {
    const res = await fetch(`${API_BASE_URL}/events/${eventId}/questions`, {
      headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) return MOCK_QUESTIONS;
    const data = await res.json();
    return data.data || MOCK_QUESTIONS;
  } catch {
    return MOCK_QUESTIONS;
  }
}

export async function saveEventCustomQuestionsApi(
  eventId: string,
  questions: CustomQuestion[]
): Promise<{ success: boolean; message: string }> {
  if (!API_BASE_URL) {
    return {
      success: true,
      message: `${questions.length} custom registration question(s) saved for event.`,
    };
  }

  try {
    const res = await fetch(`${API_BASE_URL}/events/${eventId}/questions`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questions }),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Failed to save custom questions." };
  }
}