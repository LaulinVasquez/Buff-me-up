"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";
export function ConfirmSubmitButton({ message, children, className }: Readonly<{ message: string; children: React.ReactNode; className: string }>) {
  const [confirming, setConfirming] = useState(false);
  const { pending } = useFormStatus();
  return confirming ? <div className="rounded-xl border border-slate-300 p-3"><p className="text-sm" role="status">{message}</p><div className="mt-2 flex flex-wrap gap-2"><button type="submit" disabled={pending} className={className}>{pending ? "Saving…" : "Confirm"}</button><button type="button" disabled={pending} className="min-h-11 px-3 text-sm" onClick={()=>setConfirming(false)}>Go back</button></div></div> : <button className={className} disabled={pending} onClick={()=>setConfirming(true)} type="button">{children}</button>;
}
