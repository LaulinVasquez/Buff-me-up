import { PageShell } from "@/components/page-shell";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";

type HomeProps = Readonly<{ searchParams: Promise<{ error?: string }> }>;

export default async function Home({ searchParams }: HomeProps) {
  const { error } = await searchParams;
  return <PageShell>
    <section className="flex flex-1 flex-col justify-center py-12 lg:grid lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-20">
      <div className="w-full">
      <p className="mb-4 text-sm font-bold uppercase tracking-[0.24em] text-accent-label">Buff Me Up</p>
      <h1 className="max-w-md text-4xl font-black tracking-tight text-balance sm:text-5xl">Your workouts.<br />Your progress.<br /><span className="text-accent-label">No clutter.</span></h1>
      <p className="mt-5 max-w-md text-lg leading-8 text-slate-700">Track your workouts and stay consistent with a gym companion built for your phone. Ready wherever you train.</p>
      </div>
      <div className="w-full lg:max-w-md lg:rounded-3xl lg:border lg:border-slate-200 lg:bg-slate-50/60 lg:p-8">
      <div className="hidden lg:block"><p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-label">Keep showing up</p><h2 className="mt-4 text-2xl font-bold">Your next session starts here.</h2><p className="mt-3 leading-7 text-slate-700">Build a routine, log your lifts, and see your progress over time.</p></div>
      {error ? <div className="mt-7 rounded-2xl border border-red-400/20 bg-red-400/10 p-4 text-sm leading-6 text-red-800" role="alert"><strong className="block text-red-800">We couldn&apos;t sign you in.</strong>Please try again. If the problem continues, contact the site owner.</div> : null}
      <GoogleSignInButton />
      </div>
    </section>
    <footer className="text-sm text-slate-700">Built for consistency.</footer>
  </PageShell>;
}
