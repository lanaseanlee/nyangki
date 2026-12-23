// 내 API 키로 Claude나 ChatGPT를 바로 부른다. 키는 이 브라우저에만 있고 각 회사로만 보낸다.
// 묶기: npx esbuild other.js --bundle --minify --format=iife --global-name=NyangkiAI --target=es2020 --legal-comments=none --outfile=../src-pwa/ai.js
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';

const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
const why = (S, e) => e?.code && !(e instanceof S.APIError) ? e.code
  : e instanceof S.APIUserAbortError || e?.name === 'AbortError' ? 'cancelled'
  : e instanceof S.APIConnectionError ? 'network'
  : e instanceof S.AuthenticationError ? 'bad_key'
  : /credit balance|insufficient_quota|billing/i.test(`${e?.code} ${e?.type} ${e?.message}`) ? 'no_credit'
  : e instanceof S.PermissionDeniedError || e instanceof S.NotFoundError ? 'no_model'
  : e instanceof S.RateLimitError ? 'rate_limited'
  : e instanceof S.BadRequestError ? (/image/i.test(e.message) ? 'image_rejected' : 'invalid') : 'network';

export function claude(apiKey) {
  const c = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  return {
    check: async () => { try { await c.models.list(); } catch (e) { throw { code: why(Anthropic, e) }; } },
    async sample(text, o = {}) {
      const content = []; for (const i of o.images || []) content.push({ type: 'image', source: { type: 'base64', media_type: i.type || 'image/jpeg', data: await b64(i) } });
      content.push({ type: 'text', text });
      try {
        const s = c.beta.messages.stream({ model: 'claude-opus-5-6', max_tokens: 64000, output_config: { effort: o.modelTier === 'complex' ? 'high' : 'medium' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', messages: [{ role: 'user', content }] }, { signal: o.signal });
        let all = ''; s.on('text', t => { all += t; o.onText?.({ text: all }); });
        const m = await s.finalMessage(); if (m.stop_reason === 'refusal') throw { code: 'refused' };
        return { text: all, truncated: m.stop_reason === 'max_tokens' };
      } catch (e) { throw { code: why(Anthropic, e), message: String(e?.message || '') }; }
    },
  };
}

export function gpt(apiKey) {
  const c = new OpenAI({ apiKey, dangerouslyAllowBrowser: true });
  return {
    check: async () => { try { await c.models.list(); } catch (e) { throw { code: why(OpenAI, e) }; } },
    async sample(text, o = {}) {
      const content = [{ type: 'input_text', text }]; for (const i of o.images || []) content.push({ type: 'input_image', detail: 'high', image_url: `data:${i.type || 'image/jpeg'};base64,${await b64(i)}` });
      const deep = o.modelTier === 'complex';
      try {
        const s = await c.responses.create({ model: deep ? 'gpt-6.3-astra' : 'gpt-6.2-sol', reasoning: { effort: 'medium' }, store: false, stream: true, input: [{ role: 'user', content }] }, { signal: o.signal });
        let all = '', end = null;
        for await (const e of s) {
          if (e.type === 'response.output_text.delta') { all += e.delta; o.onText?.({ text: all }); }
          else if (e.type === 'response.refusal.delta') throw { code: 'refused' };
          else if (e.type === 'response.failed' || e.type === 'error') { const x = e.response?.error || e; throw { code: /quota|billing/i.test(x.code) ? 'no_credit' : /rate_limit/.test(x.code) ? 'rate_limited' : 'network', message: x.message }; }
          else if (e.type === 'response.completed' || e.type === 'response.incomplete') end = e.response;
        }
        if (o.signal?.aborted) throw { code: 'cancelled' };
        if (!end) throw { code: 'network' };
        if (end.incomplete_details?.reason === 'content_filter') throw { code: 'refused' };
        return { text: all, truncated: end.status === 'incomplete' };
      } catch (e) { throw { code: why(OpenAI, e), message: String(e?.message || '') }; }
    },
  };
}
