export type Brand = { primary?: string; primary_dark?: string; soft?: string; soft_dark?: string; initials?: string; tagline?: string; app_name?: string; icon?: string; logo_name?: string; logo_sub?: string; font?: "serif" | "rounded" };
export type Org = {
  id: string; slug: string; name: string; sector: string; brand: Brand;
  model: "resell" | "licence"; revenue_share: number; licence_pence: number | null; setup_fee_pence: number | null;
  demo_sample?: DemoSample | null;
};
export type Announcement = { id: string; org_id: string; kind: "news" | "event" | "closure"; title: string; body: string | null; event_date: string | null; event_time: string | null; created_at: string };
export type DemoSample = {
  families: { name: string; ref: string; people: number; active_days_ago: number; plan: "Free" | "Family" | "Premium"; joined_days_ago: number }[];
  weekly: number[];          // families active in each of the last 8 weeks, oldest first
  jobs_month: number;        // jobs shared across families this month
  extra_people: number;
};

export const SECTOR: Record<string, { label: string; families: string; ref: string }> = {
  care_home: { label: "Care home", families: "Residents' families", ref: "Room" },
  retirement: { label: "Retirement village", families: "Residents' families", ref: "Apartment" },
  nursery: { label: "Nursery", families: "Families", ref: "Room" },
  school: { label: "School", families: "Families", ref: "Class" },
  gp: { label: "GP surgery", families: "Patients' families", ref: "" },
  other: { label: "Partner", families: "Families", ref: "" },
};

const HEX = /^#[0-9a-f]{6}$/i;
const col = (c: string | undefined, d: string) => (c && HEX.test(c) ? c : d);
/** CSS that swaps the app's accent colours for the partner's (light and dark). Colours are checked, so nothing else can be injected. */
export function brandCss(b: Brand) {
  const p = col(b.primary, "#2B6A55"), s = col(b.soft, "#DCEBE3"), pd = col(b.primary_dark, "#7BC6A7"), sd = col(b.soft_dark, "#1B3228");
  return `:root{--accent:${p};--accent-soft:${s};--partner:${p};--partner-soft:${s}}@media (prefers-color-scheme: dark){:root{--accent:${pd};--accent-soft:${sd};--partner:${pd};--partner-soft:${sd}}}`;
}
export const initials = (o: Pick<Org, "name" | "brand">) => (o.brand?.initials || o.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2)).toUpperCase();
export const money = (pence: number) => `£${(pence / 100).toLocaleString("en-GB", { minimumFractionDigits: pence % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const PLAN_PENCE = { Free: 0, Family: 499, Premium: 799 } as const;
