import tailwindcss from "@tailwindcss/vite";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig, loadEnv } from "vite";
import { execSync } from "child_process";
import { fileURLToPath } from "node:url";

function hash(s: string): string {
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash << 5) - hash + s.charCodeAt(i);
    hash |= 0;
  }
  return (hash >>> 0).toString(16);
}

let commitHash = "unknown";
try {
  commitHash = execSync("git rev-parse --short HEAD").toString().trim();
} catch (e) {
  console.warn("Could not determine Git commit hash:", e);
  commitHash = hash(new Date().toISOString());
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "PUBLIC_DEMO_MODE");
  const demoMode = mode === "demo" || env.PUBLIC_DEMO_MODE === "true";

  return {
    plugins: [tailwindcss(), sveltekit()],
    resolve: {
      alias: demoMode ? [] : [{
        find: /^\.\/demo-media-assets$/,
        replacement: fileURLToPath(
          new URL("./src/lib/backend/demo/empty-assets.ts", import.meta.url),
        ),
      }],
    },
    define: {
      "import.meta.env.PUBLIC_DEMO_MODE": JSON.stringify(String(demoMode)),
      "import.meta.env.COMMIT_HASH": JSON.stringify(commitHash),
      "import.meta.env.BUILD_DATE": JSON.stringify(
        new Date().toLocaleString("en-DE"),
      ),
    },
  };
});
