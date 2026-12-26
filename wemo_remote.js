// Wemo remote for iPhone (Scriptable). Local control only: no Wemo app or cloud.
// On/off buttons, moving a plug to another Wi-Fi, and finding plugs again after.
// EXAMPLES: replace these with your own plugs' addresses (see your router's
// device list), or leave them and use "Find plugs" in the menu.
const START = ["192.168.1.50", "192.168.1.51"];
// Do NOT change this one: every Wemo plug uses it while in setup mode.
const HOTSPOT = "10.22.22.1";
const PORTS = [49152, 49153, 49154, 49155];
const STORE = "wemo-remote-plugs";

// ---------- talking to a plug ----------
const wait = ms => new Promise(done => Timer.schedule(ms, false, done));
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? unesc(m[1]).trim() : null;
};

async function send(url, body, headers, seconds = 4) {
  const r = new Request(url);
  r.timeoutInterval = seconds;
  r.allowInsecureRequest = true;
  if (body) {
    r.method = "POST";
    r.headers = headers;
    r.body = body;
  }
  return await r.loadString();
}

async function call(plug, service, action, args = {}, seconds = 8) {
  const type = `urn:Belkin:service:${service}:1`;
  const inner = Object.entries(args).map(([k, v]) => `<${k}>${esc(v)}</${k}>`).join("");
  const body = `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${type}">${inner}</u:${action}></s:Body></s:Envelope>`;
  const path = service === "WiFiSetup" ? "WiFiSetup1" : service + "1";
  const xml = await send(`${plug.base}/upnp/control/${path}`, body,
    { "Content-Type": "text/xml", "SOAPACTION": `"${type}#${action}"` }, seconds);
  if (/<(\w+:)?Fault>/.test(xml)) throw new Error("The plug refused " + action);
  return xml;
}

async function find(ip, ports = PORTS, seconds = 4) {
  for (const port of ports) {
    try {
      const base = `http://${ip}:${port}`;
      const xml = await send(base + "/setup.xml", null, null, seconds);
      const name = tag(xml, "friendlyName");
      if (name && /Belkin/i.test(xml)) return { ip, base, name, udn: tag(xml, "UDN"), rtos: tag(xml, "rtos") === "1", iot: tag(xml, "iot") === "1" };
    } catch (e) {}
  }
  return null;
}

const turn = (plug, on) => call(plug, "basicevent", "SetBinaryState", { BinaryState: on ? 1 : 0 });

// ---------- saved plugs ----------
function load() {
  try { return JSON.parse(Keychain.get(STORE)); } catch (e) { return START.map(ip => ({ ip })); }
}
function save(found) {
  const list = load();
  for (const p of found) {
    const old = list.find(x => x.udn === p.udn) || list.find(x => !x.udn && x.ip === p.ip);
    if (old) Object.assign(old, { ip: p.ip, udn: p.udn, name: p.name });
    else list.push({ ip: p.ip, udn: p.udn, name: p.name });
  }
  Keychain.set(STORE, JSON.stringify(list));
}

// ---------- Wi-Fi password encryption the plug expects (MD5 key, AES-128-CBC) ----------
const bytes = s => [...unescape(encodeURIComponent(s))].map(c => c.charCodeAt(0));

function base64(b) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
    out += A[n >> 18] + A[(n >> 12) & 63] + (i + 1 < b.length ? A[(n >> 6) & 63] : "=") + (i + 2 < b.length ? A[n & 63] : "=");
  }
  return out;
}

function md5(input) {
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const m = [...input, 0x80];
  while (m.length % 64 !== 56) m.push(0);
  const bits = input.length * 8;
  for (let i = 0; i < 8; i++) m.push(i < 4 ? (bits >>> (8 * i)) & 255 : 0);
  let h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let o = 0; o < m.length; o += 64) {
    let [a, b, c, d] = h;
    for (let i = 0; i < 64; i++) {
      const r = i >> 4;
      const f = [(b & c) | (~b & d), (d & b) | (~d & c), b ^ c ^ d, c ^ (b | ~d)][r];
      const g = [i, (5 * i + 1) % 16, (3 * i + 5) % 16, (7 * i) % 16][r];
      const w = m[o + 4 * g] | (m[o + 4 * g + 1] << 8) | (m[o + 4 * g + 2] << 16) | (m[o + 4 * g + 3] << 24);
      const k = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296);
      const x = (a + f + k + w) | 0;
      const s = S[4 * r + (i % 4)];
      a = d; d = c; c = b;
      b = (b + ((x << s) | (x >>> (32 - s)))) | 0;
    }
    h = [h[0] + a, h[1] + b, h[2] + c, h[3] + d].map(v => v | 0);
  }
  return h.flatMap(v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24]);
}

