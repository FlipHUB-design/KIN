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

function People({ list, view = "b2c", blurbs }: { list: Persona[]; view?: "b2c" | "b2b"; blurbs?: Partial<Record<Persona, string>> }) {
  return (
    <div className="card list">
      {list.map((p) => (
        <PersonLink key={p} href={`/demo/${p}?view=${view}`} initial={PERSONAS[p].name[0]} name={PERSONAS[p].name} role={PERSONAS[p].role} blurb={blurbs?.[p] || PERSONAS[p].blurb} />
      ))}
    </div>
  );
}

export default async function Demo({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const path = sp.path === "families" || sp.path === "partners" ? sp.path : "choose";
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
      {sp.error && <p className="error">{sp.error}</p>}
      {sp.notice && <p className="ok">{sp.notice}</p>}
      {path === "choose" && (
        <>
          <h1>Try Many Hands</h1>
          <p className="muted" style={{ margin: 0 }}>Everything in the demo is made up. Which would you like to see?</p>
          <Link href="/demo?path=families" className="card pad demo-choice">
            <span className="label" style={{ color: "var(--accent)" }}>For families</span>
            <span className="dc-t">The Many Hands family app</span>
            <span className="dc-s">Co-parenting across two homes, or looking after an older relative. Be a parent, a grandparent, a childminder, a teenager or the person being cared for.</span>
            <span className="btn primary">Try the family app ›</span>
          </Link>
          <Link href="/demo?path=partners" className="card pad demo-choice">
            <span className="label" style={{ color: "var(--plum)" }}>For care homes, nurseries and schools</span>
            <span className="dc-t">Many Hands with your own branding</span>
            <span className="dc-s">Offer Many Hands to your families under your name, logo and colours. See the partner dashboard, send updates to every family, and see how families see your branding.</span>
            <span className="btn">Try the partner demo ›</span>
          </Link>
        </>
      )}
      {path === "families" && (
        <>
          <Link href="/demo" className="link">‹ Back</Link>
          <h1>The family app</h1>
          <p className="muted" style={{ margin: 0 }}>Two made-up families. Pick who you&apos;d like to be. Each person sees only what their role allows.</p>
          <section className="stack">
            <h2>The Carter family: children across two homes</h2>
            <p className="small muted">Leah and Dan are separated and share Ruby (13) and Alfie (8) on a 2-2-5-5 pattern. Grandma Jean does Wednesday tea, and Kelly the childminder does Monday and Tuesday pick-ups.</p>
            <People list={KIDS_PICKABLE} />
          </section>
          <section className="stack">
            <h2>The Hale family: caring for Margaret</h2>
            <p className="small muted">Margaret is 78. Her daughter Sarah organises things, her sons and granddaughter help, and a cleaner and neighbour pop in.</p>
            <People list={PICKABLE} />
          </section>
        </>
      )}
      {path === "partners" && (
        <>
          <Link href="/demo" className="link">‹ Back</Link>
          <h1>Many Hands for partners</h1>
          <p className="muted" style={{ margin: 0 }}>Care homes, retirement villages, nurseries and schools offer Many Hands to their families as their own app. Families&apos; information stays private to them: partners see how many families use it, and send them updates.</p>
          <section className="stack">
            <h2>See the partner&apos;s side</h2>
            <People list={PARTNER_PICKABLE} view="b2b" />
          </section>
          <section className="stack">
            <h2>See it as one of their families</h2>
            <People list={["sarah", "leah"]} view="b2b" blurbs={{ sarah: "Daughter of a Willow Grange resident. Her family's app in Willow Grange's colours, with their updates on her home page.", leah: "Mum at Little Acorns. Her family's app in Little Acorns' colours, with closures and events from the nursery." }} />
          </section>
        </>
      )}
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
