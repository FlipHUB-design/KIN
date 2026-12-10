import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import PartnerMark from "@/components/PartnerMark";
import { signupsOpen } from "@/lib/signups";
import { SECTOR, brandCss, type Org } from "@/lib/partners";

type Pub = Pick<Org, "id" | "slug" | "name" | "sector" | "brand">;
async function load(slug: string): Promise<Pub | null> {
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return null;
  const admin = createAdminClient();
  if (!admin) return null;
  const { data } = await admin.from("organisations").select("id, slug, name, sector, brand").eq("slug", slug).maybeSingle();
  return data as Pub | null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const o = await load((await params).slug);
  return o ? { title: `${o.name} families · Many Hands`, description: `Join ${o.name} on Many Hands: one shared place for everyone who helps your family.` } : {};
}

const POINTS: Record<string, [string, string][]> = {
  care: [
    ["Updates from us, in one place", "Events, visiting times and closures arrive straight in your family's app."],
    ["Share out the visits and lifts", "See which days someone's visiting, and who's taking Mum or Dad to appointments."],
    ["Appointments sorted", "Questions to ask, who's going, and a written-up summary of what the doctor said."],
    ["Everyone in the loop", "Brothers, sisters, grandchildren and friends each see what they need, and nothing they don't."],
  ],
  children: [
    ["Updates from us, in one place", "Closures, events and reminders arrive straight in your family's calendar."],
    ["Two homes, one plan", "If your child lives across two homes, everyone sees where they're sleeping and what to pack."],
    ["Who's collecting today?", "Grandparents, childminders and parents all see the pick-ups they're doing."],
    ["Allergies and details, shared safely", "The people who need to know, know. Nobody else does."],
  ],
};

export default async function Join({ params }: { params: Promise<{ slug: string }> }) {
  const o = await load((await params).slug);
  if (!o) notFound();
  const kids = o.sector === "nursery" || o.sector === "school";
  const cta = signupsOpen() ? `/signup?org=${o.slug}` : `/waitlist?from=${o.slug}`;
  return (
    <>
      <style>{brandCss(o.brand || {})}</style>
      <main className="page" style={{ gap: 26, paddingBottom: 40 }}>
        <div className="row" style={{ gap: 12 }}><PartnerMark org={o} size={52} /><div><b style={{ font: "800 22px var(--font-display), sans-serif" }}>{o.name}</b><p className="muted" style={{ margin: 0 }}>{SECTOR[o.sector]?.label}</p></div></div>
        <section className="stack" style={{ gap: 12 }}>
          <p className="label" style={{ color: "var(--partner)" }}>For {o.name} families</p>
          <h1 style={{ fontSize: 38, lineHeight: 1.1 }}>{o.brand?.app_name ? `Welcome to ${o.brand.app_name}` : "Your family's shared app, from us"}</h1>
          <p style={{ fontSize: 18, margin: 0 }}>{o.brand?.tagline ? `${o.brand.tagline}. ` : ""}We&apos;ve teamed up with Many Hands to give every family one shared place for {kids ? "pick-ups, plans and updates from us" : "visits, appointments and updates from us"}.</p>
        </section>
        <ul className="wl-points">{POINTS[kids ? "children" : "care"].map(([t, d]) => <li key={t}><b>{t}:</b> {d}</li>)}</ul>
        <div className="stack" style={{ gap: 10 }}>
          <Link href={cta} className="btn primary block" style={{ minHeight: 54, fontSize: 18 }}>{signupsOpen() ? "Set up your family" : "Join the waiting list"}</Link>
          <p className="note" style={{ margin: 0, textAlign: "center" }}>Your family&apos;s calendar, jobs, messages and documents stay private to your family. {o.name} can send you updates, but can&apos;t see inside your account.</p>
        </div>
      </main>
      <p className="powered" style={{ marginBottom: 32 }}><a href="https://joinmanyhands.com" target="_blank" rel="noopener">Powered by <b><span className="wm-many">many</span>hands</b></a> · Many hands make light work.</p>
    </>
  );
}
