import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { nextOrder } from "../lib/workouts/ordering";
import { previousWeightQuery } from "../lib/workouts/queries";

test("append remains after the last day/exercise following middle or first deletion", () => {
  assert.equal(nextOrder([]), 0);
  assert.equal(nextOrder([0, 2]), 3);
  assert.equal(nextOrder([2, 5]), 6);
  assert.equal(nextOrder([4, 0, 2]), 5);
});

test("previous weight orders parent snapshots by completion before limiting", async () => {
  let captured: URL | undefined;
  const client = createClient<Database>("http://127.0.0.1:55999", "synthetic-test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input) => {
      captured = new URL(String(input));
      return new Response(JSON.stringify([{ weight: 45, gym_workouts: { completed_at: "2026-11-01T12:00:00Z" } }]), { headers: { "Content-Type": "application/json" } });
    } },
  });
  const { data, error } = await previousWeightQuery(client, "exercise-template");
  assert.equal(error, null);
  assert.equal(data?.weight, 45);
  assert.equal(captured?.searchParams.get("order"), "gym_workouts(completed_at).desc,id.desc");
  assert.equal(captured?.searchParams.get("gym_workouts.order"), null);
  assert.equal(captured?.searchParams.get("limit"), "1");
  assert.equal(captured?.searchParams.get("gym_workouts.status"), "eq.completed");
  assert.equal(captured?.searchParams.get("deferred"), "eq.false");
  assert.equal(captured?.searchParams.get("or"), "(completed.eq.true,log_revision.gt.0)");
  assert.equal(captured?.searchParams.get("weight"), "not.is.null");
  assert.equal(captured?.searchParams.get("exercise_id"), "eq.exercise-template");
});

import { initialSets, readSets, setVolume, validateSets } from "../lib/workouts/sets";
test("actual set records validate reps/weight/completion without inventing historical reps", () => {
  assert.deepEqual(initialSets([], 2), [{set:1,reps:null,weight:null,completed:false},{set:2,reps:null,weight:null,completed:false}]);
  assert.equal(validateSets([{set:1,reps:null,weight:25,completed:true}]),false);
  assert.equal(validateSets([{set:1,reps:8.5,weight:25,completed:true}]),false);
  assert.equal(validateSets([{set:1,reps:8,weight:Infinity,completed:true}]),false);
  assert.equal(validateSets([{set:1,reps:8,weight:25,completed:true},{set:1,reps:8,weight:25,completed:true}]),false);
  assert.equal(validateSets([{set:1,reps:8,weight:25,completed:true,hidden:true}]),false);
  const sets = [{set:2,reps:10,weight:25,completed:true},{set:1,reps:8,weight:30,completed:true},{set:3,reps:10,weight:100,completed:false},{set:4,reps:12,weight:null,completed:true}];
  assert.equal(validateSets(sets),true);
  assert.equal(setVolume(sets),490);
  assert.deepEqual(readSets(sets).map(item=>item.set),[1,2,3,4]);
  assert.equal(initialSets([],1000).length,100);
});

import { adaptationPreview, type AdaptableExercise } from "../lib/workouts/adaptations";
const adaptable = (id:string, sets=3):AdaptableExercise => ({id,name:id,exercise_order:Number(id),target_sets:sets,completed:false,logged_sets:[],deferred:false,updated_at:"2026-11-02T12:00:00Z"});
test("short sessions retain logged work, ordered untouched exercises and original records",()=>{
 const exercises=[adaptable("1"),adaptable("2"),adaptable("3"),adaptable("4"),adaptable("5")];
 exercises[0].completed=true;exercises[1].logged_sets=[{set:1,reps:8,weight:25,completed:true}];
 const before=JSON.stringify(exercises);const short=adaptationPreview(exercises,"short",15);
 assert.deepEqual(short.keepIds,["1","2","3"]);assert.deepEqual(short.deferred.map(e=>e.id),["4","5"]);
 assert.equal(short.protectedCount,2);assert.equal(short.estimatedMinutes,10);assert.equal(JSON.stringify(exercises),before);
 assert.equal(adaptationPreview(exercises,"full").deferred.length,0);
});
test("comeback keeps half of untouched work and never drops completed or saved sets",()=>{
 const exercises=[adaptable("1"),adaptable("2"),adaptable("3"),adaptable("4"),adaptable("5")];
 exercises[0].logged_sets=[{set:1,reps:null,weight:25,completed:false}];
 assert.deepEqual(adaptationPreview(exercises,"comeback").keepIds,["1","2","3"]);
 const huge=adaptationPreview([adaptable("1",100)],"short",15);
 assert.equal(huge.keep.length,1);assert.equal(huge.estimatedMinutes,204);
 assert.equal(adaptationPreview([],"short").estimatedMinutes,0);
});

