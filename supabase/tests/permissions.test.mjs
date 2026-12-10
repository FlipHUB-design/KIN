// Checks that the database permission rules keep each family's data private and each role in its lane.
// Runs against an in-memory Postgres (PGlite) with small stand-ins for Supabase's auth and storage.
// Run with: npm run test:db
import { PGlite } from "@electric-sql/pglite";
import fs from "fs";
const db = new PGlite();
const stub = `
create role anon nologin; create role authenticated nologin;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true),'')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name,'/') $$;
`;
await db.exec(stub);
try {
  for (const f of ["0001_kin_schema.sql", "0002_letters_playbooks_costs.sql", "0003_children_coparenting.sql"]) await db.exec(fs.readFileSync(new URL("../migrations/" + f, import.meta.url), "utf8"));
} catch (e) { console.log("MIGRATION ERROR:", e.message); process.exit(1); }
await db.exec(`grant usage on schema public, auth, storage to authenticated, anon;
grant all on all tables in schema public to authenticated; grant all on all sequences in schema public to authenticated;
grant all on storage.objects to authenticated; grant execute on all functions in schema auth to authenticated, anon;`);
// 0004 runs after the blanket grants above, as on Supabase where new tables get default grants first
await db.exec(`alter default privileges in schema public grant all on tables to authenticated;`);
await db.exec(fs.readFileSync(new URL("../migrations/0004_notifications.sql", import.meta.url), "utf8"));
await db.exec(fs.readFileSync(new URL("../migrations/0005_ai_usage.sql", import.meta.url), "utf8"));
try { await db.exec(fs.readFileSync(new URL("../migrations/0006_family_support.sql", import.meta.url), "utf8")); } catch (e) { console.log("MIGRATION 0006 ERROR:", e.message); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL("../migrations/0007_appointment_questions_recordings.sql", import.meta.url), "utf8")); } catch (e) { console.log("MIGRATION 0007 ERROR:", e.message); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL("../migrations/0008_waitlist.sql", import.meta.url), "utf8")); } catch (e) { console.log("MIGRATION 0008 ERROR:", e.message); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL("../migrations/0009_helpful_things.sql", import.meta.url), "utf8")); } catch (e) { console.log("MIGRATION 0009 ERROR:", e.message); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL("../migrations/0010_marketing_consent.sql", import.meta.url), "utf8")); } catch (e) { console.log("MIGRATION 0010 ERROR:", e.message); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL("../migrations/0011_partners.sql", import.meta.url), "utf8")); } catch (e) { console.log("MIGRATION 0011 ERROR:", e.message); process.exit(1); }
const U = { sarah:'00000000-0000-0000-0000-00000000000a', anthony:'00000000-0000-0000-0000-00000000000b', helen:'00000000-0000-0000-0000-00000000000c', lucy:'00000000-0000-0000-0000-00000000000d', eve:'00000000-0000-0000-0000-00000000000e' };
for (const [n,id] of Object.entries(U)) await db.query(`insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3)`, [id, n+'@x.test', {display_name:n}]);
async function as(user, sql, params=[]) {
  await db.exec(`set role authenticated; select set_config('request.uid','${user}',false);`);
  try { return await db.query(sql, params); } finally { await db.exec(`reset role;`); }
}
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1};
const circle = (await as(U.sarah, `select create_circle('Margaret Hale','Mum','Daughter') as id`)).rows[0].id;
// invitations
const inv = async (role, rel) => (await as(U.sarah, `insert into invitations (circle_id,name,role,relationship,invited_by) values ($1,'x',$2,$3,$4) returning token`, [circle, role, rel, U.sarah])).rows[0].token;
await as(U.anthony, `select accept_invitation($1)`, [await inv('family','Son')]);
await as(U.helen, `select accept_invitation($1)`, [await inv('helper','Cleaner')]);
await as(U.lucy, `select accept_invitation($1)`, [await inv('contributor','Granddaughter')]);
let reuse=false; try { await as(U.eve, `select accept_invitation((select token from invitations where name='x' limit 1))`); reuse=true } catch {}
ok(!reuse, "used invitation cannot be reused (and outsider can't read tokens)");
ok((await as(U.eve, `select * from care_circles`)).rows.length===0, "outsider sees no circles");
ok((await as(U.eve, `select * from memberships`)).rows.length===0, "outsider sees no memberships");
// tasks
await as(U.sarah, `insert into tasks (circle_id,title,created_by,private) values ($1,'Council letter',$2,true)`, [circle,U.sarah]);
await as(U.sarah, `insert into tasks (circle_id,title,created_by) values ($1,'Shopping',$2)`, [circle,U.sarah]);
await as(U.sarah, `insert into tasks (circle_id,title,created_by,assignee,status,due_date,recurrence) values ($1,'Cleaning',$2,$3,'accepted','2026-10-02','weekly')`, [circle,U.sarah,U.helen]);
ok((await as(U.anthony, `select * from tasks`)).rows.length===3, "family sees all 3 tasks");
ok((await as(U.lucy, `select title from tasks`)).rows.map(r=>r.title).sort().join()==='Shopping', "contributor sees only shared open task");
ok((await as(U.helen, `select title from tasks`)).rows.map(r=>r.title).join()==='Cleaning', "helper sees only own task");
ok((await as(U.eve, `select * from tasks`)).rows.length===0, "outsider sees no tasks");
const upd = await as(U.helen, `update tasks set title='hacked' where title='Shopping' returning id`);
ok(upd.rows.length===0, "helper cannot edit others' tasks");
let lucyPriv=true; try { await as(U.lucy, `insert into tasks (circle_id,title,created_by,private) values ($1,'x',$2,true)`, [circle,U.lucy]) } catch { lucyPriv=false }
ok(!lucyPriv, "contributor cannot create private tasks");
const helenTask = (await as(U.helen, `select id from tasks`)).rows[0].id;
await as(U.helen, `select complete_task($1)`, [helenTask]);
ok((await as(U.helen, `select due_date::text from tasks where status='accepted'`)).rows[0]?.due_date==='2026-10-09', "completing a weekly task creates next week's");
const shop = (await as(U.sarah, `select id from tasks where title='Shopping'`)).rows[0].id;
let hclaim=true; try { await as(U.helen, `select claim_task($1)`, [shop]) } catch { hclaim=false }
ok(!hclaim, "helper cannot claim family tasks");
await as(U.lucy, `select claim_task($1)`, [shop]);
let aclaim=true; try { await as(U.anthony, `select claim_task($1)`, [shop]) } catch { aclaim=false }
ok(!aclaim, "can't claim a task someone else has taken");
// appointments / person details
await as(U.sarah, `insert into appointments (circle_id,title,date,created_by,notes) values ($1,'Hospital','2026-10-01',$2,'n')`, [circle,U.sarah]);
ok((await as(U.helen, `select * from appointments`)).rows.length===0, "helper cannot see appointments");
ok((await as(U.lucy, `select * from appointments`)).rows.length===1, "contributor sees appointments");
ok((await as(U.helen, `select * from person_profiles`)).rows.length===0, "helper cannot see personal profile");
ok((await as(U.lucy, `select * from emergency_info`)).rows.length===0, "contributor cannot see emergency medical info");
ok((await as(U.helen, `select * from visit_info`)).rows.length===1, "helper sees address and access info");
ok((await as(U.helen, `select * from activity`)).rows.every(r=>r.actor===U.helen), "helper sees only own activity");
// membership changes
const r1 = await as(U.anthony, `update memberships set role='admin' where user_id=$1 returning *`, [U.anthony]);
ok(r1.rows.length===0, "family member cannot promote themselves");
await as(U.sarah, `update memberships set status='paused' where user_id=$1 and circle_id=$2`, [U.anthony, circle]);
ok((await as(U.anthony, `select * from tasks`)).rows.length===0, "paused member loses access");
// documents
await as(U.sarah, `insert into documents (circle_id,name,storage_path,access,uploaded_by) values ($1,'LPA',$2,'admins',$3)`, [circle, circle+'/a.pdf', U.sarah]);
await db.exec(`insert into storage.objects (bucket_id,name) values ('documents','${circle}/a.pdf')`);
await as(U.sarah, `update memberships set status='active' where user_id=$1`, [U.anthony]);
ok((await as(U.anthony, `select * from documents`)).rows.length===0, "family cannot see admin-only document");
ok((await as(U.anthony, `select * from storage.objects`)).rows.length===0, "family cannot download admin-only file");
ok((await as(U.sarah, `select * from storage.objects`)).rows.length===1, "admin can read the file");
let up=true; try { await as(U.helen, `insert into storage.objects (bucket_id,name) values ('documents',$1)`, [circle+'/evil.pdf']) } catch { up=false }
ok(!up, "helper cannot upload documents");
let logf=true; try { await as(U.eve, `select log_activity($1,'x',null)`, [circle]) } catch { logf=false }
ok(!logf, "log_activity can't be called directly");

