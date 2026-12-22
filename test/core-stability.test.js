const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {createCredentialStore} = require('../credentials');
const P = require('../renderer/particles');
const O = require('../renderer/operations');
const I = require('../renderer/intelligence');
const B = require('../renderer/brain');
(async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'jarvis-credentials-'));
  // Fake OS encryption uses AES-GCM; verifies our persistence logic, not the live Keychain.
  const key = crypto.randomBytes(32);
  const storage = {
    isEncryptionAvailable: () => true,
    encryptString: text => {
      const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
      const data = Buffer.concat([c.update(text), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), data]);
    },
    decryptString: bytes => {
      const d = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0,12));
      d.setAuthTag(bytes.subarray(12,28));
      return Buffer.concat([d.update(bytes.subarray(28)), d.final()]).toString();
    }
  };
  try {
    const store = createCredentialStore(storage, tmp);
    assert.equal((await store.load()).exists, false);
    await store.save({ openai: 'example-secret-not-real', garmin: 'fake-garmin' });
    const data = await fs.readFile(path.join(tmp,'credentials.v1.enc'));
    assert.equal(data.includes(Buffer.from('example-secret-not-real')),false);
    assert.equal((await store.load()).values.openai,'example-secret-not-real');
    await store.save({}); assert.equal((await store.load()).values.openai,'');
    await assert.rejects(() => createCredentialStore({isEncryptionAvailable:()=>false},tmp).save({openai:'not-written'}));
    assert.equal((await store.load()).values.openai,'');
  } finally { await fs.rm(tmp,{recursive:true,force:true}); }
  assert.equal(P.normalizePerformance('invalid'),'auto');
  assert.ok(P.performanceProfile('eco',true).fps < P.performanceProfile('cinematic',true).fps);
  assert.ok(P.performanceProfile('auto',false,'eco').count < P.performanceProfile('auto',false,'balanced').count);
  const snapshot = O.taskSnapshot('- [queued] Claude: review code (2026-12-22)\n- [done] Claude: review code (2026-12-22) — complete\n- [needs-ok] Muse: send note (2026-12-22)');
  assert.equal(snapshot.counts.queued,0); assert.equal(snapshot.counts.done,1);
  assert.equal(snapshot.counts['needs-ok'],1);
  assert.match(O.priority(snapshot,{},'2026-12-22','pt'), /autorização/);
  assert.deepEqual(O.reviewProviders(['meta','openai','anthropic']),['anthropic','openai']);
  const a = {path:'Memory/journal/2026-12-22.md',text:'a'.repeat(65)+' corrida'};
  const b = {path:a.path,text:'a'.repeat(65)+' leitura'};
  assert.ok(I.scoreNote(a,['corrida']) > I.scoreNote(b,['corrida']));
  assert.match(I.excerpt({path:a.path,text:'older '.repeat(60)+'newest fact'},[],80),/newest fact/);
  let body;
  const r = await B.callBrain({provider:'openai',apiKey:'mock-only',model:'gpt-6-luna',
    strictModel:true,maxTokens:700,history:[{role:'user',content:'review'}],
    fetchImpl:async (_url, req)=>{body=JSON.parse(req.body);return {ok:true,json:async()=>({choices:[{message:{content:'reviewed'}}]})};}});
  assert.equal(r.text,'reviewed'); assert.equal(body.max_completion_tokens,700);
  console.log('core-stability.test.js PASS');
})().catch(err=>{console.error(err);process.exitCode=1;});

// Reference image is local, compressed, and never requires the network.
{
  const fs = require('fs'), path = require('path');
  const root = path.join(__dirname, '..', 'renderer');
  const image = fs.readFileSync(path.join(root, 'assets', 'event-horizon.webp'));
  assert.strictEqual(image.subarray(8, 12).toString(), 'WEBP');
  assert.ok(image.length < 200000);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.includes('data-view="home"') && html.includes('data-nav="conversation"'));
  assert.ok(html.includes('data-route="watchtower"') && html.includes('id="horizonOrbit"') && !html.includes('assets/event-horizon.webp'));
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  assert.ok(css.includes(':is(#particleCanvas,#orb,.heroGlow,.orbitRing,.dataTicks){display:none}'));
}
