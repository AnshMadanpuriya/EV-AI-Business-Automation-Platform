"use strict";

const fs = require('node:fs'),
  path = require('node:path');
function sameTemplate(expected, actual) {
  if (Array.isArray(expected)) return Array.isArray(actual) && expected.length === actual.length && expected.every(v => actual.some(a => sameTemplate(v, a)));
  if (expected && typeof expected === 'object') return actual && Object.entries(expected).every(([k, v]) => sameTemplate(v, actual[k]));
  return expected === actual;
}
const MARKER = /\[EV WEBSITE BOOKING V1\][\s\S]*?\[\/EV WEBSITE BOOKING V1\]/g;
async function configure({
  apiKey,
  agentId,
  fetchImpl = fetch,
  root = path.resolve(__dirname, '..'),
  apply = false,
  branchId = ''
}) {
  if (!apiKey) throw Error('Add ELEVENLABS_API_KEY locally to backend/.env, then rerun. Never paste this key in chat or frontend env files.');
  if (!/^agent_[a-zA-Z0-9_-]+$/.test(agentId || '')) throw Error('Set the same REACT_APP_ELEVENLABS_AGENT_ID used by your website.');
  const tool = JSON.parse(fs.readFileSync(path.join(root, 'docs/elevenlabs-website-booking.tool.json'), 'utf8'));
  const instructions = fs.readFileSync(path.join(root, 'docs/ELEVENLABS_WEBSITE_BOOKING_PROMPT.md'), 'utf8').trim();
  async function api(route, method = 'GET', body) {
    const r = await fetchImpl(`https://api.elevenlabs.io/v1/convai${route}`, {
      method,
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json'
      },
      ...(body ? {
        body: JSON.stringify(body)
      } : {}),
      signal: AbortSignal.timeout(15000),
      redirect: 'error'
    });
    if (!r.ok) throw Error(`ElevenLabs ${method} failed (HTTP ${r.status}). Check agent ownership and Agents/Tools API permissions. No credential values were printed.`);
    return r.json();
  }
  if (branchId && !/^[a-zA-Z0-9_-]+$/.test(branchId)) throw Error('Invalid ElevenLabs branch ID.');
  const agentRoute = `/agents/${agentId}${branchId ? `?branch_id=${encodeURIComponent(branchId)}` : ''}`;
  const original = await api(agentRoute),
    agent = original.conversation_config?.agent;
  if (!agent?.prompt) throw Error('The agent has no compatible prompt configuration; use its dashboard to attach the supplied tool JSON.');
  const ids = agent.prompt.tool_ids || [];
  const configs = await Promise.all(ids.map(id => api(`/tools/${encodeURIComponent(id)}`)));
  const match = configs.find(t => t.tool_config?.name === tool.name);
  if (match && (match.tool_config.type !== 'client' || match.tool_config.expects_response !== true || !sameTemplate(tool.parameters, match.tool_config.parameters))) throw Error('An existing website tool has a different schema. Keep it unchanged and review the supplied JSON in ElevenLabs before changing a shared tool.');
  const prompt = [(agent.prompt.prompt || '').replace(MARKER, '').trim(), instructions].filter(Boolean).join('\n\n');
  if (!apply) return {
    ready: Boolean(match),
    agentId,
    legacyToolsPreserved: ids.length,
    action: match ? 'Verify website tool and instructions' : 'Create and attach website booking tool',
    requiresApply: true
  };
  const ignore = path.join(root, '.gitignore');
  if (!fs.existsSync(ignore) || !fs.readFileSync(ignore, 'utf8').split(/\r?\n/).includes('.ev-agent-backups/')) fs.appendFileSync(ignore, '\n.ev-agent-backups/\n');
  const dir = path.join(root, '.ev-agent-backups');
  fs.mkdirSync(dir, {
    recursive: true
  });
  const backup = path.join(dir, `${Date.now()}-${agentId}.json`);
  fs.writeFileSync(backup, JSON.stringify(original, null, 2), {
    mode: 0o600
  });
  const created = match || (await api('/tools', 'POST', {
    tool_config: tool
  }));
  if (typeof created.id !== 'string') throw Error('ElevenLabs did not return a tool ID; no agent attachment was attempted.');
  const toolIds = [...new Set([...ids, created.id])];
  await api(agentRoute, 'PATCH', {
    conversation_config: {
      agent: {
        prompt: {
          prompt,
          tool_ids: toolIds
        },
        dynamic_variables: {
          ...agent.dynamic_variables,
          dynamic_variable_placeholders: {
            ...agent.dynamic_variables?.dynamic_variable_placeholders,
            ev_channel: 'other',
            ev_today_india: '',
            ev_booking_time_zone: 'Asia/Kolkata'
          }
        }
      }
    }
  });
  const checked = await api(agentRoute);
  if (!checked.conversation_config?.agent?.prompt?.tool_ids?.includes(created.id) || !checked.conversation_config?.agent?.prompt?.prompt?.includes('[EV WEBSITE BOOKING V1]')) throw Error('The saved tool attachment could not be verified. Review the agent dashboard and the local backup.');
  return {
    ready: true,
    agentId,
    toolId: created.id,
    legacyToolsPreserved: ids.length,
    backup,
    verified: true
  };
}
if (require.main === module) {
  const root = path.resolve(__dirname, '..'),
    dotenv = require('../backend/node_modules/dotenv');
  for (const file of ['backend/.env', '.env', 'frontend/.env.local', 'frontend/.env.production', 'frontend/.env']) dotenv.config({
    path: path.join(root, file),
    quiet: true
  });
  const source = fs.readFileSync(path.join(root, 'frontend/src/utils/config.js'), 'utf8');
  const fallback = source.match(/LEGACY_VOICE_AGENT_ID = '([^']+)'/)?.[1];
  configure({
    apiKey: process.env.ELEVENLABS_API_KEY,
    branchId: process.env.ELEVENLABS_BRANCH_ID || '',
    agentId: process.env.REACT_APP_ELEVENLABS_AGENT_ID || process.env.ELEVENLABS_AGENT_ID || fallback,
    root,
    apply: !process.argv.includes('--check')
  }).then(r => console.log(JSON.stringify(r, null, 2))).catch(e => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
module.exports = {
  configure
};