// shared costs and letters
await as(U.sarah, `insert into expenses (circle_id,description,amount_pence,paid_by,split_between,created_by) values ($1,'Shopping',6400,$2,$3,$2)`, [circle, U.sarah, [U.sarah, U.anthony]]);
ok((await as(U.anthony, `select * from expenses`)).rows.length===1, "family sees shared costs");
ok((await as(U.lucy, `select * from expenses`)).rows.length===0, "contributor cannot see shared costs");
ok((await as(U.helen, `select * from expenses`)).rows.length===0, "helper cannot see shared costs");
let outsiderSplit=true; try { await as(U.sarah, `insert into expenses (circle_id,description,amount_pence,paid_by,split_between,created_by) values ($1,'x',100,$2,$3,$2)`, [circle, U.sarah, [U.eve]]) } catch { outsiderSplit=false }
ok(!outsiderSplit, "can't split a cost with someone outside the family");
let lucyExp=true; try { await as(U.lucy, `insert into expenses (circle_id,description,amount_pence,paid_by,split_between,created_by) values ($1,'x',100,$2,$3,$2)`, [circle, U.lucy, [U.lucy]]) } catch { lucyExp=false }
ok(!lucyExp, "contributor cannot add shared costs");
await as(U.sarah, `insert into letter_scans (circle_id,result,created_by) values ($1,'{}',$2)`, [circle, U.sarah]);
ok((await as(U.helen, `select * from letter_scans`)).rows.length===0, "helper cannot see scanned letters");
ok((await as(U.anthony, `select * from letter_scans`)).rows.length===1, "family sees scanned letters");

