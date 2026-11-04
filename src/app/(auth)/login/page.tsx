import { LoginForm } from "@/components/auth/LoginForm";

export default function LoginPage() {
  return (
    <div className="max-w-md mx-auto space-y-6 py-12">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Sign in to Slotty</h1>
        <p className="text-xs sm:text-sm text-slate-600">
          Access your digital tickets, manage hosted events, or check in attendees.
        </p>
      </div>

      <LoginForm />
    </div>
  );
}