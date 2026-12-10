import { initials, type Org } from "@/lib/partners";

/** A partner's logo: their initials in their colour (until they upload a logo). */
export default function PartnerMark({ org, size = 40 }: { org: Pick<Org, "name" | "brand">; size?: number }) {
  return (
    <span className="pmark" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.4, borderRadius: size * 0.28 }}>{initials(org)}</span>
  );
}
