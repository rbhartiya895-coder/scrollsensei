// Local trial of the voice coach on http://localhost:3002, against scrollsensei-test only.
// Usage: node scripts/voice-coach-trial.mjs [build|start|lesson]
import { spawn } from "node:child_process";

const fixed = {
  NEXT_PUBLIC_APP_URL: "http://localhost:3002", ENABLE_LIVE_AI: "true", ENABLE_VOICE_COACH: "true",
  ENABLE_GOOGLE_AUTH: "false", ENABLE_PRISM_REVIEW: "false", ENABLE_LIBRARY_SEMANTIC_SEARCH: "false",
  // Other AI features stay without a key here, so only the voice coach can spend credits.
  SARVAM_API_KEY: "",
};
delete process.env.NEXT_PUBLIC_SUPABASE_URL;
process.loadEnvFile("../scrollsensei-ui/.env.local");
process.loadEnvFile("../scrollsensei-functional/.env.local");
Object.assign(process.env, fixed);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!URL.canParse(url) || new URL(url).hostname !== "bacgbwdmgxjrdcgjlgte.supabase.co") throw new Error("Stopped: this is not the test database.");
const missing = ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SAMVAAD_API_KEY", "SAMVAAD_ORG_ID", "SAMVAAD_WORKSPACE_ID", "SAMVAAD_APP_ID"]
  .filter((name) => !process.env[name]?.trim());
if (missing.length) throw new Error(`Missing settings: ${missing.join(", ")}`);

const next = "node_modules/next/dist/bin/next";
const commands = {
  build: [next, "build"], start: [next, "start", "--port", "3002", "--hostname", "localhost"],
  lesson: ["--conditions=react-server", "--import", "tsx", "scripts/add-coach-sample-lesson.ts"],
};
const command = commands[process.argv[2] ?? "start"];
if (!command) throw new Error("Use build, start or lesson.");
spawn(process.execPath, command, { stdio: "inherit", windowsHide: true }).on("exit", (code) => { process.exitCode = code ?? 1; });
