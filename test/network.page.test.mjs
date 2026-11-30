// "underlying network changed" (Rattro, Nov 29): reproduced with the real ethers 5.7.2 and a stand-in MetaMask, then
// conn3ct v62's ensureNetwork run against the same stand-in.
import { JSDOM } from "jsdom";
import fs from "fs";
import assert from "assert/strict";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const ethers = require("ethers");
function fakeWallet(chainId) {   // EIP-1193, like MetaMask; switching takes a moment
  const w = { chainId, calls: [], listeners: {}, switchDelay: 300, reject: null,
    on(ev, f) { (this.listeners[ev] = this.listeners[ev] || []).push(f); }, removeListener() {},
    async request({ method, params }) {
      this.calls.push(method);
      if (method === "eth_chainId") return "0x" + this.chainId.toString(16);
      if (method === "net_version") return String(this.chainId);
      if (method === "wallet_switchEthereumChain") {
        if (this.reject) throw this.reject;
        const to = parseInt(params[0].chainId, 16);
        setTimeout(() => { this.chainId = to; (this.listeners.chainChanged || []).forEach((f) => f(params[0].chainId)); }, this.switchDelay);
        return null;
      }
      if (method === "eth_accounts") return ["0x" + "a".repeat(40)];
      throw new Error("unexpected " + method);
    } };
  return w;
}
// 1. The error itself: a connection made on Ethereum, wallet later on Base
{
  const wal = fakeWallet(1);
  const old = new ethers.providers.Web3Provider(wal);
  await old.getNetwork();
  wal.chainId = 8453; await new Promise((r) => setTimeout(r, 50));   // ethers caches the chain for an instant
  await assert.rejects(() => old.getNetwork(), /underlying network changed/, "v61's connection throws exactly what Rattro saw");
  const flexible = new ethers.providers.Web3Provider(wal, "any");
  await flexible.getNetwork(); wal.chainId = 1; await new Promise((r) => setTimeout(r, 50));
  assert.equal((await flexible.getNetwork()).chainId, 1, "a network-flexible connection follows the wallet");
}
// 2. v62's ensureNetwork, in the page
const html = fs.readFileSync(new URL("../site/conn3ct_header_v63.html", import.meta.url), "utf8");
const js = html.split("<script>")[1].split("</script>")[0];
const run = async (wal, chain) => {
  const dom = new JSDOM(`<div></div>`, { runScripts: "outside-only", url: "https://thr33som3s.com/conn3ct" });
  dom.window.ethers = ethers; dom.window.ethereum = wal;
  dom.window.eval(js + `;window.__t = { ensureNetwork, mk: () => { provider = new ethers.providers.Web3Provider(window.ethereum, 'any'); }, prov: () => provider };`);
  dom.window.__t.mk();
  await dom.window.__t.prov().getNetwork();
  return dom.window.__t;
};
{ // Rattro's case: connected on Ethereum, already on Base by the time he sends: no switch, no error
  const wal = fakeWallet(1); const T = await run(wal, "base"); wal.chainId = 8453; wal.calls = []; await new Promise((r) => setTimeout(r, 50));
  await T.ensureNetwork("base");
  assert.ok(!wal.calls.includes("wallet_switchEthereumChain")); assert.equal((await T.prov().getNetwork()).chainId, 8453);
}
{ // on Ethereum, the step is on Base: switch, wait for it, then a fresh connection on Base
  const wal = fakeWallet(1); const T = await run(wal);
  await T.ensureNetwork("base");
  assert.ok(wal.calls.includes("wallet_switchEthereumChain")); assert.equal(wal.chainId, 8453);
  assert.equal((await T.prov().getNetwork()).chainId, 8453);
  await T.ensureNetwork("eth"); assert.equal((await T.prov().getNetwork()).chainId, 1, "and back to Ethereum for the next step");
}
{ // the collector cancels the switch: a clear message, nothing sent
  const wal = fakeWallet(1); const T = await run(wal); wal.reject = Object.assign(new Error("User rejected"), { code: 4001 });
  await assert.rejects(() => T.ensureNetwork("base"), /switch to base was cancelled. nothing was sent/);
}
{ // the wallet never switches: a clear message after waiting, nothing sent
  const wal = fakeWallet(1); const T = await run(wal); wal.switchDelay = 60000;
  await assert.rejects(() => T.ensureNetwork("base"), /your wallet didn't switch to base/);
}
console.log("network switching (v62): all passed");
process.exit(0);