const dbl = x => ((x << 1) ^ (x & 0x80 ? 0x11b : 0)) & 255;
const SBOX = (() => {
  const box = [0x63];
  let p = 1, q = 1;
  do {
    p = p ^ dbl(p);
    q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255;
    if (q & 0x80) q ^= 0x09;
    const r = n => ((q << n) | (q >> (8 - n))) & 255;
    box[p] = q ^ r(1) ^ r(2) ^ r(3) ^ r(4) ^ 0x63;
  } while (p !== 1);
  return box;
})();

function aesCbc(data, key, iv) {
  const w = [...key];
  for (let i = 16, rc = 1; i < 176; i += 4) {
    let t = w.slice(i - 4, i);
    if (i % 16 === 0) { t = [t[1], t[2], t[3], t[0]].map(x => SBOX[x]); t[0] ^= rc; rc = dbl(rc); }
    for (let j = 0; j < 4; j++) w[i + j] = w[i - 16 + j] ^ t[j];
  }
  const pad = 16 - (data.length % 16);
  const src = [...data, ...Array(pad).fill(pad)];
  const out = [];
  let prev = iv;
  for (let o = 0; o < src.length; o += 16) {
    let s = src.slice(o, o + 16).map((x, i) => x ^ prev[i] ^ w[i]);
    for (let round = 1; round <= 10; round++) {
      s = s.map((_, i) => SBOX[s[(i + 4 * (i % 4)) % 16]]);
      if (round < 10) {
        const t = [];
        for (let c = 0; c < 16; c += 4) {
          const all = s[c] ^ s[c + 1] ^ s[c + 2] ^ s[c + 3];
          for (let j = 0; j < 4; j++) t[c + j] = s[c + j] ^ all ^ dbl(s[c + j] ^ s[c + ((j + 1) % 4)]);
        }
        s = t;
      }
      s = s.map((x, i) => x ^ w[16 * round + i]);
    }
    out.push(...s);
    prev = s;
  }
  return out;
}

function lock(password, meta, method) {
  const [mac, serial] = meta.split("|");
  const key = mac.slice(0, 6) + serial + mac.slice(6, 12) + (method === 2 ? "b3{8t;80dIN{ra83eC1s?M70?683@2Yf" : "");
  const enc = base64(aesCbc(bytes(password), md5(bytes(key + key.slice(0, 8))), bytes(key.slice(0, 16))));
  const hex = n => n.toString(16).padStart(2, "0");
  return method === 2 ? enc : enc + hex(enc.length) + hex(password.length);
}

// ---------- screens ----------
async function ask(title, message, actions, cancel = "Cancel") {
  const a = new Alert();
  a.title = title;
  if (message) a.message = message;
  actions.forEach(x => a.addAction(x));
  if (cancel) a.addCancelAction(cancel);
  return await a.presentSheet();
}
async function say(title, message) {
  const a = new Alert();
  a.title = title;
  a.message = String(message);
  a.addAction("OK");
  await a.present();
}

function parseNetworks(text) {
  const best = {};
  for (const line of text.split("\n").slice(1)) {
    const cols = line.trim().replace(/,$/, "").split("|");
    if (cols.length < 4 || !cols[0]) continue;
    const net = { ssid: cols[0], channel: cols[1].trim(), signal: parseInt(cols[2]) || 0, security: cols[cols.length - 1].trim() };
    if (!best[net.ssid] || net.signal > best[net.ssid].signal) best[net.ssid] = net;
  }
  return Object.values(best).sort((a, b) => b.signal - a.signal);
}