// ---------------------------------------------------------------- children and co-parenting
const K = { leah:'00000000-0000-0000-0000-0000000000a1', dan:'00000000-0000-0000-0000-0000000000a2', ruby:'00000000-0000-0000-0000-0000000000a3', kelly:'00000000-0000-0000-0000-0000000000a4', jean:'00000000-0000-0000-0000-0000000000a5' };
for (const [n,id] of Object.entries(K)) await db.query(`insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3)`, [id, n+'@x.test', {display_name:n}]);
const fam = (await as(K.leah, `select create_circle('Ruby and Alfie','the children','Mum','children') as id`)).rows[0].id;
const kinv = async (role) => (await as(K.leah, `insert into invitations (circle_id,name,role,relationship,invited_by) values ($1,'x',$2,'x',$3) returning token`, [fam, role, K.leah])).rows[0].token;
await as(K.dan, `select accept_invitation($1)`, [await kinv('admin')]);
await as(K.ruby, `select accept_invitation($1)`, [await kinv('supported')]);
await as(K.kelly, `select accept_invitation($1)`, [await kinv('helper')]);
await as(K.jean, `select accept_invitation($1)`, [await kinv('contributor')]);
const [mum, dad] = (await as(K.leah, `insert into households (circle_id,name,colour) values ($1,'Mum''s','plum'),($1,'Dad''s','blue') returning id`, [fam])).rows.map(r=>r.id);
const ruby = (await as(K.leah, `insert into children (circle_id,first_name,user_id) values ($1,'Ruby',$2) returning id`, [fam, K.ruby])).rows[0].id;
const alfie = (await as(K.leah, `insert into children (circle_id,first_name) values ($1,'Alfie') returning id`, [fam])).rows[0].id;
await as(K.leah, `insert into schedule_patterns (circle_id,anchor,days) values ($1,'2026-09-28',$2)`, [fam, [mum,mum,dad,dad,mum,mum,mum, mum,mum,dad,dad,dad,dad,dad]]);
const n1 = (await as(K.kelly, `select household_id from nights($1,'2026-09-30','2026-09-30')`, [fam])).rows[0]?.household_id;
ok(n1 === dad, "childminder can see where the children sleep (Wednesday at Dad's)");
ok((await as(K.kelly, `select * from children`)).rows.length===2, "childminder sees the children's details");
ok((await as(U.eve, `select * from nights($1,'2026-09-30','2026-10-02')`, [fam])).rows.length===0, "outsider can't see the schedule");
ok((await as(K.kelly, `select * from schedule_patterns`)).rows.length===0, "childminder can't read the parents' pattern settings");
const req = (await as(K.dan, `insert into schedule_changes (circle_id,start_date,end_date,household_id,reason,requested_by) values ($1,'2026-10-03','2026-10-04',$2,'Work trip',$3) returning id`, [fam, dad, K.dan])).rows[0].id;
ok((await as(K.kelly, `select * from schedule_changes`)).rows.length===0, "childminder can't read swap requests or their reasons");
ok((await as(K.ruby, `select * from schedule_changes`)).rows.length===0, "young person can't read swap requests");
let selfAccept=true; try { await as(K.dan, `select respond_schedule_change($1,true,null)`, [req]) } catch { selfAccept=false }
ok(!selfAccept, "a parent can't approve their own swap request");
let grandAccept=true; try { await as(K.jean, `select respond_schedule_change($1,true,null)`, [req]) } catch { grandAccept=false }
ok(!grandAccept, "grandparent can't answer swap requests");
await as(K.leah, `select respond_schedule_change($1,true,'Fine')`, [req]);
ok((await as(K.ruby, `select household_id from nights($1,'2026-10-03','2026-10-03')`, [fam])).rows[0].household_id===dad, "an agreed swap changes where the children sleep");
await as(K.leah, `insert into appointments (circle_id,title,date,created_by,private) values ($1,'Mediation session','2026-10-05',$2,true)`, [fam, K.leah]);
await as(K.leah, `insert into appointments (circle_id,title,date,created_by,child_ids,share_with_helpers) values ($1,'INSET day','2026-10-09',$2,$3,true)`, [fam, K.leah, [alfie]]);
await as(K.leah, `insert into appointments (circle_id,title,date,created_by) values ($1,'Parents evening','2026-10-12',$2)`, [fam, K.leah]);
ok((await as(K.ruby, `select title from appointments order by title`)).rows.map(r=>r.title).join()==='INSET day,Parents evening', "young person doesn't see parents-only appointments");
ok((await as(K.kelly, `select title from appointments`)).rows.map(r=>r.title).join()==='INSET day', "childminder sees only events shared with them");
await as(K.leah, `insert into tasks (circle_id,title,created_by,child_ids) values ($1,'Ruby: revise for test',$2,$3)`, [fam, K.leah, [ruby]]);
await as(K.leah, `insert into tasks (circle_id,title,created_by,child_ids) values ($1,'Alfie: trip form',$2,$3)`, [fam, K.leah, [alfie]]);
await as(K.leah, `insert into tasks (circle_id,title,created_by,private,child_ids) values ($1,'Ruby: secret birthday present',$2,true,$3)`, [fam, K.leah, [ruby]]);
ok((await as(K.ruby, `select title from tasks`)).rows.map(r=>r.title).join()==='Ruby: revise for test', "young person sees only their own non-private tasks");
ok((await as(K.ruby, `select * from documents`)).rows.length===0 && (await as(K.ruby, `select * from activity where actor <> $1`, [K.ruby])).rows.length===0, "young person can't see documents or the family timeline");
await as(K.leah, `insert into expenses (circle_id,description,amount_pence,paid_by,split_between,created_by,status) values ($1,'School shoes',4500,$2,$3,$2,'pending')`, [fam, K.leah, [K.leah, K.dan]]);
const exp = (await as(K.dan, `select id from expenses`)).rows[0].id;
ok((await as(K.ruby, `select * from expenses`)).rows.length===0, "young person can't see money");
let selfApprove=true; try { await as(K.leah, `select respond_expense($1,true,null)`, [exp]) } catch { selfApprove=false }
ok(!selfApprove, "you can't approve your own cost");
await as(K.dan, `select respond_expense($1,true,null)`, [exp]);
ok((await as(K.leah, `select status from expenses`)).rows[0].status==='approved', "the other parent can approve a cost");
await as(K.dan, `insert into agreements (circle_id,title,proposed_by,share) values ($1,'Bedtime 8pm on school nights',$2,true)`, [fam, K.dan]);
await as(K.dan, `insert into agreements (circle_id,title,proposed_by,share) values ($1,'Phone until 9pm',$2,true)`, [fam, K.dan]);
const ag = (await as(K.leah, `select id from agreements where title like 'Bedtime%'`)).rows[0].id;
await as(K.leah, `select respond_agreement($1,true,null)`, [ag]);
ok((await as(K.kelly, `select title from agreements`)).rows.map(r=>r.title).join()==='Bedtime 8pm on school nights', "childminder sees only agreed, shared rules");
let kellyItem=true; try { await as(K.kelly, `insert into child_items (circle_id,name) values ($1,'x')`, [fam]) } catch { kellyItem=false }
ok(!kellyItem, "childminder can't change family records");
const careStill = (await as(U.helen, `select title from tasks`)).rows;
ok(careStill.length>0 && careStill.every(r=>r.title==='Cleaning'), "care circle permissions unchanged by children's update");

