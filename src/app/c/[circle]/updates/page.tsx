import { getCircle } from "@/lib/data";
import { Header } from "@/components/ui";
import PartnerMark from "@/components/PartnerMark";
import { UpdateRow } from "@/components/PartnerUpdates";
import { today } from "@/lib/kin";
import { SECTOR, type Announcement, type Org } from "@/lib/partners";

export default async function Updates({ params }: { params: Promise<{ circle: string }> }) {
  const { circle: id } = await params;
  const { supabase, circle, me } = await getCircle(id);
  const initial = (me?.profiles?.display_name || "?")[0];
  if (!circle.org_id) return <main className="page"><Header title="Updates" initial={initial} back={{ href: `/c/${id}/more`, label: "More" }} /><div className="card"><p className="empty">Your family isn&apos;t linked to a care home, nursery or school.</p></div></main>;
  const [{ data: org }, { data }] = await Promise.all([
    supabase.from("organisations").select("id, name, brand, sector").eq("id", circle.org_id).maybeSingle(),
    supabase.from("org_announcements").select("*").eq("org_id", circle.org_id).order("created_at", { ascending: false }).limit(50),
  ]);
  const o = org as Pick<Org, "id" | "name" | "brand" | "sector"> | null;
  const t = today();
  const list = (data || []) as Announcement[];
  const coming = list.filter((a) => a.event_date && a.event_date >= t).sort((a, b) => a.event_date!.localeCompare(b.event_date!));
  const news = list.filter((a) => !a.event_date);
  const past = list.filter((a) => a.event_date && a.event_date < t);
  return (
    <main className="page">
      <Header title={`${o?.name || "Partner"} updates`} sub={o ? `${SECTOR[o.sector]?.label || "Partner"}${circle.org_ref ? ` · ${circle.org_ref}` : ""}` : undefined} initial={initial} back={{ href: `/c/${id}/more`, label: "More" }} />
      {o && <div className="row" style={{ gap: 12 }}><PartnerMark org={o} size={48} /><p className="small" style={{ margin: 0 }}>{o.brand?.tagline || `News, events and closures from ${o.name}.`}</p></div>}
      <section className="stack" style={{ gap: 8 }}><h2 className="label">Coming up</h2>{coming.length ? <div className="card list">{coming.map((a) => <UpdateRow key={a.id} a={a} />)}</div> : <div className="card"><p className="empty">Nothing coming up.</p></div>}</section>
      {!!news.length && <section className="stack" style={{ gap: 8 }}><h2 className="label">News</h2><div className="card list">{news.map((a) => <UpdateRow key={a.id} a={a} />)}</div></section>}
      {!!past.length && <section className="stack" style={{ gap: 8 }}><h2 className="label">Earlier</h2><div className="card list">{past.slice(0, 10).map((a) => <UpdateRow key={a.id} a={a} />)}</div></section>}
      <p className="note">{o?.name} can post updates here, but can&apos;t see inside your family&apos;s Many Hands: your calendar, jobs, messages, money and documents stay private to your family.</p>
    </main>
  );
}
