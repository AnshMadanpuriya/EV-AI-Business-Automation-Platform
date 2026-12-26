const {
    test
  } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const {
  configure
} = require('../scripts/setup-voice-booking.cjs');
test('voice setup keeps existing tools, voice settings and prompt, then verifies the new client tool', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-voice-setup-'));
  fs.mkdirSync(path.join(root, 'docs'));
  for (const name of ['elevenlabs-website-booking.tool.json', 'ELEVENLABS_WEBSITE_BOOKING_PROMPT.md']) fs.copyFileSync(path.join(__dirname, '../docs', name), path.join(root, 'docs', name));
  let attached = false;
  const agent = {
    conversation_config: {
      tts: {
        voice_id: 'keep-current-voice'
      },
      agent: {
        prompt: {
          prompt: 'Keep my EV knowledge instructions',
          tool_ids: ['legacy'],
          llm: 'keep-model'
        },
        dynamic_variables: {
          dynamic_variable_placeholders: {
            existing: 'keep'
          }
        }
      }
    }
  };
  let patch;
  const requests = [];
  const request = async (url, options) => {
    requests.push({
      url,
      options
    });
    let body;
    if (url.includes('/tools/legacy')) body = {
      id: 'legacy',
      tool_config: {
        name: 'old_tool',
        type: 'webhook'
      }
    };else if (options.method === 'POST') body = {
      id: 'website-tool'
    };else if (options.method === 'PATCH') {
      patch = JSON.parse(options.body);
      attached = true;
      body = {};
    } else body = attached ? {
      conversation_config: {
        agent: patch.conversation_config.agent
      }
    } : agent;
    return {
      ok: true,
      json: async () => body
    };
  };
  try {
    const preview = await configure({
      apiKey: 'private-test-key',
      agentId: 'agent_qa',
      root,
      fetchImpl: request,
      apply: false,
      branchId: 'agtbrch_qa'
    });
    assert.equal(preview.requiresApply, true);
    assert.ok(requests.every(r => r.options.method === 'GET'));
    const result = await configure({
      apiKey: 'private-test-key',
      agentId: 'agent_qa',
      root,
      fetchImpl: request,
      apply: true,
      branchId: 'agtbrch_qa'
    });
    assert.equal(result.verified, true);
    assert.ok(fs.existsSync(result.backup));
    assert.deepEqual(patch.conversation_config.agent.prompt.tool_ids, ['legacy', 'website-tool']);
    assert.match(patch.conversation_config.agent.prompt.prompt, /Keep my EV knowledge/);
    assert.equal(patch.conversation_config.agent.prompt.llm, undefined);
    assert.equal(patch.conversation_config.tts, undefined);
    assert.equal(patch.conversation_config.agent.dynamic_variables.dynamic_variable_placeholders.existing, 'keep');
    assert.ok(requests.filter(r => r.options.method === 'PATCH').every(r => r.url.includes('branch_id=agtbrch_qa')));
  } finally {
    fs.rmSync(root, {
      recursive: true,
      force: true
    });
  }
});
test('missing credentials stop setup before any remote request', async () => {
  await assert.rejects(configure({
    apiKey: '',
    agentId: 'agent_qa',
    fetchImpl: () => {
      throw Error('must not call');
    }
  }), /locally/);
});