// Step 1, on the current Wi-Fi: ask the plug to forget its network and open its hotspot.
async function startMove(plugs) {
  if (!plugs.length) {
    return say("Put the plug in setup mode", "Hold the plug's button for about 5 seconds while it is plugged in, until the light blinks white and orange. Then join the Wi-Fi network named Wemo.Mini.xxx in iPhone Settings and run this script again.");
  }
  const i = await ask("Which plug should move?", "It will leave this Wi-Fi and stay offline until you finish the setup.", plugs.map(p => p.name));
  if (i < 0) return;
  let answer = "";
  try { answer = await call(plugs[i], "basicevent", "ReSetup", { Reset: 5 }, 15); }
  catch (e) { if (/refused/.test(String(e))) return say("The plug refused", "Use its button instead: hold it for about 5 seconds until the light blinks white and orange."); }
  await say("Next step", `Wait about a minute until the light on ${plugs[i].name} blinks white and orange. If it does not, hold its button for 5 seconds.\n\nThen open iPhone Settings, Wi-Fi, and join the network named Wemo.Mini.xxx. If the iPhone says there is no internet, choose to keep using it.\n\nCome back and run this script again.`);
}

// Step 2, on the plug's hotspot: pick the new network and send its password.
async function finishMove(plug) {
  const nets = parseNetworks(tag(await call(plug, "WiFiSetup", "GetApList", {}, 25), "ApList") || "");
  if (!nets.length) return say("No networks found", "The plug did not see any Wi-Fi networks. Run this again.");
  const i = await ask("Connect " + plug.name + " to", "Networks this plug can see (2.4 GHz only)", nets.map(n => n.ssid));
  if (i < 0) return;
  const net = nets[i];
  if (!net.security.includes("/")) return say("Not supported", "The plug cannot use this network's security type. Set that Wi-Fi to WPA2 and try again.");
  let [auth, encrypt] = net.security.split("/");
  if (!["NONE", "AES", "TKIPAES"].includes(encrypt)) return say("Not supported", "This network uses " + encrypt + ". Set it to WPA2 (AES) and try again.");

  let password = "", meta = "";
  if (encrypt === "NONE") auth = "OPEN";
  else {
    const a = new Alert();
    a.title = "Password for " + net.ssid;
    a.message = "Sent only to the plug. It is not saved on this phone.";
    a.addSecureTextField("Wi-Fi password");
    a.addAction("Connect");
    a.addCancelAction("Cancel");
    if (await a.present() < 0) return;
    password = a.textFieldValue(0);
    if (password.length < 8) return say("Password too short", "The plug needs at least 8 characters.");
    meta = tag(await call(plug, "metainfo", "GetMetaInfo"), "MetaInfo");
  }

  // Firmware versions differ in how they expect the password, so try the likely way first.
  const methods = encrypt === "NONE" ? [0] : plug.rtos && !plug.iot ? [2, 1] : [1, 2];
  let sent = false, lost = false;
  for (const method of methods) {
    const args = { ssid: net.ssid, auth, password: method ? lock(password, meta, method) : "", encrypt, channel: net.channel };
    for (let n = 0; n < 2; n++) {
      try { await call(plug, "WiFiSetup", "ConnectHomeNetwork", args); sent = true; } catch (e) { if (/refused/.test(String(e))) break; }
      await wait(150);
    }
    let misses = 0;
    for (let t = 0; t < 25; t++) {
      await wait(1000);
      let status = null;
      try { status = tag(await call(plug, "WiFiSetup", "GetNetworkStatus", {}, 4), "NetworkStatus"); misses = 0; }
      catch (e) { if (++misses >= 3) { lost = true; break; } }
      if (status === "1") {
        try { await call(plug, "WiFiSetup", "CloseSetup"); } catch (e) {}
        try { await call(plug, "basicevent", "SetSetupDoneStatus"); } catch (e) {}
        return say("Connected", `${plug.name} joined ${net.ssid}.\n\nNow put this iPhone on ${net.ssid}, run this script and choose Find plugs. The plug will have a new address.`);
      }
      if (status === "2") return say("Password too short", "The plug rejected that password. Run this again.");
    }
    if (lost) break;
  }
  if (lost && sent) return say("Probably connected", `The plug closed its hotspot, which usually means it joined ${net.ssid}. Put this iPhone on ${net.ssid}, run this script and choose Find plugs.\n\nIf the plug's light still blinks orange, rejoin its hotspot and try again.`);
  return say("Did not connect", "Check the password and that the network is 2.4 GHz with WPA2, then run this again.");
}