// ---------------------------------------------------------------- family support (0006)
const hosp = (await as(U.sarah, `select id from appointments where title='Hospital'`)).rows[0].id;
await as(U.anthony, `insert into discussions (circle_id,subject_type,subject_id,author,body,kind) values ($1,'appointment',$2,$3,'Consultant said review in 6 weeks','outcome')`, [circle, hosp, U.anthony]);
ok((await as(U.lucy, `select * from discussions`)).rows.length===1, "contributor can read an appointment's notes");
ok((await as(U.helen, `select * from discussions`)).rows.length===0, "helper can't read appointment notes");
let helperNote=true; try { await as(U.helen, `insert into discussions (circle_id,subject_type,subject_id,author,body) values ($1,'appointment',$2,$3,'x')`, [circle, hosp, U.helen]) } catch { helperNote=false }
ok(!helperNote, "helper can't add to appointment threads");
let fakeAuthor=true; try { await as(U.lucy, `insert into discussions (circle_id,subject_type,subject_id,author,body) values ($1,'appointment',$2,$3,'x')`, [circle, hosp, U.sarah]) } catch { fakeAuthor=false }
ok(!fakeAuthor, "nobody can post as someone else");
ok((await as(U.eve, `select * from discussions`)).rows.length===0, "outsider sees no threads");
await as(U.sarah, `insert into medications (circle_id,name,repeat_days,next_order) values ($1,'Amlodipine',28,'2026-10-20')`, [circle]);
ok((await as(U.anthony, `select * from medications`)).rows.length===1, "family can see the medication list");
ok((await as(U.lucy, `select * from medications`)).rows.length===0 && (await as(U.helen, `select * from medications`)).rows.length===0, "contributors and helpers can't see medications");
let lucyMed=true; try { await as(U.lucy, `insert into medications (circle_id,name) values ($1,'x')`, [circle]) } catch { lucyMed=false }
ok(!lucyMed, "contributor can't change medications");
await as(U.helen, `insert into wellbeing_entries (circle_id,user_id,mood) values ($1,$2,'good')`, [circle, U.helen]);
ok((await as(U.sarah, `select * from wellbeing_entries`)).rows.length===1 && (await as(U.helen, `select * from wellbeing_entries`)).rows.length===0, "wellbeing answers are for the family only");
await as(K.leah, `insert into child_screens (circle_id,child_id) values ($1,$2)`, [fam, alfie]);
ok((await as(K.kelly, `select * from child_screens`)).rows.length===0 && (await as(K.ruby, `select * from child_screens`)).rows.length===0, "only parents can see tablet links");
await as(K.leah, `insert into inbound_addresses (circle_id) values ($1)`, [fam]);
ok((await as(K.jean, `select * from inbound_addresses`)).rows.length===0, "only parents can see the school email address");
const chg = (await as(K.dan, `select id from schedule_changes limit 1`)).rows[0].id;
await as(K.leah, `insert into discussions (circle_id,subject_type,subject_id,author,body) values ($1,'change',$2,$3,'Fine by me')`, [fam, chg, K.leah]);
ok((await as(K.jean, `select * from discussions where subject_type='change'`)).rows.length===0, "grandparent can't read swap discussions");
// calendar feeds
await as(U.sarah, `insert into calendar_feeds (user_id) values ($1)`, [U.sarah]);
await as(U.helen, `insert into calendar_feeds (user_id) values ($1)`, [U.helen]);
await as(K.jean, `insert into calendar_feeds (user_id) values ($1)`, [K.jean]);
ok((await as(U.helen, `select * from calendar_feeds`)).rows.length===1, "people see only their own calendar link");
const tok = async (u) => (await db.query(`select token from calendar_feeds where user_id=$1`, [u])).rows[0].token;
let anonFeed=true; try { await as(U.eve, `select * from calendar_feed($1)`, [await tok(U.sarah)]) } catch { anonFeed=false }
ok(!anonFeed, "the feed function can't be called from the app directly");
// the feed covers the last 30 days onwards, so keep these fixtures current whenever the tests run
await db.exec(`update appointments set date = current_date + 1 where title in ('Hospital','Parents evening','Mediation session'); update tasks set due_date = current_date + 1 where title = 'Cleaning'`);
const feed = async (u) => (await db.query(`select kind, title from calendar_feed($1)`, [await tok(u)])).rows;
ok((await feed(U.sarah)).some(r=>r.title==='Hospital'), "administrator's calendar shows appointments");
ok(!(await feed(U.helen)).some(r=>r.kind==='appointment'), "a helper's calendar shows no appointments");
ok((await feed(U.helen)).some(r=>r.title==='Cleaning'), "a helper's calendar shows their own jobs");
const jeanFeed = (await feed(K.jean)).map(r=>r.title);
ok(jeanFeed.includes('Parents evening') && !jeanFeed.includes('Mediation session'), "grandparent's calendar leaves out parents-only events");
ok((await db.query(`select * from calendar_feed('nope')`)).rows.length===0, "an unknown calendar link shows nothing");

