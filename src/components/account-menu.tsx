import { CircleUserRound, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/lib/auth-actions";

const ITEM = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[0.9375rem] font-medium hover:bg-sunken";

/** Settings and log out. A native popover, so Escape and clicking away close it. */
export function AccountMenu({ email }: { email: string }) {
  return (
    <>
      <button type="button" className="btn px-2" popoverTarget="account-menu" aria-label="Account" title="Account"><CircleUserRound className="size-5" /></button>
      <div id="account-menu" popover="auto" className="card fixed top-15 right-[max(1rem,calc((100vw-72rem)/2+1.5rem))] left-auto m-0 w-60 p-1.5 text-ink shadow-lg">
        <p className="truncate px-3 pt-1.5 pb-2 text-sm text-muted" title={email}>{email}</p>
        <Link href="/settings" className={ITEM}><Settings className="size-4" aria-hidden />Settings</Link>
        <form action={signOut}><button className={ITEM}><LogOut className="size-4" aria-hidden />Log out</button></form>
      </div>
    </>
  );
}
