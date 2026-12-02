/* Contrat Maudit — blockchain simulée dans le navigateur.
 *
 * Ce n'est PAS une EVM : chaque contrat Solidity affiché a un jumeau en JavaScript
 * qui reproduit fidèlement sa logique (ordre des opérations, arithmétique uint256
 * vérifiée en 0.8 / non vérifiée en 0.7, tx.origin, msg.sender, appels externes…).
 */
(function (G) {
  "use strict";
  const MOD = 1n << 256n;
  const MAX_U256 = MOD - 1n;
  const WEI = 10n ** 18n;
  const ZERO_ADDR = "0x" + "0".repeat(40);
  const ZERO32 = "0x" + "0".repeat(64);

  class Revert extends Error {
    constructor(m) { super(m || "revert"); this.name = "Revert"; }
  }

  /* ---------- conversions ---------- */
  function U(x, bits = 256) {
    let v;
    if (typeof x === "bigint") v = x;
    else if (typeof x === "number" && Number.isInteger(x)) v = BigInt(x);
    else if (typeof x === "string" && /^(0x[0-9a-fA-F]+|\d+)$/.test(x.trim())) v = BigInt(x.trim());
    else if (typeof x === "boolean") v = x ? 1n : 0n;
    else throw new Revert(`Valeur invalide pour uint${bits} : ${String(x)}`);
    if (v < 0n) throw new Revert(`uint${bits} ne peut pas être négatif (${v})`);
    if (v >= (1n << BigInt(bits))) throw new Revert(`Valeur trop grande pour uint${bits}`);
    return v;
  }
  function ether(x) {
    const s = String(x).trim();
    if (!/^\d+(\.\d+)?$/.test(s)) throw new Error("ether() attend un nombre, ex. ether('1.5')");
    const [i, d = ""] = s.split(".");
    return BigInt(i) * WEI + BigInt((d + "0".repeat(18)).slice(0, 18));
  }
  function fmt(wei, dec = 4) {
    wei = BigInt(wei);
    const neg = wei < 0n; if (neg) wei = -wei;
    const i = wei / WEI, f = (wei % WEI).toString().padStart(18, "0").slice(0, dec).replace(/0+$/, "");
    const big = i.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return (neg ? "-" : "") + big + (f ? "," + f : "");
  }
  const hex32 = v => "0x" + BigInt(v).toString(16).padStart(64, "0");

  /* arithmétique uint256 : CK = Solidity >= 0.8 (vérifiée), WR = Solidity < 0.8 (modulo 2^256) */
  const PANIC = "Panic 0x11 : dépassement arithmétique (Solidity 0.8 annule la transaction)";
  const CK = {
    add(a, b) { const r = a + b; if (r > MAX_U256) throw new Revert(PANIC); return r; },
    sub(a, b) { if (b > a) throw new Revert(PANIC); return a - b; },
    mul(a, b) { const r = a * b; if (r > MAX_U256) throw new Revert(PANIC); return r; },
    div(a, b) { if (b === 0n) throw new Revert("Panic 0x12 : division par zéro"); return a / b; }
  };
  const WR = {
    add: (a, b) => (a + b) % MOD,
    sub: (a, b) => ((a - b) % MOD + MOD) % MOD,
    mul: (a, b) => (a * b) % MOD,
    div: CK.div
  };

  /* abi.encodePacked(types, values) -> hex */
  function encodePacked(types, values) {
    if (!Array.isArray(types) || !Array.isArray(values) || types.length !== values.length)
      throw new Error("abi.encodePacked(['type', …], [valeur, …])");
    let out = "0x";
    types.forEach((t, i) => {
      const v = values[i];
      let m;
      if (t === "address") out += addr(v).slice(2);
      else if (t === "bool") out += v ? "01" : "00";
      else if (t === "string") out += [...new TextEncoder().encode(String(v))].map(b => b.toString(16).padStart(2, "0")).join("");
      else if (t === "bytes") { const h = String(v); if (!/^0x([0-9a-fA-F]{2})*$/.test(h)) throw new Error("bytes : hex attendu"); out += h.slice(2).toLowerCase(); }
      else if ((m = /^bytes(\d+)$/.exec(t))) { const n = +m[1], h = String(v); if (!new RegExp("^0x[0-9a-fA-F]{" + n * 2 + "}$").test(h)) throw new Error(`${t} : ${n} octets en hex attendus`); out += h.slice(2).toLowerCase(); }
      else if ((m = /^uint(\d*)$/.exec(t))) { const bits = +(m[1] || 256); out += U(v, bits).toString(16).padStart(bits / 4, "0"); }
      else throw new Error("Type non géré par encodePacked : " + t);
    });
    return out;
  }
  const abi = { encodePacked };

  function addrFor(seed) { return "0x" + keccak256("necropolis:" + seed).slice(-40); }

  /* ---------- registre (pour accepter des noms à la place des adresses) ---------- */
  let CURRENT = null; // chaîne active (une seule par page)
  function addr(x) {
    if (x && typeof x === "object" && typeof x.__address === "string") return x.__address;
    if (typeof x === "string") {
      const s = x.trim();
      if (/^0x[0-9a-fA-F]{40}$/.test(s)) return s.toLowerCase();
      if (CURRENT && CURRENT.byName.has(s)) return CURRENT.byName.get(s);
    }
    throw new Revert("Adresse invalide : " + (typeof x === "string" ? x : typeof x));
  }
  function bytes32(x) {
    if (typeof x === "string" && /^0x[0-9a-fA-F]{64}$/.test(x)) return x.toLowerCase();
    throw new Revert("bytes32 attendu (0x + 64 caractères hex)");
  }

  const RESERVED = new Set(["constructor", "msg", "tx", "block", "balance", "address", "blockhash", "at",
    "sendValue", "require", "revert", "emit", "balanceAt", "toString", "valueOf", "storage", "__chain"]);

  /* ---------- contrat de base ---------- */
  class Contract {
    constructor() {
      const c = Contract.__ctx;
      if (!c) throw new Error("Un contrat se crée avec deploy(MaClasse, …), pas avec new");
      Object.defineProperty(this, "address", { value: c.address, enumerable: false });
      Object.defineProperty(this, "__chain", { value: c.chain, enumerable: false });
    }
    get msg() { return this.__chain.top().msg; }
    get tx() { return { origin: this.__chain.top().origin }; }
    get block() { return { number: this.__chain.block.number, timestamp: this.__chain.block.timestamp }; }
    get balance() { return this.__chain.account(this.address).balance; }
    balanceAt(a) { return this.__chain.account(addr(a)).balance; }
    blockhash(n) { return this.__chain.blockhash(n); }
    /** Référence vers un autre contrat ; les appels partent de CE contrat (msg.sender = this.address). */
    at(target, value = 0n) { return this.__chain.proxy(this.address, addr(target), U(value)); }
    /** Équivaut à (bool ok,) = to.call{value: montant}(""); require(ok); */
    sendValue(to, amount) { this.__chain.call(this.address, addr(to), null, [], U(amount)); return true; }
    require(cond, message) { if (!cond) throw new Revert(message || "require a échoué"); }
    revert(message) { throw new Revert(message || "revert"); }
    emit(name, data = {}) { this.__chain.emit(this.address, name, data); }
  }
  Contract.__ctx = null;

  /* ---------- la chaîne ---------- */
  class Chain {
    constructor() {
      this.acc = new Map();
      this.frames = [];
      this.block = { number: 18_000_000n, timestamp: 1798761600n }; // 1er janvier 2027, minuit
      this.logs = [];
      this.byName = new Map();   // nom -> adresse
      this.names = new Map();    // adresse -> nom
      this.nonces = new Map();
      this.calls = 0;
      this.txCount = 0;
      this.onTx = null;          // callback(résumé) pour l'interface
      CURRENT = this;
    }
    top() { if (!this.frames.length) throw new Error("Aucune exécution en cours"); return this.frames[this.frames.length - 1]; }
    account(a) { if (!this.acc.has(a)) this.acc.set(a, { balance: 0n, code: null }); return this.acc.get(a); }
    label(a, name) { this.names.set(a, name); this.byName.set(name, a); }
    nameOf(a) { return this.names.get(a) || (a.slice(0, 6) + "…" + a.slice(-4)); }
    blockhash(n) {
      n = U(n);
      const cur = this.frames.length ? this.block.number : this.block.number + 1n;
      if (n >= cur || n + 256n < cur) return ZERO32;
      return keccak256(encodePacked(["string", "uint256"], ["bloc-maudit", n]));
    }
    emit(address, name, data) { this.logs.push({ block: this.block.number, address, event: name, data }); }

    createEOA(name, balance = 0n) {
      const a = addrFor("eoa:" + name);
      this.account(a).balance = balance;
      this.label(a, name);
      return a;
    }

    /* ---- état : instantané / restauration (revert) ---- */
    snapshot() {
      const accs = new Map();
      for (const [a, o] of this.acc) {
        const st = {};
        if (o.code) for (const k of Object.keys(o.code)) {
          try { st[k] = structuredClone(o.code[k]); } catch (e) { st[k] = o.code[k]; }
        }
        accs.set(a, { balance: o.balance, code: o.code, st });
      }
      return { accs, logs: this.logs.length, nonces: new Map(this.nonces), names: new Map(this.names), byName: new Map(this.byName) };
    }
    restore(s) {
      this.acc = new Map();
      for (const [a, o] of s.accs) {
        if (o.code) {
          for (const k of Object.keys(o.code)) if (!(k in o.st)) delete o.code[k];
          for (const k of Object.keys(o.st)) {
            try { o.code[k] = structuredClone(o.st[k]); } catch (e) { o.code[k] = o.st[k]; }
          }
        }
        this.acc.set(a, { balance: o.balance, code: o.code });
      }
      this.logs.length = s.logs;
      this.nonces = s.nonces; this.names = s.names; this.byName = s.byName;
    }

    /* ---- exécution ---- */
    call(from, to, fn, args, value) {
      if (this.frames.length >= 1024) throw new Revert("Profondeur d'appel maximale atteinte (1024)");
      if (++this.calls > 50000) throw new Revert("Plus de gaz : trop d'appels dans une seule transaction");
      const fa = this.account(from), ta = this.account(to);
      if (value > 0n) {
        if (fa.balance < value) throw new Revert(`${this.nameOf(from)} n'a pas ${fmt(value)} ETH à envoyer`);
        fa.balance -= value; ta.balance += value;
      }
      const code = ta.code;
      if (!code) {
        if (fn) throw new Revert(`${fn}() appelée sur ${this.nameOf(to)}, qui n'est pas un contrat`);
        return undefined;
      }
      let name = fn;
      if (fn === null) {
        if (typeof code.receive === "function") name = "receive";
        else if (typeof code.fallback === "function") name = "fallback";
        else throw new Revert(`${this.nameOf(to)} ne peut pas recevoir d'ETH (pas de receive())`);
      } else if (RESERVED.has(fn) || fn.startsWith("_") || typeof code[fn] !== "function") {
        if (typeof code.fallback === "function") name = "fallback";
        else throw new Revert(`Fonction inconnue : ${this.nameOf(to)}.${fn}()`);
      }
      const C = code.constructor;
      if (value > 0n && C.payable && !C.payable.includes(name))
        throw new Revert(`${this.nameOf(to)}.${name}() n'est pas payable`);
      this.frames.push({ msg: { sender: from, value }, origin: this.frames.length ? this.top().origin : from });
      try {
        const r = code[name](...args);
        if (r && typeof r.then === "function") throw new Error("Les fonctions de contrat ne peuvent pas être async");
        return r;
      } finally { this.frames.pop(); }
    }

    create(from, Klass, value, args, name) {
      if (typeof Klass !== "function" || !(Klass.prototype instanceof Contract))
        throw new Error("deploy() attend une classe qui « extends Contract »");
      const n = this.nonces.get(from) || 0; this.nonces.set(from, n + 1);
      const a = addrFor("contrat:" + from + ":" + n);
      const fa = this.account(from), ta = this.account(a);
      if (value > 0n) {
        if (fa.balance < value) throw new Revert(`${this.nameOf(from)} n'a pas ${fmt(value)} ETH à envoyer`);
        fa.balance -= value; ta.balance += value;
      }
      this.frames.push({ msg: { sender: from, value }, origin: this.frames.length ? this.top().origin : from });
      Contract.__ctx = { address: a, chain: this };
      try { ta.code = new Klass(...args); }
      finally { Contract.__ctx = null; this.frames.pop(); }
      this.label(a, name || Klass.name || "Contrat");
      return a;
    }

    /** Une transaction envoyée par un compte externe (EOA) : nouveau bloc, annulée en entier si revert. */
    transact(from, run, describe) {
      const snap = this.snapshot();
      this.calls = 0;
      this.block.number += 1n; this.block.timestamp += 12n;
      this.frames = [];
      const logStart = this.logs.length;
      try {
        const r = run();
        this.txCount++;
        if (this.onTx) this.onTx({ ok: true, from, describe, block: this.block.number, logs: this.logs.slice(logStart) });
        this.runPost(from);
        return r;
      } catch (e) {
        this.restore(snap); this.frames = [];
        if (this.onTx) this.onTx({ ok: false, from, describe, block: this.block.number, error: e });
        this.runPost(from);
        throw e;
      }
    }
    runPost(from) {
      if (!this.postTx || this._inPost) return;
      this._inPost = true;
      try { this.postTx(from); } catch (e) { /* le bot ne doit jamais casser la partie */ }
      finally { this._inPost = false; }
    }
    sendTx(from, to, fn, args, value) {
      return this.transact(from, () => this.call(from, to, fn, args, value),
        (fn ? `${this.nameOf(to)}.${fn}(${args.map(short).join(", ")})` : `envoi à ${this.nameOf(to)}`) + (value > 0n ? ` {value: ${fmt(value)} ETH}` : ""));
    }
    deployTx(from, Klass, value, args, name) {
      return this.transact(from, () => this.create(from, Klass, value, args, name),
        `deploy ${name || Klass.name}(${args.map(short).join(", ")})` + (value > 0n ? ` {value: ${fmt(value)} ETH}` : ""));
    }
    /** Lecture (fonction view) : aucun bloc, aucune transaction. */
    view(from, to, fn, args) {
      const snap = this.snapshot();
      const saved = this.frames; this.frames = [];
      try { return this.call(from, to, fn, args, 0n); }
      finally { this.restore(snap); this.frames = saved; }
    }
    isView(to, fn) { const c = this.account(to).code; return !!(c && c.constructor.views && c.constructor.views.includes(fn)); }

    /** Proxy : contrat.fonction(args) ; depuis un EOA = transaction, depuis un contrat = appel interne. */
    proxy(from, to, value = 0n) {
      const chain = this;
      const target = {};
      return new Proxy(target, {
        get(_, prop) {
          if (prop === "__address" || prop === "address") return to;
          if (prop === "then") return undefined;
          if (prop === Symbol.toPrimitive || prop === "toString" || prop === "valueOf") return () => to;
          if (prop === "toJSON") return () => to;
          if (typeof prop === "symbol") return undefined;
          return (...args) => {
            if (chain.frames.length) return chain.call(from, to, prop, args, value);
            if (value === 0n && chain.isView(to, prop)) return chain.view(from, to, prop, args);
            return chain.sendTx(from, to, prop, args, value);
          };
        }
      });
    }
    storageAt(a, slot) {
      const c = this.account(addr(a)).code;
      const s = Number(U(slot));
      if (c && typeof c._storage === "function") { const arr = c._storage(); if (arr[s] !== undefined) return arr[s]; }
      return ZERO32;
    }
  }
  function short(v) {
    if (typeof v === "bigint") return v > 10n ** 15n ? fmt(v) + "e18" : v.toString();
    if (typeof v === "string" && /^0x[0-9a-f]{40}$/i.test(v)) return CURRENT ? CURRENT.nameOf(v.toLowerCase()) : v;
    if (typeof v === "string" && v.length > 20) return v.slice(0, 12) + "…";
    if (v && typeof v === "object" && v.__address) return CURRENT ? CURRENT.nameOf(v.__address) : v.__address;
    if (Array.isArray(v)) return "[" + v.map(short).join(", ") + "]";
    return String(v);
  }

  G.CM = { Chain, Contract, Revert, U, ether, fmt, hex32, CK, WR, abi, addr, bytes32, addrFor, short, MOD, MAX_U256, WEI, ZERO_ADDR, ZERO32 };
})(typeof window !== "undefined" ? window : globalThis);
