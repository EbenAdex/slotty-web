"use client";

import { CustomQuestion, CustomAnswer } from "@/services/customQuestions";

interface CustomFieldsFormProps {
  questions: CustomQuestion[];
  answers: CustomAnswer[];
  onChange: (answers: CustomAnswer[]) => void;
}

export function CustomFieldsForm({ questions, answers, onChange }: CustomFieldsFormProps) {
  if (!questions || questions.length === 0) return null;

  const handleValueChange = (questionId: string, label: string, value: string | string[]) => {
    const existingIndex = answers.findIndex((a) => a.questionId === questionId);
    let updated: CustomAnswer[];

    if (existingIndex > -1) {
      updated = [...answers];
      updated[existingIndex] = { questionId, label, value };
    } else {
      updated = [...answers, { questionId, label, value }];
    }

    onChange(updated);
  };

  const getAnswerValue = (questionId: string): string | string[] => {
    const found = answers.find((a) => a.questionId === questionId);
    return found ? found.value : "";
  };

  return (
    <div className="space-y-4 bg-slate-50/60 p-5 rounded-2xl border border-slate-200">
      <h4 className="font-bold text-slate-900 text-sm border-b border-slate-200 pb-2">
        Organizer Custom Questions
      </h4>

      <div className="space-y-4 text-xs">
        {questions.map((q) => {
          const currentValue = getAnswerValue(q.id);

          return (
            <div key={q.id} className="space-y-1.5">
              <label className="font-semibold text-slate-700 block">
                {q.label} {q.isRequired && <span className="text-rose-600">*</span>}
              </label>

              {/* Text Input */}
              {q.fieldType === "TEXT" && (
                <input
                  type="text"
                  placeholder={q.placeholder || "Your response..."}
                  value={currentValue as string}
                  onChange={(e) => handleValueChange(q.id, q.label, e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required={q.isRequired}
                />
              )}

              {/* Select Dropdown */}
              {q.fieldType === "SELECT" && (
                <select
                  value={currentValue as string}
                  onChange={(e) => handleValueChange(q.id, q.label, e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required={q.isRequired}
                >
                  <option value="">{q.placeholder || "-- Select Option --"}</option>
                  {q.options?.map((opt, idx) => (
                    <option key={idx} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              )}

              {/* Radio Group */}
              {q.fieldType === "RADIO" && (
                <div className="space-y-1.5 pt-1">
                  {q.options?.map((opt, idx) => (
                    <label key={idx} className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="radio"
                        name={q.id}
                        value={opt}
                        checked={currentValue === opt}
                        onChange={() => handleValueChange(q.id, q.label, opt)}
                        className="h-3.5 w-3.5 text-emerald-600 border-slate-300 focus:ring-emerald-500"
                        required={q.isRequired}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              )}

              {/* Checkbox Group */}
              {q.fieldType === "CHECKBOX" && (
                <div className="space-y-1.5 pt-1">
                  {q.options?.map((opt, idx) => {
                    const currentArr = Array.isArray(currentValue) ? currentValue : [];
                    const isChecked = currentArr.includes(opt);

                    return (
                      <label key={idx} className="flex items-center gap-2 cursor-pointer text-slate-700">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const newArr = e.target.checked
                              ? [...currentArr, opt]
                              : currentArr.filter((item) => item !== opt);
                            handleValueChange(q.id, q.label, newArr);
                          }}
                          className="h-3.5 w-3.5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}