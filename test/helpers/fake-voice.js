'use strict';
// Fakes both ends of an OpenAI read-aloud request: the session mint and the socket.
// The end of a reply, as OpenAI documents it (ResponseDoneEvent in its Node library).
const output = (...said) => [{ id: 'item_1', object: 'realtime.item', type: 'message', status: 'completed', role: 'assistant', content: said.map(transcript => ({ type: 'output_audio', transcript })) }];
const fakeVoice = (o = {}) => {
  const seen = { fetches: 0, sockets: 0, closed: 0 };
  class Socket {
    constructor(url, protocols) { Object.assign(seen, { url, protocols }); seen.sockets++; setTimeout(() => this.onopen(), 0); }
    send(raw) {
      seen.event = JSON.parse(raw);
      const say = ev => this.onmessage({ data: JSON.stringify(ev) });
      const script = seen.event.response.input[0].content[0].text.replace(/<\/?read_aloud>/g, '');
      if (o.silent) return;
      for (const part of ['AAEC', 'AwQF']) say({ type: 'response.output_audio.delta', delta: part });
      say({ type: 'response.output_audio_transcript.done', transcript: o.transcript ?? script });
      say({ type: 'response.done', response: o.response || { status: 'completed', output: output(o.transcript ?? script), usage: { total_tokens: 9 } } });
    }
    close() { seen.closed++; }
  }
  return { seen, WebSocketImpl: Socket, fetchImpl: async (url, init) => {
    seen.fetches++; seen.mintUrl = url; seen.auth = init.headers.authorization; seen.session = JSON.parse(init.body).session;
    return o.status ? { ok: false, status: o.status, json: async () => ({ error: { message: 'x', code: o.code } }) }
      : { ok: true, status: 200, json: async () => ({ value: 'ek_test' }) };
  } };
};
module.exports = { fakeVoice, output };