import { explainProgress, weeklyAttendance, isWeeklyGoal, type ProgressSession } from "../lib/progress/review";
test("weekly attendance uses distinct local days, Monday boundaries and excludes future/invalid timestamps",()=>{
 const week=weeklyAttendance(["2026-11-02T08:00:00Z","2026-11-02T09:00:00Z","2026-11-01T07:30:00Z","2026-11-01T08:30:00Z","2026-11-05T08:00:00Z","bad"],"America/Boise",3,new Date("2026-11-04T18:00:00Z"));
 assert.equal(week.current,1);assert.equal(week.previous,1);assert.equal(week.remaining,2);assert.equal(week.days[0].key,"2026-11-02");assert.equal(week.days[0].done,true);assert.equal(week.days[6].future,true);
 const boundary=weeklyAttendance(["2026-11-01T15:30:00Z"],"Asia/Tokyo",1,new Date("2026-11-02T01:00:00Z"));assert.equal(boundary.current,1);assert.equal(boundary.goalMet,true);
 for(const value of [0,8,2.5,"3",null])assert.equal(isWeeklyGoal(value),false);assert.equal(isWeeklyGoal(1),true);assert.equal(isWeeklyGoal(7),true);
});
function progressSession(id:string,at:string,reps:number,weight:number|null=25,template:string|null="curl"):ProgressSession{return {id,status:"completed",completed_at:at,gym_workout_exercises:[{name:"Curl",exercise_id:template,substitution_details:null,logged_sets:[{set:1,reps,weight,completed:true}],deferred:false}]};}
const reviewNow=new Date("2026-11-04T18:00:00Z");
test("progress explains best-set reps at the same load and labels a limited-window load record",()=>{
 const trend=explainProgress([progressSession("old","2026-10-20T12:00:00Z",8),progressSession("new","2026-11-02T12:00:00Z",10)],reviewNow);
 assert.equal(trend[0].kind,"reps");assert.match(trend[0].text,/8 → 10 reps/);
 const load=explainProgress([progressSession("old","2026-10-20T12:00:00Z",8),progressSession("new","2026-11-02T12:00:00Z",6,30)],reviewNow);
 assert.equal(load[0].kind,"load");assert.match(load[0].text,/90-day/);assert.match(load[0].text,/Reps may differ/);
});
test("progress does not compare unrelated, deleted, unweighted, deferred or incomplete logs",()=>{
 const current=progressSession("new","2026-11-02T12:00:00Z",10);
 const unrelated=progressSession("old","2026-10-20T12:00:00Z",8,25,"other-template");
 assert(explainProgress([current,unrelated],reviewNow).every(item=>item.kind==="baseline"));
 const excluded=[progressSession("missing","2026-11-02T12:00:00Z",10,25,null),progressSession("unweighted","2026-11-02T12:00:00Z",10,null),progressSession("ancient","2025-01-01T12:00:00Z",10),progressSession("future","2027-01-01T12:00:00Z",10)];
 const deferred=progressSession("deferred","2026-11-02T12:00:00Z",10);deferred.gym_workout_exercises[0].deferred=true;excluded.push(deferred);
 const unfinished=progressSession("unfinished","2026-11-02T12:00:00Z",10);unfinished.status="in_progress";excluded.push(unfinished);
 assert.deepEqual(explainProgress(excluded,reviewNow),[]);
 assert.equal(explainProgress([current,current],reviewNow).length,1);
});

import { gymExerciseKey,validEquipment } from "../lib/gyms/preferences";
test("gym notes normalize known names and equipment stays a bounded explicit list",()=>{
 assert.equal(gymExerciseKey("  Bench   Press "),gymExerciseKey("Barbell Bench Press"));
 assert.equal(gymExerciseKey(""),null);assert.equal(gymExerciseKey("x".repeat(161)),null);
 assert.equal(validEquipment(["Dumbbells","Cable"]),true);assert.equal(validEquipment([]),true);
 assert.equal(validEquipment(["Dumbbells","Dumbbells"]),false);assert.equal(validEquipment(["Unknown machine"]),false);assert.equal(validEquipment([null]),false);
});

