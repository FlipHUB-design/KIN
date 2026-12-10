import { initials, type Org } from "@/lib/partners";

/** Built-in logo symbols partners can choose from (drawn here, so nothing from outside is ever rendered as code). */
const ICONS: Record<string, React.ReactNode> = {
  willow: (
    <g>
      <path d="M29 36h6l1 18c2 1 4 2 5 3H23c1-1 3-2 5-3z" fill="currentColor" />
      <path d="M9 45C8 24 18 9 32 9s24 15 23 36l-3-6-2 9-3-9-3 10-3-9-3 10-3-10-3 10-3-10-3 9-3-9-2 9z" fill="currentColor" />
      <path d="M20 17c-3 7-4 16-3 25M27 13c-2 9-2 19-1 29M37 13c2 9 2 19 1 29M44 17c3 7 4 16 3 25" stroke="var(--pm-bg, #000)" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity=".9" />
    </g>
  ),
  acorn: (
    <g>
      <path d="M32 6c1 3 1 5 0 8" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <path d="M38 9c5-3 11-1 13 3-5 2-10 1-13-3z" fill="currentColor" opacity=".85" />
      <path d="M12 27c0-8 9-13 20-13s20 5 20 13c0 2-2 3-4 3H16c-2 0-4-1-4-3z" fill="currentColor" />
      <path d="M17 32h30c0 15-6 25-15 27-9-2-15-12-15-27z" fill="currentColor" opacity=".55" />
      <path d="M20 21l6 7M28 18l7 9M37 18l6 8M17 26l26-9" stroke="var(--pm-bg, #fff)" strokeWidth="1.6" opacity=".55" fill="none" />
    </g>
  ),
  leaf: <path d="M14 50C14 26 30 12 52 12c0 24-14 40-38 38zm0 0l20-20" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />,
  house: <path d="M10 30L32 12l22 18M17 26v26h30V26M27 52V38h10v14" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />,
  heart: <path d="M32 54S10 40 10 25a11 11 0 0 1 22-4 11 11 0 0 1 22 4c0 15-22 29-22 29z" fill="currentColor" />,
  sun: <g stroke="currentColor" strokeWidth="4" strokeLinecap="round" fill="none"><circle cx="32" cy="32" r="10" /><path d="M32 8v6M32 50v6M8 32h6M50 32h6M15 15l4 4M45 45l4 4M15 49l4-4M45 19l4-4" /></g>,
};

/** A partner's logo symbol in their colour: one of the built-in symbols, or their initials. */
export default function PartnerMark({ org, size = 40 }: { org: Pick<Org, "name" | "brand">; size?: number }) {
  const icon = org.brand?.icon && ICONS[org.brand.icon];
  return (
    <span className="pmark" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.4, borderRadius: size * 0.28 }}>
      {icon ? <svg viewBox="0 0 64 64" width={size * 0.78} height={size * 0.78}>{icon}</svg> : initials(org)}
    </span>
  );
}

/** The partner's full logo: symbol plus name, set in their chosen style. */
export function PartnerLogo({ org, size = 36 }: { org: Pick<Org, "name" | "brand">; size?: number }) {
  const b = org.brand || {};
  const serif = b.font === "serif";
  return (
    <span className="plogo">
      <PartnerMark org={org} size={size} />
      <span className="plogo-text">
        <span className={`plogo-name${serif ? " serif" : ""}`} style={{ fontSize: size * 0.56 }}>{b.logo_name || org.name}</span>
        {b.logo_sub && <span className="plogo-sub" style={{ fontSize: Math.max(9, size * 0.27) }}>{b.logo_sub}</span>}
      </span>
    </span>
  );
}
