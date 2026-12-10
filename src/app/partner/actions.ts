"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/data";

const back = (org: string, q: string) => redirect(`/partner?org=${encodeURIComponent(org)}&${q}#updates`);

/** A partner posts an update that every linked family sees. The database checks they're staff at that partner. */
export async function postUpdate(f: FormData) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  const org = String(f.get("org") || "");
  const kind = ["news", "event", "closure"].includes(String(f.get("kind"))) ? String(f.get("kind")) : "news";
  const title = String(f.get("title") || "").trim().slice(0, 120);
  const body = String(f.get("body") || "").trim().slice(0, 1000) || null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(f.get("date"))) ? String(f.get("date")) : null;
  const time = /^\d{2}:\d{2}$/.test(String(f.get("time"))) ? String(f.get("time")) : null;
  if (!title) back(org, "error=" + encodeURIComponent("Give the update a title."));
  if (kind !== "news" && !date) back(org, "error=" + encodeURIComponent("Events and closures need a date."));
  const { error } = await supabase.from("org_announcements").insert({ org_id: org, kind, title, body, event_date: date, event_time: date ? time : null, created_by: user.id });
  if (error) back(org, "error=" + encodeURIComponent("Couldn't send that update. Please try again."));
  revalidatePath("/partner");
  back(org, "notice=" + encodeURIComponent("Sent to every family"));
}

export async function deleteUpdate(f: FormData) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  const org = String(f.get("org") || "");
  await supabase.from("org_announcements").delete().eq("id", String(f.get("id"))).eq("org_id", org);
  revalidatePath("/partner");
  back(org, "notice=" + encodeURIComponent("Update removed"));
}