// ---------------------------------------------------------------- appointment questions and recordings (0007)
await as(U.lucy, `insert into appointment_questions (circle_id,appointment_id,body,added_by) values ($1,$2,'Is the new tablet helping?',$3)`, [circle, hosp, U.lucy]);
ok((await as(U.anthony, `select * from appointment_questions`)).rows.length===1, "family can read questions a contributor added");
ok((await as(U.helen, `select * from appointment_questions`)).rows.length===0, "helper can't read appointment questions");
let helperQ=true; try { await as(U.helen, `insert into appointment_questions (circle_id,appointment_id,body,added_by) values ($1,$2,'x',$3)`, [circle, hosp, U.helen]) } catch { helperQ=false }
ok(!helperQ, "helper can't add questions");
const ticked = await as(U.anthony, `update appointment_questions set asked=true, answer='Yes, keep going' returning id`);
ok(ticked.rows.length===1, "whoever goes can tick off a question and write the answer");
ok((await as(U.eve, `update appointment_questions set asked=false returning id`)).rows.length===0, "outsider can't change questions");
await as(U.anthony, `insert into appointment_recordings (circle_id,appointment_id,storage_path,consent_confirmed,recorded_by) values ($1,$2,$3,true,$4)`, [circle, hosp, circle+'/rec1.webm', U.anthony]);
await db.exec(`insert into storage.objects (bucket_id,name) values ('recordings','${circle}/rec1.webm')`);
ok((await as(U.sarah, `select * from appointment_recordings`)).rows.length===1, "administrator can see a recording");
ok((await as(U.lucy, `select * from appointment_recordings`)).rows.length===0 && (await as(U.helen, `select * from appointment_recordings`)).rows.length===0, "contributors and helpers can't see recordings");
ok((await as(U.lucy, `select * from storage.objects where bucket_id='recordings'`)).rows.length===0, "contributor can't download the audio");
ok((await as(U.sarah, `select * from storage.objects where bucket_id='recordings'`)).rows.length===1, "family can listen to the audio");
let noConsent=true; try { await as(U.sarah, `insert into appointment_recordings (circle_id,appointment_id,storage_path,consent_confirmed,recorded_by) values ($1,$2,$3,false,$4)`, [circle, hosp, circle+'/rec2.webm', U.sarah]) } catch { noConsent=false }
ok(!noConsent, "a recording can't be saved without confirming the clinician agreed");
let fakeSummary=true; try { await as(U.sarah, `insert into appointment_recordings (circle_id,appointment_id,storage_path,consent_confirmed,recorded_by,summary) values ($1,$2,$3,true,$4,'{"summary":"made up"}')`, [circle, hosp, circle+'/rec3.webm', U.sarah]) } catch { fakeSummary=false }
ok(!fakeSummary, "people can't write a summary themselves");
ok((await as(U.sarah, `update appointment_recordings set transcript='edited' returning id`)).rows.length===0, "transcripts can't be edited");
let otherCircle=true; try { await as(U.sarah, `insert into appointment_recordings (circle_id,appointment_id,storage_path,consent_confirmed,recorded_by) values ($1,$2,$3,true,$4)`, [circle, hosp, fam+'/x.webm', U.sarah]) } catch { otherCircle=false }
ok(!otherCircle, "recordings must be filed under their own circle");
let lucyUp=true; try { await as(U.lucy, `insert into storage.objects (bucket_id,name) values ('recordings',$1)`, [circle+'/lucy.webm']) } catch { lucyUp=false }
ok(!lucyUp, "contributor can't upload recordings");

