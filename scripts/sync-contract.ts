import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");
const DEFAULT_SOURCE = path.resolve(
  ROOT,
  "../../Bun/audiostream/contracts/v1/openapi.json",
);
const VENDORED_SPEC = path.resolve(
  ROOT,
  "contracts/audiostream/v1/openapi.json",
);
const GENERATED_TYPES = path.resolve(
  ROOT,
  "src/lib/backend/contract.generated.d.ts",
);

async function runOpenApiTypeScript(specPath: string): Promise<string> {
  const proc = Bun.spawn(
    ["bunx", "openapi-typescript", specPath],
    {
      cwd: ROOT,
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (exitCode !== 0) {
    throw new Error(`openapi-typescript failed (${exitCode}): ${stderr}`);
  }
  return stdout;
}

async function main() {
  const args = process.argv.slice(2);
  const isCheck = args.includes("--check");
  const fromIdx = args.indexOf("--from");
  const source = fromIdx >= 0 && args[fromIdx + 1]
    ? args[fromIdx + 1]
    : DEFAULT_SOURCE;

  if (isCheck) {
    const specRaw = await readFile(VENDORED_SPEC, "utf8");
    const spec = JSON.parse(specRaw) as {
      info?: { "x-api-version"?: string };
      paths?: Record<string, unknown>;
    };
    const paths = Object.keys(spec.paths ?? {});
    for (const requiredPath of [
      "/health",
      "/v1/capabilities",
      "/v1/auth/login",
      "/v1/audio/",
      "/v1/playlist/",
    ]) {
      if (!paths.includes(requiredPath)) {
        throw new Error(`Vendored OpenAPI spec is missing ${requiredPath}`);
      }
    }

    const expected = await runOpenApiTypeScript(VENDORED_SPEC);
    const current = await readFile(GENERATED_TYPES, "utf8");
    if (expected !== current) {
      throw new Error(
        `Generated types drift detected in ${GENERATED_TYPES}. Run 'bun run contract:sync'.`,
      );
    }
    console.log("Contract spec and generated TypeScript types are up to date.");
    return;
  }

  await mkdir(path.dirname(VENDORED_SPEC), { recursive: true });
  if (/^https?:\/\//i.test(source)) {
    const res = await fetch(source);
    if (!res.ok) {
      throw new Error(`Failed to fetch contract from ${source}: ${res.status}`);
    }
    await writeFile(VENDORED_SPEC, await res.text(), "utf8");
  } else {
    await copyFile(path.resolve(source), VENDORED_SPEC);
  }

  const generated = await runOpenApiTypeScript(VENDORED_SPEC);
  await writeFile(GENERATED_TYPES, generated, "utf8");
  console.log(`Synced contract from ${source} -> ${GENERATED_TYPES}`);
}

await main();
