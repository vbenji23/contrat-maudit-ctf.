/* Contrat Maudit — logique de la page de niveau */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const { fmt, short } = CM;

  const hm = /sceau-(\d+)/.exec(location.hash || "");
  const n = Math.max(0, Math.min(CM_LEVELS.length - 1, parseInt(hm ? hm[1] : (new URLSearchParams(location.search).get("n") || "0"), 10) || 0));
  window.addEventListener("hashchange", () => location.reload());
  const L = CM_LEVELS[n];
  const CODE_KEY = "maudit_code_" + L.id;

  const LESSONS = {
    L0: "<b>À retenir :</b> <code>private</code> limite l'accès depuis les autres contrats, pas la lecture de la blockchain. Tout l'état d'un contrat (et les arguments des transactions) est public. Un secret ne se stocke jamais en clair on-chain : on utilise un schéma <i>commit-reveal</i>, une signature vérifiée par <code>ecrecover</code>, ou on garde le secret hors chaîne.",
    L1: "<b>À retenir :</b> <code>tx.origin</code> désigne celui qui a signé la transaction, pas l'appelant direct. Tout contrat appelé par la victime peut donc agir « en son nom ». Pour l'autorisation, on utilise toujours <code>msg.sender</code> (et un modèle comme <code>Ownable</code>).",
    L2: "<b>À retenir :</b> avant Solidity 0.8, les entiers débordaient sans erreur. C'est exactement la faille <i>batchOverflow</i> du jeton BEC (avril 2018), qui a fait suspendre plusieurs plateformes d'échange. Correctifs : compiler en ≥ 0.8 (calculs vérifiés), ou SafeMath sur les anciennes versions — et se méfier des blocs <code>unchecked { }</code>.",
    L3: "<b>À retenir :</b> appeler un contrat inconnu lui rend la main. Il faut suivre le schéma <i>Checks → Effects → Interactions</i> : mettre <code>soldes[msg.sender] = 0</code> AVANT l'envoi, et/ou ajouter un verrou <code>nonReentrant</code> (OpenZeppelin ReentrancyGuard). Solidity 0.8 ne protège PAS de la réentrance.",
    L4: "<b>À retenir :</b> un prix « spot » lu dans un seul pool se manipule le temps d'une transaction, surtout avec un prêt flash (capital quasi illimité, sans garantie). Les protocoles sérieux utilisent des oracles décentralisés (Chainlink) ou des moyennes dans le temps (TWAP), et bornent les variations de prix.",
    L5: "<b>À retenir :</b> rien n'est aléatoire sur une blockchain déterministe — <code>blockhash</code>, <code>block.timestamp</code>, <code>msg.sender</code> sont connus de tout contrat exécuté dans la même transaction (et en partie des producteurs de blocs). Pour de l'aléa, on utilise un oracle à preuve vérifiable (Chainlink VRF) ou un commit-reveal."
  };

  /* ---------- en-tête / textes ---------- */
  document.title = `Contrat Maudit — ${L.title}`;
  $("lvnav-top").innerHTML = `<a href="index.html">Accueil</a>` + CM_LEVELS.map((l, i) =>
    `<a href="level.html#sceau-${i}" class="${i === n ? "on" : ""}" title="${esc(l.title)}">${MAUDIT.has(l.id) ? "✔" : ""}${i}</a>`).join("") +
    `<a href="docs.html">Console</a><span class="score-pill" id="pill">${MAUDIT.score()} pts</span>`;
  $("lvtag").textContent = `Sceau ${n} · ${L.vuln} · ${L.pts} pts`;
  $("lvtitle").textContent = L.title;
  $("lvintro").innerHTML = L.intro + `<p style="color:var(--muted);font-size:.88em">Référence : ${esc(L.swc)}</p>`;
  $("lvgoal").textContent = L.objective;
  if (n > 0) $("prev").href = `level.html#sceau-${n - 1}`; else $("prev").style.visibility = "hidden";
  if (n < CM_LEVELS.length - 1) { $("next").href = `level.html#sceau-${n + 1}`; $("mnext").href = `level.html#sceau-${n + 1}`; }
  else { $("next").href = "index.html#flags"; $("next").textContent = "Retour aux flags →"; $("mnext").href = "index.html#flags"; $("mnext").textContent = "Voir mes flags →"; }

  /* ---------- sources Solidity ---------- */
  const TOK = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*")|\b(tx\.origin|msg\.sender|msg\.value|block\.timestamp|block\.number|blockhash|keccak256|abi\.encodePacked)\b|\b(pragma|solidity|contract|interface|function|external|public|private|internal|view|payable|returns|return|require|constructor|event|emit|mapping|if|for|while|immutable|constant|calldata|memory|true|false|receive|ether|hex)\b|\b(address|uint256|uint8|uint|bool|bytes32|bytes|string|IERC20|IOracle|IAirdrop|IEmprunteurFlash)\b|\b(\d[\d_]*(?:e\d+)?|0x[0-9a-fA-F]+)\b/g;
  function highlight(src) {
    let out = "", last = 0, m;
    TOK.lastIndex = 0;
    while ((m = TOK.exec(src))) {
      out += esc(src.slice(last, m.index));
      const cls = m[1] ? "c" : m[2] ? "s" : m[3] ? "f" : m[4] ? "k" : m[5] ? "ty" : "n";
      out += `<span class="${cls}">${esc(m[0])}</span>`;
      last = TOK.lastIndex;
    }
    return out + esc(src.slice(last));
  }
  function showSource(i) {
    $("source").innerHTML = highlight(L.sources[i].code);
    [...$("tabs").children].forEach((b, j) => b.classList.toggle("on", i === j));
  }
  $("tabs").innerHTML = L.sources.map((s, i) => `<button data-i="${i}">${esc(s.name)}</button>`).join("");
  $("tabs").addEventListener("click", e => { if (e.target.dataset.i) showSource(+e.target.dataset.i); });
  showSource(0);

  /* ---------- indices ---------- */
  $("hints").innerHTML = L.hints.map((h, i) => `<div class="hint"><button>🕯 Révéler l'indice ${i + 1}</button><p>${esc(h)}</p></div>`).join("");
  $("hints").addEventListener("click", e => { if (e.target.tagName === "BUTTON") e.target.parentElement.classList.add("open"); });

  /* ---------- sortie console ---------- */
  const out = $("out");
  function write(kind, text) {
    const d = document.createElement("div");
    d.className = kind; d.textContent = text;
    out.appendChild(d);
    while (out.children.length > 600) out.removeChild(out.firstChild);
    out.scrollTop = out.scrollHeight;
  }
  const say = (k, m) => write(k === "bot" ? "bot" : k === "err" ? "err" : "log", m);

  /* ---------- chaîne ---------- */
  let game, wonShown = MAUDIT.has(L.id);
  function boot(silent) {
    game = CM_CONSOLE.startLevel(L, say);
    game.ch.onTx = info => {
      if (info.ok) {
        write("tx", `✔ bloc #${info.block} · ${info.describe}`);
        const shown = info.logs.slice(0, 6);
        shown.forEach(l => write("ev", `↳ ${game.ch.nameOf(l.address)} · ${l.event} ${short(Object.values(l.data))}`));
        if (info.logs.length > shown.length) write("ev", `↳ … ${info.logs.length - shown.length} autres événements (voir logs())`);
      } else {
        write("fail", `✘ bloc #${info.block} · ${info.describe}\n   ↳ revert : ${info.error && info.error.message} (toute la transaction est annulée)`);
      }
    };
    if (!silent) write("sys", "— Chaîne réinitialisée : tous les contrats ont été redéployés. —");
    refresh();
  }

  function refresh() {
    const { ch, ctx } = game;
    const rows = [];
    const seen = new Set();
    const addRow = a => {
      if (seen.has(a)) return; seen.add(a);
      const o = ch.account(a);
      rows.push(`<tr class="${a === ctx.player ? "you" : ""}"><td>${esc(ch.nameOf(a))}${o.code ? " <span style='color:var(--muted)'>📜</span>" : ""}</td><td class="addr" data-a="${a}" title="Cliquer pour copier">${a.slice(0, 10)}…${a.slice(-6)}</td><td class="eth">${fmt(o.balance)}</td></tr>`);
    };
    (ctx.watch || []).forEach(nm => addRow(ch.byName.get(nm)));
    for (const [a, o] of ch.acc) if (o.code) addRow(a);
    $("state").innerHTML = rows.join("");
    $("blockinfo").textContent = `bloc #${ch.block.number} · ${new Date(Number(ch.block.timestamp) * 1000).toISOString().slice(11, 19)} UTC`;
    const st = L.check(ch, ctx);
    $("lvstatus").innerHTML = st.rows.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join("");
    $("objective").classList.toggle("won", st.won || MAUDIT.has(L.id));
    return st;
  }
  $("state").addEventListener("click", e => {
    const a = e.target.dataset && e.target.dataset.a;
    if (a) { navigator.clipboard && navigator.clipboard.writeText(a).catch(() => {}); write("sys", "Adresse copiée : " + a); }
  });

  /* ---------- victoire ---------- */
  function win() {
    const flag = MAUDIT.decrypt(L.id, L.key);
    const fresh = MAUDIT.record(L.id);
    $("mtitle").textContent = `${L.title} : brisé`;
    $("mtext").textContent = fresh ? `+${L.pts} points. Les fonds sont à l'abri… pour l'instant.` : "Vous aviez déjà brisé ce sceau.";
    $("mflag").textContent = flag;
    $("mlesson").innerHTML = LESSONS[L.id] || "";
    $("modal").classList.add("show");
    const pill = $("pill"); if (pill) pill.textContent = MAUDIT.score() + " pts";
  }
  $("badge").addEventListener("click", win);
  $("mclose").addEventListener("click", () => $("modal").classList.remove("show"));
  $("modal").addEventListener("click", e => { if (e.target.id === "modal") $("modal").classList.remove("show"); });
  $("mflag").addEventListener("click", () => { navigator.clipboard && navigator.clipboard.writeText($("mflag").textContent).catch(() => {}); $("mflag").style.borderColor = "var(--ok)"; });

  /* ---------- éditeur ---------- */
  const ta = $("code");
  ta.value = MAUDIT.store.get(CODE_KEY, L.skeleton);
  ta.addEventListener("input", () => MAUDIT.store.set(CODE_KEY, ta.value));
  ta.addEventListener("keydown", e => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); return; }
    if (e.key === "Tab") {
      e.preventDefault();
      const s = ta.selectionStart, en = ta.selectionEnd;
      ta.value = ta.value.slice(0, s) + "  " + ta.value.slice(en);
      ta.selectionStart = ta.selectionEnd = s + 2;
      MAUDIT.store.set(CODE_KEY, ta.value);
    }
  });

  function run() {
    write("sys", "▶ exécution…");
    try {
      const r = CM_CONSOLE.runCode(ta.value, game.api);
      if (r !== undefined) write("log", "⇐ " + CM_CONSOLE.show(r));
    } catch (e) {
      if (e && e.name === "Revert") write("err", "Script interrompu : la transaction ci-dessus a été annulée.");
      else write("err", `${e && e.name || "Erreur"} : ${e && e.message}`);
    }
    const st = refresh();
    if (st.won && !wonShown) { wonShown = true; win(); }
  }
  $("run").addEventListener("click", run);
  $("skel").addEventListener("click", () => {
    const b = $("skel");
    if (ta.value !== L.skeleton && !b.dataset.armed) {
      b.dataset.armed = "1"; b.textContent = "Écraser mon code ?";
      setTimeout(() => { delete b.dataset.armed; b.textContent = "Code de départ"; }, 3000);
      return;
    }
    delete b.dataset.armed; b.textContent = "Code de départ";
    ta.value = L.skeleton; MAUDIT.store.set(CODE_KEY, ta.value);
  });
  $("clear").addEventListener("click", () => { out.innerHTML = ""; });
  $("reset").addEventListener("click", () => { boot(false); wonShown = MAUDIT.has(L.id); });

  boot(true);
  write("sys", `Chaîne prête · vous êtes « Vous » (${game.ctx.player}). Écrivez votre code ci-dessus puis Ctrl+Entrée.`);
})();
