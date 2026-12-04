import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getDb, all } from '../db.js';
import { seed } from '../services/settings.js';
import { TOOLS, callTool } from '../tools/registry.js';
import { AGENTS } from '../agents/roster.js';

/**
 * MCP server exposing the tool layer. Every call names the acting agent, and goes
 * through the same allow-lists, limit checks, stop switches and audit log as in-app agents.
 * There is no approval tool: gates can only be decided by humans in the web UI.
 */
export function createMcpServer() {
  getDb();
  seed();
  const server = new McpServer({ name: 'digital-ai-world-tools', version: '1.0.0' });
  for (const [name, tool] of Object.entries(TOOLS)) {
    server.registerTool(name.replace('.', '_'), {
      description: `[${tool.system}] ${tool.desc}. Allowed agents: ${tool.agents.join(', ')}`,
      inputSchema: { agent: z.enum(AGENTS.map((a) => a.key)), args: z.record(z.string(), z.any()).default({}) },
    }, async ({ agent, args }) => {
      try {
        return { content: [{ type: 'text', text: JSON.stringify(await callTool(agent, name, args)) }] };
      } catch (err) {
        return { isError: true, content: [{ type: 'text', text: err.message }] };
      }
    });
  }
  server.registerTool('project_status', { description: 'Read-only list of projects with stage and status', inputSchema: {} },
    async () => ({ content: [{ type: 'text', text: JSON.stringify(all(`SELECT id, title, stage, status FROM projects`)) }] }));
  return server;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await createMcpServer().connect(new StdioServerTransport());
}
