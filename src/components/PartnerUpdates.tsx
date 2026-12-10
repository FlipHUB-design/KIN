import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Announcement } from "@/lib/partners";
import { today } from "@/lib/kin";

const dayLabel = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const KIND_LABEL = { news: "News", event: "Event", closure: "Closure" } as const;

export function UpdateRow({ a }: { a: Announcement }) {
  return (
    <div className="item">
      <span className={`ukind uk-${a.kind}`}>{KIND_LABEL[a.kind]}</span>
      <span className="main"><span className="t">{a.title}</span>
        <span className="s">{a.event_date ? `${dayLabel(a.event_date)}${a.event_time ? ` · ${a.event_time.slice(0, 5)}` : ""}` : new Date(a.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}{a.body ? ` · ${a.body}` : ""}</span>
      </span>
    </div>
  );
}

/** The latest from the family's partner (care home, nursery...), shown on the family's home page. */
export default async function PartnerUpdates({ supabase, orgId, base }: { supabase: SupabaseClient; orgId: string; base: string }) {
  const t = today();
  const [{ data }, { data: org }] = await Promise.all([
    supabase.from("org_announcements").select("*").eq("org_id", orgId).order("created_at", { ascending: false }).limit(12),
    supabase.from("organisations").select("name").eq("id", orgId).maybeSingle(),
  ]);
  const orgName = (org as { name: string } | null)?.name || "your partner";
  const list = ((data || []) as Announcement[]).filter((a) => !a.event_date || a.event_date >= t);
  // Upcoming events and closures first (soonest first), then the latest news
  const dated = list.filter((a) => a.event_date).sort((x, y) => x.event_date!.localeCompare(y.event_date!));
  const show = [...dated, ...list.filter((a) => !a.event_date)].slice(0, 3);
  if (!show.length) return null;
  return (
    <section className="stack" style={{ gap: 8 }}>
      <div className="row between"><h2>From {orgName}</h2><Link href={`${base}/updates`} className="link">All updates</Link></div>
      <div className="card list partner-card">{show.map((a) => <UpdateRow key={a.id} a={a} />)}</div>
    </section>
  );
}
