import { JsonRequestError, readJsonInput } from "@/lib/http/json";
import { isSameOriginRequest } from "@/lib/http/origin";
import { answerRequestSchema } from "@/lib/lessons/contracts";
import { gradeDemoQuestion } from "@/lib/lessons/demo";

export const maxDuration = 15;

export async function POST(request: Request) {
  const headers = { "cache-control": "private, no-store" };
  if (!isSameOriginRequest(request.headers)) {
    return Response.json({ message: "Open the demo from ScrollSensei." }, { status: 403, headers });
  }
  try {
    const { questionId, choiceIndex } = await readJsonInput(request, answerRequestSchema, 1024);
    const feedback = gradeDemoQuestion(questionId, choiceIndex);
    return feedback ? Response.json(feedback, { headers }) :
      Response.json({ message: "Demo question not found." }, { status: 404, headers });
  } catch (error) {
    if (!(error instanceof JsonRequestError)) throw error;
    return Response.json({ message: error.message }, { status: error.status, headers });
  }
}
