import { describe, it, expect } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcpServer } from '../src/mcp/server.js';

describe('MCP tool server', () => {
  it('lists tools and enforces the same guardrails', async () => {
    const [a, b] = InMemoryTransport.createLinkedPair();
    const server = createMcpServer();
    const client = new Client({ name: 'test', version: '1.0.0' });
    await Promise.all([server.connect(a), client.connect(b)]);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toContain('schedule_move_date');
    const ok = await client.callTool({ name: 'schedule_move_date', arguments: { agent: 'lead', args: { days: 1 } } });
    expect(ok.isError).toBeFalsy();
    const refused = await client.callTool({ name: 'schedule_move_date', arguments: { agent: 'lead', args: { days: 5 } } });
    expect(refused.isError).toBe(true);
    const wrongAgent = await client.callTool({ name: 'invoicing_refund', arguments: { agent: 'lead', args: {} } });
    expect(wrongAgent.content[0].text).toMatch(/not permitted/);
  });
});
