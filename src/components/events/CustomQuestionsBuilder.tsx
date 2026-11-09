"use client";

import { useState } from "react";
import { Plus, Trash2, GripVertical, HelpCircle, Check, Type, ListFilter, CheckSquare, Radio } from "lucide-react";
import { CustomQuestion, FieldType } from "@/services/customQuestions";

interface CustomQuestionsBuilderProps {
  questions: CustomQuestion[];
  onChange: (questions: CustomQuestion[]) => void;
}

const FIELD_TYPES: { type: FieldType; label: string; icon: any }[] = [
  { type: "TEXT", label: "Text Input", icon: Type },
  { type: "SELECT", label: "Dropdown Select", icon: ListFilter },
  { type: "RADIO", label: "Radio Single Choice", icon: Radio },
  { type: "CHECKBOX", label: "Checkbox Multi-Choice", icon: CheckSquare },
];

export function CustomQuestionsBuilder({ questions, onChange }: CustomQuestionsBuilderProps) {
  const [newOptionText, setNewOptionText] = useState<{ [key: string]: string }>({});

  const handleAddQuestion = (type: FieldType) => {
    const newQ: CustomQuestion = {
      id: "q-" + Math.random().toString(36).substring(2, 7),
      label: "",
      fieldType: type,
      isRequired: false,
      options: type === "SELECT" || type === "RADIO" || type === "CHECKBOX" ? ["Option 1", "Option 2"] : undefined,
      placeholder: type === "TEXT" ? "Enter your response..." : undefined,
    };
    onChange([...questions, newQ]);
  };

  const handleRemoveQuestion = (id: string) => {
    onChange(questions.filter((q) => q.id !== id));
  };

  const handleUpdateQuestion = (id: string, updates: Partial<CustomQuestion>) => {
    onChange(questions.map((q) => (q.id === id ? { ...q, ...updates } : q)));
  };

  const handleAddOption = (questionId: string) => {
    const text = newOptionText[questionId]?.trim();
    if (!text) return;

    const q = questions.find((item) => item.id === questionId);
    if (q) {
      const updatedOptions = [...(q.options || []), text];
      handleUpdateQuestion(questionId, { options: updatedOptions });
      setNewOptionText((prev) => ({ ...prev, [questionId]: "" }));
    }
  };

  const handleRemoveOption = (questionId: string, optionIndex: number) => {
    const q = questions.find((item) => item.id === questionId);
    if (q && q.options) {
      const updatedOptions = q.options.filter((_, idx) => idx !== optionIndex);
      handleUpdateQuestion(questionId, { options: updatedOptions });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-4 gap-2">
        <div>
          <h3 className="font-extrabold text-slate-900 text-base">Custom Checkout Questions ({questions.length})</h3>
          <p className="text-xs text-slate-500">Collect attendee t-shirt sizes, dietary needs, or organization names at checkout.</p>
        </div>

        {/* Add Question Button Group */}
        <div className="flex flex-wrap gap-1.5">
          {FIELD_TYPES.map((ft) => {
            const Icon = ft.icon;
            return (
              <button
                key={ft.type}
                type="button"
                onClick={() => handleAddQuestion(ft.type)}
                className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-2.5 py-1.5 rounded-xl text-[11px] transition-colors"
              >
                <Icon className="h-3.5 w-3.5 text-emerald-600" />
                <span>+ {ft.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {questions.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
          <HelpCircle className="h-6 w-6 text-slate-300 mx-auto" />
          <p>No custom questions added. Attendees will only complete standard contact info (Name, Email, Phone).</p>
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((q, index) => (
            <div key={q.id} className="p-5 bg-slate-50/70 rounded-2xl border border-slate-200 text-xs space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-1">
                  <GripVertical className="h-4 w-4 text-slate-400 cursor-grab" />
                  <span className="font-bold text-slate-900 text-xs">Question #{index + 1}</span>
                  <span className="font-mono text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md font-semibold">
                    {q.fieldType}
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-1.5 text-slate-700 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={q.isRequired}
                      onChange={(e) => handleUpdateQuestion(q.id, { isRequired: e.target.checked })}
                      className="h-3.5 w-3.5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                    />
                    <span>Required</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => handleRemoveQuestion(q.id)}
                    className="text-rose-600 hover:text-rose-700 font-bold"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Question Label Input */}
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Question Title / Prompt</label>
                <input
                  type="text"
                  placeholder="e.g. What is your T-shirt size?"
                  value={q.label}
                  onChange={(e) => handleUpdateQuestion(q.id, { label: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600 text-xs"
                />
              </div>

              {/* Text Field Placeholder Configuration */}
              {q.fieldType === "TEXT" && (
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Input Placeholder Text</label>
                  <input
                    type="text"
                    placeholder="e.g. Enter details..."
                    value={q.placeholder || ""}
                    onChange={(e) => handleUpdateQuestion(q.id, { placeholder: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none"
                  />
                </div>
              )}

              {/* Option List Editor for SELECT, RADIO, CHECKBOX */}
              {(q.fieldType === "SELECT" || q.fieldType === "RADIO" || q.fieldType === "CHECKBOX") && (
                <div className="space-y-2 pt-1 border-t border-slate-200/60">
                  <label className="font-semibold text-slate-700 block">Choices / Options</label>

                  <div className="space-y-1.5">
                    {q.options?.map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-slate-300 flex-shrink-0" />
                        <span className="flex-1 bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-slate-800 text-xs">
                          {opt}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(q.id, optIdx)}
                          className="text-slate-400 hover:text-rose-600 text-xs px-1"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Add new choice..."
                      value={newOptionText[q.id] || ""}
                      onChange={(e) => setNewOptionText({ ...newOptionText, [q.id]: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddOption(q.id);
                        }
                      }}
                      className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddOption(q.id)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-xl text-xs transition-colors"
                    >
                      Add Option
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}