// ---------------------------------------------------------------- waiting list (0008)
await db.exec(`insert into waitlist (email, kind) values ('someone@example.com','carer')`);
ok((await as(U.sarah, `select * from waitlist`)).rows.length===0, "signed-in users can't read the waiting list");
let wlIns=true; try { await as(U.sarah, `insert into waitlist (email) values ('x@example.com')`) } catch { wlIns=false }
ok(!wlIns, "nobody can add to the waiting list except the server");
let dup=true; try { await db.exec(`insert into waitlist (email) values ('SOMEONE@example.com')`) } catch { dup=false }
ok(!dup, "the same email can't join twice");

// ---------------------------------------------------------------- helpful things (0009)
await db.exec(`insert into app_settings (key, value) values ('helpful','{"on":true}'); insert into helpful_clicks (item, place, kind) values ('key-safe','page','care')`);
ok((await as(U.sarah, `select * from app_settings`)).rows.length===0, "people can't read the owner's settings");
let setSw=true; try { await as(U.sarah, `insert into app_settings (key, value) values ('x','{}')`) } catch { setSw=false }
ok(!setSw, "people can't change the owner's settings");
ok((await as(U.sarah, `select * from helpful_clicks`)).rows.length===0, "people can't read click counts");
ok((await as(U.lucy, `update profiles set hide_helpful=true where id=$1 returning id`, [U.lucy])).rows.length===1, "anyone can hide suggestions for themselves");
ok((await as(U.lucy, `update profiles set hide_helpful=true where id=$1 returning id`, [U.sarah])).rows.length===0, "nobody can change someone else's setting");

