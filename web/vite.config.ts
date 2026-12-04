import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = (env.CANYONOS_URL || 'http://127.0.0.1:8080').replace(/\/$/, '');
  const workflowId = env.CANYONOS_WORKFLOW_ID;
  const apiKey = env.CANYONOS_API_KEY;
  const authHeaders: Record<string, string> = apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
  if (!workflowId) {
    throw new Error('Set CANYONOS_WORKFLOW_ID (canyonos deploy prints it).');
  }

  return {
    plugins: [react(), tailwindcss(), netlifyRedirects(target, workflowId, authHeaders)],
    server: {
      proxy: {
        '/canyon': {
          target,
          changeOrigin: true,
          headers: authHeaders,
          rewrite: (path) =>
            path === '/canyon/run' ? `/${workflowId}` : path.replace(/^\/canyon/, ''),
        },
      },
    },
  };
});

function netlifyRedirects(
  target: string,
  workflowId: string,
  headers: Record<string, string>,
): Plugin {
  const rules = [
    { from: '/canyon/run', to: `${target}/${workflowId}` },
    { from: '/canyon/status/*', to: `${target}/status/:splat` },
  ];
  const headerTable = Object.entries(headers)
    .map(([name, value]) => `${name} = ${JSON.stringify(value)}`)
    .join(', ');
  return {
    name: 'netlify-redirects',
    apply: 'build',
    generateBundle() {
      // The deploy folder is also served as static files, so the first rule hides this
      // file: the key in it must stay on Netlify's side.
      const hideConfig = `[[redirects]]\n  from = "/netlify.toml"\n  to = "/"\n  status = 404\n  force = true\n`;
      this.emitFile({
        type: 'asset',
        fileName: 'netlify.toml',
        source: [
          hideConfig,
          ...rules.map(
            (rule) =>
              `[[redirects]]\n  from = "${rule.from}"\n  to = "${rule.to}"\n  status = 200\n  force = true\n  headers = {${headerTable}}\n`,
          ),
        ].join('\n'),
      });
    },
  };
}
