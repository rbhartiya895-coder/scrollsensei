import { createLesson, listLessons } from "@/lib/lessons/http";

export const runtime = "nodejs";
export const maxDuration = 120;

export const GET = listLessons;
export const POST = createLesson;
