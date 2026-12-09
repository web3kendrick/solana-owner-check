// Devnet only. Builds a "phished" test wallet: token account owner moved to an attacker (SetAuthority),
// a live delegate (Approve), and the wallet itself assigned to another program (Assign).
// No dependencies: Node crypto (ed25519) + fetch. Keys are throwaway devnet keys written to ./keys.json (gitignored).
import crypto from "node:crypto";
import fs from "node:fs";

const RPC = process.env.RPC || "https://api.devnet.solana.com";
const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const SYS = "11111111111111111111111111111111";
const MEMO = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

const ALPH = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function b58e(buf) { let n = BigInt("0x" + (Buffer.from(buf).toString("hex") || "0")); let s = ""; while (n > 0n) { s = ALPH[Number(n % 58n)] + s; n /= 58n; } for (const b of buf) { if (b === 0) s = "1" + s; else break; } return s; }
function b58d(s) { let n = 0n; for (const c of s) n = n * 58n + BigInt(ALPH.indexOf(c)); let h = n.toString(16); if (h.length % 2) h = "0" + h; let b = n === 0n ? Buffer.alloc(0) : Buffer.from(h, "hex"); let z = 0; for (const c of s) { if (c === "1") z++; else break; } return Buffer.concat([Buffer.alloc(z), b]); }
const pk32 = s => { const b = b58d(s); return Buffer.concat([Buffer.alloc(32 - b.length), b]); };

function newKey() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const pub = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  return { pub: b58e(pub), priv: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64") };
}
const sign = (k, msg) => crypto.sign(null, msg, crypto.createPrivateKey({ key: Buffer.from(k.priv, "base64"), format: "der", type: "pkcs8" }));

const u8 = n => Buffer.from([n]);
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const u64 = n => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
const cu = n => { const o = []; do { let x = n & 0x7f; n >>= 7; if (n) x |= 0x80; o.push(x); } while (n); return Buffer.from(o); };