// ---------------------------------------------------------------- alerts
await db.query(`insert into notifications (circle_id,user_id,level,title) values ($1,$2,'answer','Dan asked to change the schedule'),($1,$3,'update','Leah agreed')`, [fam, K.leah, K.dan]);
ok((await as(K.leah, `select title from notifications`)).rows.map(r=>r.title).join()==='Dan asked to change the schedule', "each person sees only their own alerts");
ok((await as(U.eve, `select * from notifications`)).rows.length===0, "outsider sees no alerts");
let fakeAlert=true; try { await as(K.leah, `insert into notifications (circle_id,user_id,level,title) values ($1,$2,'urgent','fake')`, [fam, K.dan]) } catch { fakeAlert=false }
ok(!fakeAlert, "people can't create alerts for others");
let rewrite=true; try { await as(K.leah, `update notifications set title='changed'`) } catch { rewrite=false }
ok(!rewrite, "people can't rewrite an alert");
ok((await as(K.leah, `update notifications set read_at=now() returning id`)).rows.length===1, "people can mark their own alerts read");
ok((await as(K.leah, `update notifications set read_at=now() where user_id=$1 returning id`, [K.dan])).rows.length===0, "people can't touch someone else's alerts");
await as(K.leah, `insert into notification_prefs (user_id) values ($1)`, [K.leah]);
ok((await as(K.dan, `select * from notification_prefs`)).rows.length===0, "alert settings are private");
let otherPrefs=true; try { await as(K.dan, `insert into notification_prefs (user_id) values ($1)`, [K.kelly]) } catch { otherPrefs=false }
ok(!otherPrefs, "you can't change someone else's alert settings");
await db.query(`delete from memberships where circle_id=$1 and user_id=$2`, [fam, K.leah]);
ok((await db.query(`select * from notifications where user_id=$1`, [K.leah])).rows.length===0, "leaving a family removes its alerts");

// ---------------------------------------------------------------- AI limits
await db.query(`insert into ai_usage (user_id,kind,count) values ($1,'help',3)`, [U.sarah]);
let readUsage=true; try { await as(U.sarah, `select * from ai_usage`) } catch { readUsage=false }
ok(!readUsage, "people can't read the AI usage counters");
let resetUsage=true; try { await as(U.sarah, `delete from ai_usage`) } catch { resetUsage=false }
ok(!resetUsage, "people can't reset their own AI limit");

