/* Contrat Maudit — progression et flags (partagé par toutes les pages) */
const MAUDIT = (() => {
  const KEY = "maudit_progress_v1";
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function load() { try { return JSON.parse(store.get(KEY, "{}")) || {}; } catch (e) { return {}; } }
  const progress = load();
  progress.flags = progress.flags || [];
  const save = () => store.set(KEY, JSON.stringify(progress));

  const FLAGS = [
    { id: "L0", name: "Niveau 0 — Le Grimoire", pts: 50 },
    { id: "L1", name: "Niveau 1 — Le Majordome", pts: 100 },
    { id: "L2", name: "Niveau 2 — La Pièce Maudite", pts: 150 },
    { id: "L3", name: "Niveau 3 — La Banque des Âmes", pts: 200 },
    { id: "L4", name: "Niveau 4 — L'Oracle Aveugle", pts: 300 },
    { id: "L5", name: "Niveau 5 — La Roulette du Trésorier", pts: 250 },
    { id: "B1", name: "Bonus — La clé oubliée", pts: 25 },
    { id: "B2", name: "Bonus — Le pense-bête", pts: 50 },
    { id: "B3", name: "Bonus — Les mots gravés", pts: 75 }
  ];

  async function sha256(s) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  function decrypt(id, key) {
    const raw = atob(CM_DATA.enc[id]), k = "necropolis:" + key; let out = "";
    for (let i = 0; i < raw.length; i++) out += String.fromCharCode(raw.charCodeAt(i) ^ k.charCodeAt(i % k.length));
    return out;
  }
  function record(id) { if (!progress.flags.includes(id)) { progress.flags.push(id); save(); return true; } return false; }
  async function submitFlag(txt) {
    const h = await sha256(txt.trim());
    const hit = Object.entries(CM_DATA.hashes).find(([, v]) => v === h);
    if (!hit) return { ok: false };
    const id = hit[0], fresh = record(id);
    return { ok: true, id, already: !fresh, meta: FLAGS.find(f => f.id === id) };
  }
  const has = id => progress.flags.includes(id);
  const score = () => FLAGS.filter(f => has(f.id)).reduce((a, f) => a + f.pts, 0);
  const total = FLAGS.reduce((a, f) => a + f.pts, 0);
  function reset() { store.del(KEY); for (let i = 0; i < 6; i++) store.del("maudit_code_L" + i); location.reload(); }
  return { store, progress, FLAGS, submitFlag, decrypt, record, has, score, total, reset };
})();
