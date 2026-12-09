import { SignOutButton } from "@/components/nutrition/sign-out-button";
import Image from "next/image";
import Link from "next/link";
import { signOut } from "@/app/app/actions";

type UserMenuProps = Readonly<{ avatarUrl: string | null; name: string }>;

export function UserMenu({ avatarUrl, name }: UserMenuProps) {
  const firstName = name.trim().split(/\s+/)[0] || "Member";

  return <div className="flex min-w-0 items-center justify-end gap-1 sm:gap-3">
    <p className="min-w-0 max-w-36 truncate text-sm font-semibold text-slate-900">{firstName}</p>
    <form action={signOut} className="shrink-0">
      <SignOutButton iconOnly className="grid size-11 place-items-center rounded-xl text-slate-700 hover:bg-slate-200 hover:text-slate-950" />
    </form>
    <Link href="/app/profile" aria-label="Open your profile" title="Open your profile"
      className="grid size-11 shrink-0 place-items-center rounded-full hover:ring-2 hover:ring-slate-400">
      {avatarUrl ? (
        <Image alt="" className="size-10 rounded-full border border-slate-300 object-cover" height={40}
          referrerPolicy="no-referrer" src={avatarUrl} unoptimized width={40} />
      ) : (
        <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-accent-400 font-black text-accent-ink">
          {Array.from(firstName)[0]?.toUpperCase()}
        </span>
      )}
    </Link>
  </div>;
}
