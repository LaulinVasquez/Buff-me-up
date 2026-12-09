import Link from "next/link";
import { updateCookingTimeAction } from "../cooking-actions";
import { MealPlanner } from "@/components/nutrition/meal-planner";
import { getMealPlans, getNutritionDashboard } from "@/lib/nutrition/service";
import { validLocalDate } from "@/lib/nutrition/meals";
import { previewMealPlanAction, removeMealPlanAction, saveMealPlanAction } from "./actions";
export default async function MealPlanPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 const query=await searchParams;const start=typeof query.start==="string"&&validLocalDate(query.start)?query.start:"";
 let dashboard:Awaited<ReturnType<typeof getNutritionDashboard>>|null=null;let plans:Awaited<ReturnType<typeof getMealPlans>>=[];
 try { [dashboard,plans]=await Promise.all([getNutritionDashboard(),getMealPlans()]); } catch { dashboard=null;plans=[]; }
 return <main className="pb-28 pt-8 lg:pb-8"><Link className="text-sm text-accent-label" href="/app/nutrition">← Meals & diary</Link><p className="mt-6 text-sm font-bold uppercase tracking-widest text-accent-label">Your meal week</p><h1 className="mt-3 text-3xl font-black">Fresh ideas. A week that fits you.</h1>{dashboard&&dashboard.available?<MealPlanner cookingAction={updateCookingTimeAction} initialStart={start} initialSnack={query.snack==="1"} autoGenerate={query.generate==="1"} meals={dashboard.meals} preferences={dashboard.preferences} initialPlans={plans} aiAvailable={Boolean(process.env.OPENAI_API_KEY&&process.env.OPENAI_NUTRITION_MODEL)} previewAction={previewMealPlanAction} saveAction={saveMealPlanAction} removeAction={removeMealPlanAction}/>:<p role="alert" className="mt-6 rounded-xl bg-amber-400/10 p-4 text-sm text-amber-800">Meal plans couldn’t load. Try again after checking that nutrition is set up.</p>}</main>;
}
