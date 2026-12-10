import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { site } from "@/lib/notify";
import { addDays, today } from "@/lib/kin";
import PartnerMark from "@/components/PartnerMark";
import CopyLink from "@/app/waitlist/CopyLink";
import { KIND_LABEL } from "@/components/PartnerUpdates";
import { PLAN_PENCE, SECTOR, brandCss, money, type Announcement, type Org } from "@/lib/partners";
import { deleteUpdate, postUpdate } from "./actions";

export const dynamic = "force-dynamic";
type Fam = { name: string; ref: string; people: number; activeDaysAgo: number | null; plan: "Free" | "Family" | "Premium" | "Included"; joinedDaysAgo: number };
const ago = (d: number | null) => d === null ? "Not yet" : d === 0 ? "Today" : d === 1 ? "Yesterday" : d < 7 ? `${d} days ago` : d < 14 ? "Last week" : `${Math.floor(d / 7)} weeks ago`;
const dayLabel = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default async function PartnerDashboard({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { supabase, user } = await getUser();
  if (!user) redirect("/login?next=/partner");
  const { data: mine } = await supabase.from("org_members").select("org_id, role").eq("user_id", user.id);
  const ids = (mine || []).map((m) => m.org_id as string);
  const demo = !!user.email?.endsWith("@kin-demo.example.com");
  if (!ids.length) {
    return <main className="page"><h1>Partner dashboard</h1><div className="card pad"><p style={{ margin: 0 }}>Your account isn&apos;t set up as a partner yet. If you run a care home, retirement village, nursery or school and want Many Hands for your families, <a href="mailto:hello@joinmanyhands.com" className="link">get in touch</a>.</p></div></main>;
  }
  const orgId = sp.org && ids.includes(sp.org) ? sp.org : ids[0];
  const admin = createAdminClient();
  const [{ data: orgRow }, { data: ann }] = await Promise.all([
    supabase.from("organisations").select("*").eq("id", orgId).maybeSingle(),
    supabase.from("org_announcements").select("*").eq("org_id", orgId).order("created_at", { ascending: false }).limit(20),
  ]);
  const org = orgRow as Org;
  const sector = SECTOR[org.sector] || SECTOR.other;
  const t = today();
  const dayDiff = (iso: string | null) => iso ? Math.max(0, Math.round((Date.parse(t + "T12:00:00Z") - Date.parse(iso.slice(0, 10) + "T12:00:00Z")) / 864e5)) : null;

  // Counts only, worked out on the server: partners never read inside a family's circle
  const fams: Fam[] = [];
  let people = 0, jobs = 0;
  if (admin) {
    const { data: circles } = await admin.from("care_circles").select("id, person_name, preferred_name, kind, org_ref, created_at").eq("org_id", orgId);
    const cids = (circles || []).map((c) => c.id as string);
    if (cids.length) {
      const monthStart = t.slice(0, 8) + "01";
      const [{ data: mem }, { count }] = await Promise.all([
        admin.from("memberships").select("circle_id, last_active_at").in("circle_id", cids).eq("status", "active"),
        admin.from("tasks").select("id", { count: "exact", head: true }).in("circle_id", cids).gte("created_at", monthStart),
      ]);
      jobs += count || 0;
      for (const c of circles || []) {
        const ms = (mem || []).filter((m) => m.circle_id === c.id);
        people += ms.length;
        const last = ms.map((m) => m.last_active_at as string | null).filter(Boolean).sort().pop() || null;
        const surname = (c.person_name as string).split(" ").pop();
        fams.push({ name: c.kind === "children" ? c.person_name : `The ${surname} family`, ref: c.org_ref || "", people: ms.length, activeDaysAgo: dayDiff(last), plan: org.model === "licence" ? "Included" : "Family", joinedDaysAgo: dayDiff(c.created_at) ?? 0 });
      }
    }
  }
  const s = org.demo_sample;
  if (s) {
    for (const f of s.families) people += f.people;
    for (const f of s.families) fams.push({ name: f.name, ref: f.ref, people: f.people, activeDaysAgo: f.active_days_ago, plan: org.model === "licence" ? "Included" : f.plan, joinedDaysAgo: f.joined_days_ago });
    people += s.extra_people; jobs += s.jobs_month;
  }
  fams.sort((a, b) => (a.activeDaysAgo ?? 99) - (b.activeDaysAgo ?? 99));
  const active = fams.filter((f) => f.activeDaysAgo !== null && f.activeDaysAgo < 7).length;
  const weekly = s?.weekly?.length ? [...s.weekly.slice(0, -1), active] : [active];
  const maxW = Math.max(1, ...weekly);
  const paying = fams.filter((f) => f.plan === "Family" || f.plan === "Premium");
  const subs = paying.reduce((n, f) => n + PLAN_PENCE[f.plan as "Family" | "Premium"], 0);
  const share = Math.round(subs * org.revenue_share / 100);
  const licence = (org.licence_pence || 0) * fams.length;
  const joinUrl = `${site()}/join/${org.slug}`;
  const list = (ann || []) as Announcement[];
  const kpi = (n: string | number, l: string, sub?: string) => <div className="card pad pk"><b>{n}</b><span>{l}</span>{sub && <small>{sub}</small>}</div>;

  return (
    <>
      <style>{brandCss(org.brand || {})}</style>
      {demo && (
        <div style={{ background: "var(--ink)", color: "var(--bg)", fontSize: 14, padding: "8px 16px", display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
          <span>Demo: you&apos;re a manager at {org.name}. Everything here is made up.</span>
          <Link href="/demo" style={{ color: "inherit", fontWeight: 700 }}>Switch person</Link>
        </div>
      )}
      <div className="pband"><PartnerMark org={org} size={34} /><span className="pname">{org.brand?.app_name || org.name}</span><span className="pby">Partner dashboard</span></div>
      <main className="page partner-page">
        <div className="stack" style={{ gap: 4 }}>
          <p className="label" style={{ color: "var(--partner)" }}>{sector.label}</p>
          <h1>{org.name}</h1>
          <p className="muted" style={{ margin: 0 }}>{org.brand?.tagline || "Many Hands for your families"}</p>
        </div>
        {sp.notice && <p className="ok" role="status">{sp.notice}</p>}
        {sp.error && <p className="error" role="alert">{sp.error}</p>}

        <div className="pkpis">
          {kpi(fams.length, "Families connected", `${fams.filter((f) => f.joinedDaysAgo <= 30).length} joined this month`)}
          {kpi(people, "People helping", `about ${fams.length ? (people / fams.length).toFixed(1) : 0} per family`)}
          {kpi(`${fams.length ? Math.round((active / fams.length) * 100) : 0}%`, "Active this week", `${active} families`)}
          {kpi(jobs, "Jobs shared this month", "lifts, visits, errands")}
        </div>

        <section className="card pad stack" style={{ gap: 10 }}>
          <h2 style={{ margin: 0 }}>Families active each week</h2>
          <div className="pbars" role="img" aria-label={`Families active each week, last ${weekly.length} weeks: ${weekly.join(", ")}`}>
            {weekly.map((n, i) => <div key={i} className="pbar"><span style={{ height: `${(n / maxW) * 100}%` }} /><small>{i === weekly.length - 1 ? "This wk" : `${addDays(t, -7 * (weekly.length - 1 - i)).slice(8, 10)}/${addDays(t, -7 * (weekly.length - 1 - i)).slice(5, 7)}`}</small></div>)}
          </div>
        </section>

        <section id="updates" className="stack" style={{ gap: 10 }}>
          <h2>Send an update to every family</h2>
          <form action={postUpdate} className="card pad form">
            <input type="hidden" name="org" value={org.id} />
            <fieldset className="seg"><legend className="sr-only">Type</legend>
              {(["news", "event", "closure"] as const).map((k, i) => <label key={k}><input type="radio" name="kind" value={k} defaultChecked={i === 0} /><span>{KIND_LABEL[k]}</span></label>)}
            </fieldset>
            <label className="fl">Title<input name="title" required maxLength={120} placeholder={org.sector === "nursery" ? "e.g. Nativity on Friday at 10:30" : "e.g. Carol concert in the lounge"} /></label>
            <div className="row" style={{ gap: 10 }}>
              <label className="fl" style={{ flex: 1 }}>Date <span className="muted">(events and closures)</span><input type="date" name="date" min={t} /></label>
              <label className="fl" style={{ width: 130 }}>Time<input type="time" name="time" /></label>
            </div>
            <label className="fl">Details <span className="muted">(optional)</span><textarea name="body" rows={2} maxLength={1000} /></label>
            <button className="btn primary block">Send to {fams.length} families</button>
            <p className="note" style={{ margin: 0 }}>It appears on each family&apos;s home page in Many Hands, with your name and logo.</p>
          </form>
          <div className="card list">
            {list.length ? list.map((a) => (
              <div key={a.id} className="item">
                <span className={`ukind uk-${a.kind}`}>{KIND_LABEL[a.kind]}</span>
                <span className="main"><span className="t">{a.title}</span><span className="s">{a.event_date ? `${dayLabel(a.event_date)}${a.event_time ? ` · ${a.event_time.slice(0, 5)}` : ""}` : `Posted ${ago(dayDiff(a.created_at))?.toLowerCase()}`}{a.body ? ` · ${a.body}` : ""}</span></span>
                <form action={deleteUpdate}><input type="hidden" name="org" value={org.id} /><input type="hidden" name="id" value={a.id} /><button className="btn sm" aria-label={`Remove ${a.title}`}>Remove</button></form>
              </div>
            )) : <p className="empty">No updates yet.</p>}
          </div>
        </section>

        <section className="stack" style={{ gap: 10 }}>
          <h2>{sector.families}</h2>
          <div className="card list">
            {fams.map((f, i) => (
              <div key={i} className="item">
                <span className="avatar" aria-hidden="true">{f.name.replace(/^The /, "")[0]}</span>
                <span className="main"><span className="t">{f.name}{f.ref && <span className="muted"> · {f.ref}</span>}</span><span className="s">{f.people} {f.people === 1 ? "person" : "people"} · active {ago(f.activeDaysAgo).toLowerCase()}</span></span>
                <span className={`pplan pp-${f.plan.toLowerCase()}`}>{f.plan}</span>
              </div>
            ))}
          </div>
          <p className="note" style={{ margin: 0 }}>You can see who has joined and how active they are. You can&apos;t see inside a family&apos;s Many Hands: their calendar, jobs, messages, money and documents stay private to them.</p>
        </section>

        <section className="card pad stack" style={{ gap: 8 }}>
          <h2 style={{ margin: 0 }}>{org.model === "licence" ? "Your plan" : "Your earnings"}</h2>
          {org.model === "licence" ? (
            <>
              <div className="ad-row"><span>Families included</span><b>{fams.length}</b></div>
              <div className="ad-row"><span>Per family, per month</span><b>{money(org.licence_pence || 0)}</b></div>
              <div className="ad-row"><span>This month</span><b>{money(licence)}</b></div>
              <p className="note" style={{ margin: 0 }}>Families use Many Hands free, as part of your service.</p>
            </>
          ) : (
            <>
              <div className="ad-row"><span>Families on a paid plan</span><b>{paying.length} of {fams.length}</b></div>
              <div className="ad-row"><span>Their subscriptions this month</span><b>{money(subs)}</b></div>
              <div className="ad-row"><span>Your share ({org.revenue_share}%)</span><b style={{ color: "var(--partner)" }}>{money(share)}</b></div>
              <div className="ad-row"><span>Over a year, at this rate</span><b>{money(share * 12)}</b></div>
              <p className="note" style={{ margin: 0 }}>Paid to you automatically each month.</p>
            </>
          )}
        </section>

        <section className="card pad stack" style={{ gap: 10 }}>
          <h2 style={{ margin: 0 }}>Invite families</h2>
          <p className="small" style={{ margin: 0 }}>Share this link in your newsletter, welcome pack or on a poster. Families who join through it are linked to {org.name} and see your branding.</p>
          <CopyLink url={joinUrl} />
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <Link href={`/join/${org.slug}`} className="btn">See your welcome page</Link>
            {demo && <Link href={org.sector === "nursery" ? "/demo/leah" : "/demo/sarah"} className="btn">See it as a family</Link>}
          </div>
        </section>
      </main>
      <p className="powered" style={{ marginBottom: 32 }}><a href="https://joinmanyhands.com" target="_blank" rel="noopener">Powered by <b><span className="wm-many">many</span>hands</b></a> · Many hands make light work.</p>
    </>
  );
}