async function rpc(method, params) {
  for (let i = 0; i < 8; i++) {
    const r = await fetch(RPC, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    const j = await r.json().catch(() => ({ error: { message: "status " + r.status } }));
    if (!j.error) return j.result;
    if (/429|rate|Too many|status 5/i.test(j.error.message)) { await new Promise(r => setTimeout(r, 2000 * (i + 1))); continue; }
    throw new Error(method + ": " + JSON.stringify(j.error));
  }
  throw new Error(method + ": rate limited");
}

// ix = {prog, keys:[{pk, s, w}], data}
async function send(payer, signers, ixs) {
  const metas = new Map();
  const add = (pk, s, w) => { const m = metas.get(pk) || { pk, s: false, w: false }; m.s ||= s; m.w ||= w; metas.set(pk, m); };
  add(payer.pub, true, true);
  for (const ix of ixs) { for (const k of ix.keys) add(k.pk, k.s, k.w); add(ix.prog, false, false); }
  const all = [...metas.values()];
  const rank = m => (m.s ? 0 : 2) + (m.w ? 0 : 1);
  const order = [all[0], ...all.slice(1).sort((a, b) => rank(a) - rank(b))];
  const idx = new Map(order.map((m, i) => [m.pk, i]));
  const nSig = order.filter(m => m.s).length, nROs = order.filter(m => m.s && !m.w).length, nROu = order.filter(m => !m.s && !m.w).length;
  const { value: { blockhash } } = await rpc("getLatestBlockhash", [{ commitment: "confirmed" }]);
  const parts = [u8(nSig), u8(nROs), u8(nROu), cu(order.length), ...order.map(m => pk32(m.pk)), pk32(blockhash), cu(ixs.length)];
  for (const ix of ixs) parts.push(u8(idx.get(ix.prog)), cu(ix.keys.length), Buffer.from(ix.keys.map(k => idx.get(k.pk))), cu(ix.data.length), ix.data);
  const msg = Buffer.concat(parts);
  const byPk = new Map(signers.map(k => [k.pub, k]));
  const sigs = order.slice(0, nSig).map(m => sign(byPk.get(m.pk), msg));
  const txb = Buffer.concat([cu(nSig), ...sigs, msg]);
  const sig = await rpc("sendTransaction", [txb.toString("base64"), { encoding: "base64", preflightCommitment: "confirmed" }]);
  for (let i = 0; i < 40; i++) {
    const st = await rpc("getSignatureStatuses", [[sig]]);
    const v = st.value[0];
    if (v && v.err) throw new Error("tx failed " + sig + " " + JSON.stringify(v.err));
    if (v && (v.confirmationStatus === "confirmed" || v.confirmationStatus === "finalized")) return sig;
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error("not confirmed " + sig);
}

const K = (pk, s = false, w = false) => ({ pk, s, w });
const keysFile = new URL("./keys.json", import.meta.url);
const keys = fs.existsSync(keysFile) ? JSON.parse(fs.readFileSync(keysFile)) : { victim: newKey(), attacker: newKey(), mint: newKey(), tokenAcct: newKey(), delegate: newKey() };
fs.writeFileSync(keysFile, JSON.stringify(keys, null, 1));
const { victim, attacker, mint, tokenAcct, delegate } = keys;
console.log("victim", victim.pub, "\nattacker", attacker.pub);

const step = process.argv[2] || "all";
if (step === "airdrop" || step === "all") {
  const bal = await rpc("getBalance", [victim.pub]);
  if (bal.value < 0.05e9) {
    const s = await rpc("requestAirdrop", [victim.pub, 1e9]);
    console.log("airdrop", s);
    for (let i = 0; i < 30; i++) { const b = await rpc("getBalance", [victim.pub]); if (b.value > 0) break; await new Promise(r => setTimeout(r, 2000)); }
  }
  console.log("balance", (await rpc("getBalance", [victim.pub])).value / 1e9, "SOL");
}
if (step === "setup" || step === "all") {
  const rentMint = await rpc("getMinimumBalanceForRentExemption", [82]);
  const rentAcct = await rpc("getMinimumBalanceForRentExemption", [165]);
  const s = await send(victim, [victim, mint, tokenAcct], [
    { prog: SYS, keys: [K(victim.pub, true, true), K(mint.pub, true, true)], data: Buffer.concat([u32(0), u64(rentMint), u64(82), pk32(TOKEN)]) },
    { prog: TOKEN, keys: [K(mint.pub, false, true)], data: Buffer.concat([u8(20), u8(6), pk32(victim.pub), u8(0)]) },
    { prog: SYS, keys: [K(victim.pub, true, true), K(tokenAcct.pub, true, true)], data: Buffer.concat([u32(0), u64(rentAcct), u64(165), pk32(TOKEN)]) },
    { prog: TOKEN, keys: [K(tokenAcct.pub, false, true), K(mint.pub)], data: Buffer.concat([u8(18), pk32(victim.pub)]) },
    { prog: TOKEN, keys: [K(mint.pub, false, true), K(tokenAcct.pub, false, true), K(victim.pub, true)], data: Buffer.concat([u8(7), u64(1_000_000_000)]) },
  ]);
  console.log("setup (mint 1,000 test tokens)", s);
}
if (step === "phish" || step === "all") {
  // The kind of tx a phishing site asks you to sign: looks like a harmless memo "claim", hides an Approve + owner change.
  const s1 = await send(victim, [victim], [
    { prog: MEMO, keys: [K(victim.pub, true)], data: Buffer.from("Claim your airdrop reward") },
    { prog: TOKEN, keys: [K(tokenAcct.pub, false, true), K(delegate.pub), K(victim.pub, true)], data: Buffer.concat([u8(4), u64(500_000_000)]) },
    { prog: TOKEN, keys: [K(tokenAcct.pub, false, true), K(victim.pub, true)], data: Buffer.concat([u8(6), u8(2), u8(1), pk32(attacker.pub)]) },
  ]);
  console.log("phish tx (approve + owner change)", s1);
}
if (step === "assign" || step === "all") {
  // Second variant (SlowMist Dec 2025): the wallet account itself is assigned to another program.
  const s2 = await send(victim, [victim], [
    { prog: SYS, keys: [K(victim.pub, true, true)], data: Buffer.concat([u32(1), pk32(MEMO)]) },
  ]);
  console.log("assign tx", s2);
}