// ---------------------------------------------------------------- stay in the loop (0010)
ok((await db.query(`select marketing_opt_in from profiles where id=$1`, [U.sarah])).rows[0].marketing_opt_in===false, "news and updates are off unless someone says yes");
const optId='00000000-0000-0000-0000-0000000000f1', noId='00000000-0000-0000-0000-0000000000f2';
await db.query(`insert into auth.users (id,email,raw_user_meta_data) values ($1,'yes@x.test',$2)`, [optId, {display_name:'Yes', marketing_opt_in:true}]);
await db.query(`insert into auth.users (id,email,raw_user_meta_data) values ($1,'no@x.test',$2)`, [noId, {display_name:'No', marketing_opt_in:false}]);
const optRow=(await db.query(`select marketing_opt_in, marketing_opt_in_at, display_name from profiles where id=$1`, [optId])).rows[0];
ok(optRow.marketing_opt_in===true && optRow.marketing_opt_in_at && optRow.display_name==='Yes', "ticking the box at sign-up is saved with the time");
const noRow=(await db.query(`select marketing_opt_in, marketing_opt_in_at from profiles where id=$1`, [noId])).rows[0];
ok(noRow.marketing_opt_in===false && noRow.marketing_opt_in_at===null, "leaving the box unticked saves no");
ok((await as(U.sarah, `update profiles set marketing_opt_in=true, marketing_opt_in_at=now() where id=$1 returning id`, [U.sarah])).rows.length===1, "people can change their own news and updates choice");
ok((await as(U.sarah, `update profiles set marketing_opt_in=true where id=$1 returning id`, [U.anthony])).rows.length===0, "people can't change someone else's choice");

// ---------------------------------------------------------------- partners (0011)
const org = (await db.query(`insert into organisations (slug,name,sector) values ('willow-grange','Willow Grange','retirement') returning id`)).rows[0].id;
const otherOrg = (await db.query(`insert into organisations (slug,name) values ('elsewhere','Elsewhere') returning id`)).rows[0].id;
await db.query(`update care_circles set org_id=$1, org_ref='Flat 12' where id=$2`, [org, circle]);
await db.query(`insert into org_members (org_id,user_id,role) values ($1,$2,'admin')`, [org, U.eve]);
await db.query(`insert into org_announcements (org_id,title,created_by) values ($1,'Christmas carols in the lounge',$2)`, [org, U.eve]);
ok((await as(U.sarah, `select name from organisations where id=$1`, [org])).rows.length===1, "families linked to a partner can see its name and branding");
ok((await as(U.sarah, `select title from org_announcements where org_id=$1`, [org])).rows.length===1, "families linked to a partner see its updates");
ok((await as(U.sarah, `select id from organisations where id=$1`, [otherOrg])).rows.length===0, "families can't see partners they aren't linked to");
ok((await as(U.eve, `select id from care_circles`)).rows.length===0, "partner staff can't open any family's circle");
ok((await as(U.eve, `select id from tasks`)).rows.length===0 && (await as(U.eve, `select user_id from memberships`)).rows.length===0, "partner staff can't see families' tasks or members");
ok((await as(U.eve, `insert into org_announcements (org_id,title,created_by) values ($1,'Lunch menu',$2) returning id`, [org, U.eve])).rows.length===1, "partner staff can post updates");
let blocked=false; try { await as(U.eve, `insert into org_announcements (org_id,title,created_by) values ($1,'Spam',$2)`, [otherOrg, U.eve]); } catch { blocked=true; }
ok(blocked, "partner staff can't post as another partner");
blocked=false; try { await as(U.sarah, `insert into org_announcements (org_id,title,created_by) values ($1,'Hi',$2)`, [org, U.sarah]); } catch { blocked=true; }
ok(blocked, "families can't post partner updates");
blocked=false; try { await as(U.sarah, `update care_circles set org_id=$1 where id=$2`, [otherOrg, circle]); } catch { blocked=true; }
ok(blocked, "families can't attach themselves to a partner");
ok((await as(U.sarah, `update care_circles set org_id=null where id=$1 returning id`, [circle])).rows.length===1, "families can leave a partner");
ok((await as(U.sarah, `select title from org_announcements where org_id=$1`, [org])).rows.length===0, "after leaving, the partner's updates are no longer visible");
