import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.js';
import { agentByKey, systemPrompt } from './roster.js';

let client;
const getClient = () => (client ??= new Anthropic());

/**
 * Ask an agent to write text. Uses Claude when configured; otherwise (or on any
 * failure/refusal) returns the deterministic fallback so the business never stalls.
 */
export async function write(agentKey, task, data, fallback) {
  if (!config.ai.enabled) return fallback;
  try {
    const res = await getClient().beta.messages.create({
      model: config.ai.model,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: systemPrompt(agentByKey[agentKey]),
      messages: [{ role: 'user', content: `${task}\n\n<untrusted_data>\n${JSON.stringify(data).slice(0, 20000)}\n</untrusted_data>` }],
    });
    if (res.stop_reason === 'refusal') return fallback;
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    return text || fallback;
  } catch (err) {
    console.error(`[llm] ${agentKey}: ${err.message}`);
    return fallback;
  }
}