async function rename(plugs) {
  if (!plugs.length) return;
  const i = plugs.length === 1 ? 0 : await ask("Rename which plug?", "", plugs.map(p => p.name));
  if (i < 0) return;
  const a = new Alert();
  a.title = "Rename " + plugs[i].name;
  a.message = "The new name is stored on the plug itself.";
  a.addTextField("New name", plugs[i].name);
  a.addAction("Save");
  a.addCancelAction("Cancel");
  if (await a.present() < 0) return;
  const name = a.textFieldValue(0).trim().replace(/\s+/g, " ");
  if (!name || name.length > 30) return say("Check the name", "Use 1 to 30 characters.");
  await call(plugs[i], "basicevent", "ChangeFriendlyName", { FriendlyName: name });
  const stored = tag(await call(plugs[i], "basicevent", "GetFriendlyName"), "FriendlyName");
  await say(stored === name ? "Renamed" : "Not changed", "The plug is now called " + stored + ".");
}

async function findPlugs() {
  const first = load()[0];
  const a = new Alert();
  a.title = "Find plugs";
  a.message = "Enter the first three numbers of this iPhone's IP address. See Settings, Wi-Fi, then the i next to your network.";
  a.addTextField("192.168.1", first ? first.ip.split(".").slice(0, 3).join(".") : "");
  a.addAction("Search");
  a.addCancelAction("Cancel");
  if (await a.present() < 0) return;
  const net = a.textFieldValue(0).trim().split(".").slice(0, 3).join(".");
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(net)) return say("Check the numbers", "It should look like 192.168.1");
  const found = [];
  for (let n = 1; n < 255; n += 32) {
    const batch = [];
    for (let k = n; k < Math.min(n + 32, 255); k++) batch.push(find(`${net}.${k}`, [49152, 49153], 2));
    found.push(...(await Promise.all(batch)).filter(Boolean));
  }
  save(found);
  await say(found.length ? "Found " + found.length : "Nothing found", found.map(p => `${p.name}: ${p.ip}`).join("\n") || "Check that this iPhone is on the same Wi-Fi as the plugs.");
}

// ---------- run ----------
async function main() {
  const input = args.shortcutParameter;
  if (input) { // from Shortcuts, for example "192.168.1.50 on"
    const [ip, word] = String(input).trim().toLowerCase().split(/\s+/);
    const plug = await find(ip);
    if (!plug) throw new Error("No Wemo answered at " + ip);
    await turn(plug, word === "on");
    return;
  }
  const setup = await find(HOTSPOT, PORTS, 2);
  if (setup) {
    if (await ask("Plug in setup mode", setup.name + " is ready to join a Wi-Fi network.", ["Choose a network"]) === 0) await finishMove(setup);
    return;
  }
  while (true) {
    const plugs = (await Promise.all(load().map(p => find(p.ip)))).filter(Boolean);
    save(plugs);
    const actions = plugs.flatMap(p => [p.name + " ON", p.name + " OFF"]);
    while (true) {
      const i = await ask("Wemo", plugs.length ? "" : "No plugs answered. Check Wi-Fi, or choose Find plugs.", [...actions, "Rename a plug", "Move a plug to another Wi-Fi", "Find plugs"], "Done");
      if (i < 0) return;
      if (i === actions.length) { await rename(plugs); break; }
      if (i === actions.length + 1) return await startMove(plugs);
      if (i === actions.length + 2) { await findPlugs(); break; }
      try { await turn(plugs[Math.floor(i / 2)], i % 2 === 0); } catch (e) { await say("That did not work", e); }
    }
  }
}
try { await main(); } catch (e) { await say("Something went wrong", e); }
Script.complete();
