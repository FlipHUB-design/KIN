import Link from "next/link";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEMO_ENABLED, KIDS_PICKABLE, PARTNER_PICKABLE, PERSONAS, PICKABLE, ensureDemo, type Persona } from "@/lib/demo";
import Wordmark from "@/components/Wordmark";
import PersonLink from "./PersonLink";
import { registerHref, signupsOpen } from "@/lib/signups";

async function reset() {
  "use server";
  const admin = createAdminClient();
  if (!admin || !DEMO_ENABLED) redirect("/demo");
  try { await ensureDemo(admin, true); } catch (e) { console.error(e); redirect("/demo?error=" + encodeURIComponent("Reset failed. Please try again.")); }
  redirect("/demo?notice=" + encodeURIComponent("Demo data reset"));
}

function People({ list }: { list: Persona[] }) {
  return (
    <div className="card list">
      {list.map((p) => (
        <PersonLink key={p} href={`/demo/${p}`} initial={PERSONAS[p].name[0]} name={PERSONAS[p].name} role={PERSONAS[p].role} blurb={PERSONAS[p].blurb} />
      ))}
    </div>
  );
}

export default async function Demo({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  if (!DEMO_ENABLED) return <main className="page"><Link href="/" className="brand"><Wordmark /></Link><h1>The demo is switched off</h1></main>;
  return (
    <main className="page" style={{ paddingBottom: 48 }}>
      <div className="row between demo-top">
        <Link href="/" className="brand"><Wordmark /></Link>
        <div className="row" style={{ gap: 8 }}>
          <Link href="/login" className="btn">Log in</Link>
          <Link href={registerHref(null, "demo")} className="btn primary">Register</Link>
        </div>
      </div>
      <h1>Try Many Hands</h1>
      <p className="muted">Two made-up families. Pick who you&apos;d like to be. Each person sees only what their role allows.</p>
      {sp.error && <p className="error">{sp.error}</p>}
      {sp.notice && <p className="ok">{sp.notice}</p>}
      <section className="stack">
        <h2>The Carter family: children across two homes</h2>
        <p className="small muted">Leah and Dan are separated and share Ruby (13) and Alfie (8) on a 2-2-5-5 pattern. Grandma Jean does Wednesday tea, and Kelly the childminder does Monday and Tuesday pick-ups.</p>
        <People list={KIDS_PICKABLE} />
      </section>
      <section className="stack">
        <h2>The Hale family: caring for Margaret</h2>
        <p className="small muted">Margaret is 78 and lives on her own. Her daughter Sarah organises things, her sons and granddaughter help, and a cleaner and neighbour pop in.</p>
        <People list={PICKABLE} />
      </section>
      <section className="stack">
        <h2>For care homes, nurseries and schools</h2>
        <p className="small" style={{ margin: 0 }}>Partners offer Many Hands to their families under their own name and colours. See the partner&apos;s side: who&apos;s joined, sending updates to every family, and their share of the income.</p>
        <People list={PARTNER_PICKABLE} />
      </section>
      <p className="note">Everyone here is made up, and the demo is shared with other visitors. Don&apos;t enter real personal information. The example data resets every day. Opening the demo signs you out of any real Many Hands account in this browser.</p>
      <div className="card pad stack" style={{ gap: 10 }}>
        <h2 style={{ margin: 0 }}>Like what you see?</h2>
        <p className="small" style={{ margin: 0 }}>{signupsOpen() ? "Create an account and set up your own family in a couple of minutes." : "We're opening to a small group of families first. Join the waiting list and we'll email you when your place is ready."}</p>
        <div className="row" style={{ gap: 8 }}>
          <Link href={registerHref(null, "demo")} className="btn primary">{signupsOpen() ? "Register" : "Join the waiting list"}</Link>
          <Link href="/login" className="btn">Log in</Link>
        </div>
      </div>
      <form action={reset}><button className="link">Reset the demo data now</button></form>
    </main>
  );
}
