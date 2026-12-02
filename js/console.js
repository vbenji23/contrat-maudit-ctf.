/* Contrat Maudit — la console d'attaque : API exposée au joueur */
(function (G) {
  "use strict";
  const { Contract, U, ether, fmt, abi, addr } = G.CM;

  function show(v) {
    if (typeof v === "bigint") return v.toString() + "n";
    if (v && typeof v === "object" && typeof v.__address === "string") return v.__address;
    if (typeof v === "object" && v !== null) {
      try { return JSON.stringify(v, (k, x) => typeof x === "bigint" ? x.toString() + "n" : x, 1).replace(/\n\s*/g, " "); }
      catch (e) { return String(v); }
    }
    return String(v);
  }

  /** Construit l'environnement de la console pour une chaîne et un niveau. */
  function buildAPI(ch, ctx, out) {
    const player = ctx.player;
    const log = (...a) => out("log", a.map(show).join(" "));
    const api = {
      player,
      Contract,
      ether, fmt, abi, keccak256: G.keccak256,
      log,
      console: { log, info: log, warn: log, error: (...a) => out("err", a.map(show).join(" ")) },
      at(target, value = 0n) { return ch.proxy(player, addr(target), U(value)); },
      deploy(Klass, opts = {}) {
        if (Array.isArray(opts)) opts = { args: opts };
        const a = ch.deployTx(player, Klass, U(opts.value || 0n), opts.args || [], opts.name || (Klass && Klass.name));
        return ch.proxy(player, a, 0n);
      },
      send(to, value) { return ch.sendTx(player, addr(to), null, [], U(value)); },
      balance(a) { return ch.account(addr(a)).balance; },
      storageAt(a, slot) { return ch.storageAt(a, slot); },
      blockhash(n) { return ch.blockhash(n); },
      logs(filter) {
        const f = filter === undefined ? null : addr(filter);
        return ch.logs.filter(l => !f || l.address === f).map(l => ({ bloc: l.block, contrat: ch.nameOf(l.address), event: l.event, data: l.data }));
      },
      accounts() {
        const r = [];
        for (const [a, o] of ch.acc) r.push({ nom: ch.nameOf(a), adresse: a, eth: fmt(o.balance), contrat: !!o.code });
        return r;
      },
      block: Object.freeze({
        get number() { return ch.block.number; },
        get timestamp() { return ch.block.timestamp; }
      })
    };
    return api;
  }

  /** Exécute le code du joueur. Retourne la valeur finale (ou lève l'erreur). */
  function runCode(code, api) {
    const names = Object.keys(api), values = names.map(k => api[k]);
    const fn = new Function(...names, '"use strict";\n' + code);
    return fn(...values);
  }

  /** Crée une chaîne neuve pour un niveau. */
  function startLevel(level, out = () => {}) {
    const ch = new G.CM.Chain();
    const ctx = level.setup(ch);
    ch.postTx = from => { if (from === ctx.player && level.afterTx) level.afterTx(ch, ctx, m => out("bot", m)); };
    return { ch, ctx, api: buildAPI(ch, ctx, out) };
  }

  G.CM_CONSOLE = { buildAPI, runCode, show, startLevel };
})(typeof window !== "undefined" ? window : globalThis);
