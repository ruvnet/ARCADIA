// Chat through the studio's own server. Inside claude.ai the page asks Claude through the host (studio/chat.js: window.claude);
// on its own, where there is a server (studio/cloud.js), it asks through that instead: the server holds the key, forwards an
// Anthropic Messages request and counts it against the account's budget for the day. This makes the same kind of "sample"
// that chat.js already speaks to: it runs the tools the model asks for, in the page, until the model has its answer.
//   const sample = cloudSample((body, signal) => cloud.chat(body, signal));     chat: (Messages request) -> Messages response
//   await sample(messages, { tools: [{ name, description, inputSchema, execute }], onText, signal, images, maxTokens }) -> { text, truncated }
//   await sample.json(messages, opts) -> the JSON object in the answer        await sample.limits() -> { tools: true, images: true }
const MAX_TURNS = 24, MAX_RESULT = 60000, MAX_TOKENS = 4096;

export function cloudSample(chat) {
  const ask = async (messages, opts = {}) => {
    const tools = opts.tools || [], defs = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema || { type: 'object', properties: {} } }));
    const msgs = messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));
    // a picture of the view goes with the last thing the person said
    if (opts.images && opts.images.length) { const last = msgs[msgs.length - 1], blocks = opts.images.map((im) => { const m = /^data:(image\/[a-z+]+);base64,(.*)$/s.exec(typeof im === 'string' ? im : im.url || im.data || ''); return m ? { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } } : null; }).filter(Boolean); if (blocks.length) last.content = [...blocks, { type: 'text', text: String(last.content) }]; }
    // the Messages API wants turns to alternate: two of the same speaker in a row are joined
    const turns = []; for (const m of msgs) { const prev = turns[turns.length - 1]; if (prev && prev.role === m.role && typeof prev.content === 'string' && typeof m.content === 'string') prev.content += '\n\n' + m.content; else turns.push(m); }
    let text = '', truncated = false;
    for (let turn = 0; ; turn++) {
      if (opts.signal?.aborted) throw { code: 'cancelled' };
      let r; try { r = await chat({ max_tokens: Math.max(1, Math.min(MAX_TOKENS, opts.maxTokens | 0 || MAX_TOKENS)), messages: turns, ...(defs.length ? { tools: defs } : {}) }, opts.signal); }
      catch (e) { if (opts.signal?.aborted) throw { code: 'cancelled' }; throw { code: e && e.code === 'token_budget_exceeded' ? 'budget' : e && e.code === 'no_project' ? 'no_project' : e && e.status === 401 ? 'signed_out' : (e && e.code) || 'failed', message: e && e.code === 'token_budget_exceeded' ? 'Today\u2019s allowance for chat on this account is used up. It starts again tomorrow.' : (e && e.message) || 'The server could not be reached.', text }; }
      const content = Array.isArray(r && r.content) ? r.content : [], said = content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim(), uses = content.filter((b) => b.type === 'tool_use');
      if (said) { text = said; opts.onText?.({ text }); }
      if (r.stop_reason !== 'tool_use' || !uses.length) { truncated = r.stop_reason === 'max_tokens'; break; }
      if (turn >= MAX_TURNS) { truncated = true; break; }
      turns.push({ role: 'assistant', content });
      const results = [];
      for (const u of uses) { const t = tools.find((x) => x.name === u.name); let out, bad = false;
        try { out = t ? await t.execute(u.input || {}) : { error: `there is no tool called ${u.name}` }; if (!t) bad = true; } catch (e) { out = { error: String((e && e.message) || e) }; bad = true; }
        let body = typeof out === 'string' ? out : JSON.stringify(out ?? null); if (body.length > MAX_RESULT) body = body.slice(0, MAX_RESULT) + '\n(cut short)';
        results.push({ type: 'tool_result', tool_use_id: u.id, content: body, ...(bad ? { is_error: true } : {}) }); }
      turns.push({ role: 'user', content: results });
    }
    return { text, truncated };
  };
  // one answer, as JSON: the first whole object in what was said
  ask.json = async (messages, opts = {}) => { const r = await ask([...messages, { role: 'user', content: 'Answer with one JSON object and nothing else.' }], { ...opts, tools: [] }), t = r.text, a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) throw { code: 'not_json', message: 'The answer was not the JSON that was asked for.', text: t }; try { return JSON.parse(t.slice(a, b + 1)); } catch { throw { code: 'not_json', message: 'The answer was not the JSON that was asked for.', text: t }; } };
  ask.limits = async () => ({ tools: true, images: true });
  return ask;
}
