"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { isSameOriginRequest } from "@/lib/http/origin";
import { getLearningAccess } from "@/lib/supabase/profiles";
import { createServiceClient } from "@/lib/supabase/service";

const command = z.discriminatedUnion("action", [
  z.strictObject({action: z.literal("accept")}), z.strictObject({action: z.literal("start")}),
  z.strictObject({action: z.literal("status")}),
  z.strictObject({action: z.literal("answer"), position: z.int().min(0).max(4), choice: z.int().min(0).max(3)}),
]);

async function participant() {
  if (!isSameOriginRequest(await headers())) return null;
  const access = await getLearningAccess();
  return access.status === "authenticated" && !access.anonymous ? access.userId : null;
}

export async function inviteFriend(lessonId: string, confirmed: boolean) {
  const actor = await participant();
  if (!actor || !z.uuid().safeParse(lessonId).success || confirmed !== true) return {error: "Sign in, finish your profile and confirm sharing."};
  const db = createServiceClient();
  if (!db) return {error: "Challenge storage is unavailable."};
  const {data,error} = await db.rpc("create_friend_duel",{actor,lesson:lessonId,confirmed:true});
  // The same refusal covers practised, blitzed and already duelled chapters.
  const used = error?.message === "Choose a fresh chapter for this duel.";
  if (used) return {error: "You have already practised or played this chapter, so it can’t be used for a duel. Pick a lesson you haven’t answered yet."};
  if (error || typeof data !== "string") return {error: error?.code === "PT409" ? error.message : "Could not create the invitation."};
  return {id:data};
}

export async function playDuel(id:string,input:z.infer<typeof command>) {
  const actor = await participant();
  const parsed = command.safeParse(input);
  if (!actor || !z.uuid().safeParse(id).success || !parsed.success) return {error:"A completed player account is required."};
  const db = createServiceClient();
  if (!db) return {error:"Challenge storage is unavailable."};
  const args = parsed.data;
  const {data,error} = await db.rpc("play_friend_duel",{actor, invitation:id, operation:args.action,
    question_position:args.action==="answer"?args.position:null, selected:args.action==="answer"?args.choice:null});
  if (error || !data) return {error:error?.code === "PT409" ? error.message : "Invitation unavailable."};
  return {duel:data as DuelView};
}

export type DuelView = {
  state:"invitation"|"waiting"|"accepted"|"active"|"submitted"|"completed"|"expired";
  /** `opponent` is always the other player, whichever side is looking. */
  host:string; opponent:string|null; isHost:boolean; deadline?:string; serverTime?:string;
  prompt?:string; options?:string[]; position?:number; score?:number; otherScore?:number; award?:number;
  /** Nickname and acceptance Elo of each seat, once a friend has joined. `opponentElo` is the guest's, whoever is looking. */
  guest?:string; hostElo?:number; opponentElo?:number;
  /** Seconds into the rival's own round at which each answer landed. Not returned yet. Must never say which were right. */
  otherPace?:number[];
  /** Per-question results, only once the duel is settled. Null means unanswered. */
  rounds?:{mine:(boolean|null)[]; theirs:(boolean|null)[]};
  /** This player's Elo around the award. "acceptance" marks older duels, where only the acceptance rating was saved. */
  previousElo?:number; totalElo?:number; eloHistory?:"settlement"|"acceptance";
};
