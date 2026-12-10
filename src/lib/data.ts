import { cache } from "react";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Circle, Member, Role } from "@/lib/kin";

export const getUser = cache(async () => {
  const supabase = await createClient();
  // Checks the sign-in token's signature on this server (no trip to the sign-in server);
  // falls back to asking the sign-in server if the token can't be checked locally.
  const { data: c, error } = await supabase.auth.getClaims();
  if (!error && c?.claims?.sub) {
    const k = c.claims as { sub: string; email?: string; phone?: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown>; role?: string };
    const user = { id: k.sub, email: k.email, phone: k.phone, user_metadata: k.user_metadata || {}, app_metadata: k.app_metadata || {}, aud: "authenticated", role: k.role } as unknown as User;
    return { supabase, user };
  }
  if (error) {
    const { data } = await supabase.auth.getUser();
    return { supabase, user: data.user };
  }
  return { supabase, user: null as User | null };
});

/**
 * Loads a circle and the viewer's role in it. The database only returns the
 * circle if the viewer is an active member, so a changed URL shows "not found".
 */
export const getCircle = cache(async (circleId: string) => {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  if (!/^[0-9a-f-]{36}$/i.test(circleId)) notFound();
  const [{ data: circle }, { data: members }] = await Promise.all([
    supabase.from("care_circles").select("*, organisations(id, name, slug, brand, sector)").eq("id", circleId).maybeSingle(),
    supabase.from("memberships").select("*, profiles(display_name, phone)").eq("circle_id", circleId).order("created_at"),
  ]);
  if (!circle) notFound();
  const me = (members as Member[] | null)?.find((m) => m.user_id === user.id);
  if (!me || me.status !== "active") notFound();
  const list = (members || []) as Member[];
  const nameOf = (id: string | null | undefined) => {
    if (!id) return "Someone";
    if (id === user.id) return "You";
    return (list.find((m) => m.user_id === id)?.profiles?.display_name || "Someone").split(" ")[0];
  };
  return { supabase, user, circle: circle as Circle, role: me.role as Role, me, members: list, nameOf };
});

/**
 * Whether to show a family's partner branding (care home, nursery...). Real families always see it.
 * The shared demo shows plain Many Hands unless the visitor chose the partner (B2B) demo.
 */
export const partnerShown = cache(async (c: Pick<Circle, "org_id">) => {
  if (!c.org_id) return false;
  const { user } = await getUser();
  if (!user?.email?.endsWith("@kin-demo.example.com")) return true;
  return (await cookies()).get("demo_view")?.value === "b2b";
});
