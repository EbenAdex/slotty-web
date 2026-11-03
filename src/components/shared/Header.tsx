import Link from "next/link";
import { Ticket, PlusCircle, User } from "lucide-react";

export function Header() {
  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-bold text-xl tracking-tight text-emerald-600">
          <Ticket className="h-6 w-6" />
          <span>Slotty</span>
        </Link>

        <nav className="flex items-center gap-4">
          <Link
            href="/host"
            className="hidden sm:flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Host an Event</span>
          </Link>
          <Link
            href="/tickets"
            className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <Ticket className="h-4 w-4" />
            <span>My Tickets</span>
          </Link>
          <Link
            href="/login"
            className="flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 transition-colors"
          >
            <User className="h-4 w-4" />
            <span>Sign In</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}