import { exportAccount,EXPORT_TABLES } from "../lib/export/account";
test("export uses an explicit gym-only allowlist and keyset pages without silent truncation",async()=>{
 const seen:URL[]=[];const first=Array.from({length:500},(_,i)=>({id:String(i+1).padStart(4,"0"),created_at:"2026-01-01T00:00:00Z"}));
 const client=createClient<Database>("http://127.0.0.1:55999","synthetic-test-key",{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(input)=>{const url=new URL(String(input));seen.push(url);const table=url.pathname.split("/").at(-1);const rows=table==="gym_workouts"?(url.searchParams.has("id")?[{id:"0501",created_at:"2026-01-01T00:00:00Z"}]:first):[];return new Response(JSON.stringify(rows),{headers:{"Content-Type":"application/json"}});}}});
 const result=await exportAccount(client,"synthetic-owner",reviewNow);
 assert.deepEqual(Object.keys(result.tables),[...EXPORT_TABLES]);assert.equal(result.tables.gym_workouts.length,501);assert.equal(result.weightUnit,"lb");assert.deepEqual(result.nutritionMeasurementUnits,{height:"cm",weight:"kg"});assert.equal(result.accountId,"synthetic-owner");
 assert.equal(seen.length,EXPORT_TABLES.length+1);assert.equal(seen.find(url=>url.pathname.endsWith("gym_nutrition_preferences"))?.searchParams.get("order"),"user_id.asc");assert.equal(seen.filter(url=>url.pathname.endsWith("gym_workouts"))[1].searchParams.get("id"),"gt.0500");assert(seen.every(url=>url.searchParams.get("created_at")===`lte.${reviewNow.toISOString()}`));assert(seen.every(url=>url.searchParams.get("limit")==="500"));assert(!JSON.stringify(result).includes("synthetic-test-key"));
});
test("an export failure aborts the download instead of returning a partial success",async()=>{
 const client=createClient<Database>("http://127.0.0.1:55999","synthetic-test-key",{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async()=>new Response(JSON.stringify({message:"Unavailable"}),{status:500,headers:{"Content-Type":"application/json"}})}});
 await assert.rejects(exportAccount(client,"owner",reviewNow),/could not be completed/);
});

import { validPendingLogs, workoutSaveError } from "../lib/workouts/completion";
import { validCardioMinutes } from "../lib/workouts/cardio";
test("completion validates mixed pending logs without accepting incomplete completed sets or duplicate exercise saves", () => {
  const id="00000000-0000-0000-0000-000000000001";
  const strength={type:"strength",id,revision:0,version:0,sets:[{set:1,reps:8,weight:null,completed:true}]};
  const cardio={type:"cardio",id:"00000000-0000-0000-0000-000000000002",revision:0,minutes:12.5,completed:true};
  assert.equal(validPendingLogs([strength,cardio]),true);
  assert.equal(validPendingLogs([strength,strength]),false);
  assert.equal(validPendingLogs([{...strength,sets:[{set:1,reps:null,weight:null,completed:true}]}]),false);
  assert.equal(validPendingLogs([{...cardio,minutes:0}]),false);
  assert.equal(validPendingLogs([{...cardio,revision:-1}]),false);
  assert.equal(validPendingLogs([]),true);
});
test("cardio accepts fractional minutes and rejects nonfinite or excessive durations",()=>{
  for(const n of [0,-1,601,NaN,Infinity])assert.equal(validCardioMinutes(n),false);
  for(const n of [0.1,15,600])assert.equal(validCardioMinutes(n),true);
  assert.match(workoutSaveError("PGRST202"),/migration 20261202000000/);
});

test("short-session preview keeps partially logged cardio and uses planned minutes",()=>{
  const items=[{id:"run",name:"Run",target_sets:1,target_duration_minutes:20,logged_duration_minutes:5,completed:false,logged_sets:[],deferred:false,exercise_order:0,updated_at:"now"},{id:"bike",name:"Bike",target_sets:1,target_duration_minutes:40,logged_duration_minutes:null,completed:false,logged_sets:[],deferred:false,exercise_order:1,updated_at:"now"}];
  assert.equal(adaptationPreview(items,"comeback").protectedCount,1);
  assert.equal(adaptationPreview(items,"short",15).keepIds.includes("run"),true);
  assert.equal(adaptationPreview([items[1]],"full").estimatedMinutes,43);
});
