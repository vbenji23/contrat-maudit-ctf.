/* Contrat Maudit — les six contrats du protocole Nécropolis.
 * Chaque niveau = sources Solidity affichées + jumeau JavaScript exécuté par la chaîne simulée.
 * ⚠️ Lire ce fichier pour trouver les solutions, c'est se voler soi-même le plaisir du hack.
 */
(function (G) {
  "use strict";
  const { Contract, U, ether, fmt, CK, WR, abi, addr, bytes32, hex32, ZERO32 } = G.CM;
  const E = n => ether(n);

  /* ===================================================================== */
  /* Jetons ERC-20 (version 0.7 non vérifiée / version 0.8 vérifiée)         */
  /* ===================================================================== */
  function makeToken(M) {
    return class extends Contract {
      static views = ["balanceOf", "allowance", "totalSupply", "symbol", "decimals"];
      constructor(sym, supply) {
        super();
        this.sym = sym; this.total = U(supply);
        this.bal = new Map([[this.msg.sender, this.total]]);
        this.allow = new Map();
      }
      symbol() { return this.sym; }
      decimals() { return 18n; }
      totalSupply() { return this.total; }
      balanceOf(a) { return this.bal.get(addr(a)) || 0n; }
      allowance(o, s) { return this.allow.get(addr(o) + "|" + addr(s)) || 0n; }
      transfer(to, value) {
        to = addr(to); value = U(value);
        const me = this.msg.sender;
        this.require(this.balanceOf(me) >= value, "Solde insuffisant");
        this.bal.set(me, M.sub(this.balanceOf(me), value));
        this.bal.set(to, M.add(this.balanceOf(to), value));
        this.emit("Transfer", { from: me, to, value });
        return true;
      }
      approve(spender, value) {
        spender = addr(spender); value = U(value);
        this.allow.set(this.msg.sender + "|" + spender, value);
        return true;
      }
      transferFrom(from, to, value) {
        from = addr(from); to = addr(to); value = U(value);
        const k = from + "|" + this.msg.sender;
        this.require(this.balanceOf(from) >= value, "Solde insuffisant");
        this.require((this.allow.get(k) || 0n) >= value, "Pas autorise (approve manquant)");
        this.bal.set(from, M.sub(this.balanceOf(from), value));
        this.bal.set(to, M.add(this.balanceOf(to), value));
        this.allow.set(k, M.sub(this.allow.get(k), value));
        this.emit("Transfer", { from, to, value });
        return true;
      }
    };
  }

  /* ===================================================================== */
  /* NIVEAU 0 — Le Grimoire                                                */
  /* ===================================================================== */
  const txt32 = s => "0x" + [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, "0")).join("").padEnd(64, "0");
  const INCANTATION = txt32("Par les os de Vorag, ouvre-toi");
  const NOTES = (() => { const k = "Vorag"; const h = "1b2e27252e0214010d572230413e09661b2d1257091f005011621b411c"; let s = ""; for (let i = 0; i < h.length; i += 2) s += String.fromCharCode(parseInt(h.substr(i, 2), 16) ^ k.charCodeAt((i / 2) % k.length)); return s; })();

  class Grimoire extends Contract {
    static payable = ["constructor"];
    static views = ["creeLe", "gardien", "scelle"];
    constructor(incantation, notes) {
      super();
      this.creeLe_ = this.block.timestamp;
      this.gardien_ = this.msg.sender;
      this.incantation = bytes32(incantation);
      this.notesDuGardien = bytes32(notes);
      this.scelle_ = true;
    }
    creeLe() { return this.creeLe_; }
    gardien() { return this.gardien_; }
    scelle() { return this.scelle_; }
    briserLeSceau(mot) {
      this.require(bytes32(mot) === this.incantation, "Mauvaise incantation");
      this.scelle_ = false;
      this.sendValue(this.msg.sender, this.balance);
    }
    _storage() {
      return [hex32(this.creeLe_), "0x" + "0".repeat(24) + this.gardien_.slice(2), this.incantation, this.notesDuGardien, hex32(this.scelle_ ? 1n : 0n)];
    }
  }

  const SRC_GRIMOIRE = `// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

/// @title  Le Grimoire de Vorag
/// @notice Premier sceau de Nécropolis. Seul celui qui connaît
///         l'incantation peut le briser… et repartir avec son contenu.
contract Grimoire {
    uint256 public creeLe;              // date de création
    address public gardien;             // Vorag
    bytes32 private incantation;        // 🔒 « private » : personne ne peut la lire… non ?
    bytes32 private notesDuGardien;     // pense-bête personnel de Vorag
    bool    public scelle = true;

    constructor(bytes32 _incantation, bytes32 _notes) payable {
        creeLe = block.timestamp;
        gardien = msg.sender;
        incantation = _incantation;
        notesDuGardien = _notes;
    }

    function briserLeSceau(bytes32 mot) external {
        require(mot == incantation, "Mauvaise incantation");
        scelle = false;
        payable(msg.sender).transfer(address(this).balance);
    }
}`;

  /* ===================================================================== */
  /* NIVEAU 1 — Le Majordome (tx.origin)                                   */
  /* ===================================================================== */
  class CoffreDeVorag extends Contract {
    static payable = ["constructor", "receive"];
    static views = ["owner"];
    constructor() { super(); this.owner_ = this.msg.sender; }
    owner() { return this.owner_; }
    transferer(to, montant) {
      to = addr(to); montant = U(montant);
      this.require(this.tx.origin === this.owner_, "Tu n'es pas Vorag");
      this.sendValue(to, montant);
      this.emit("Transfert", { to, montant });
    }
    receive() {}
  }
  class BureauDesAirdrops extends Contract {
    static views = ["majordome", "enAttente", "nbEnAttente"];
    constructor(majordome) { super(); this.majordome_ = addr(majordome); this.file = []; }
    majordome() { return this.majordome_; }
    nbEnAttente() { return BigInt(this.file.length); }
    enAttente(i) { i = Number(U(i)); this.require(i < this.file.length, "Index hors limites"); return this.file[i]; }
    signaler(airdrop) { airdrop = addr(airdrop); this.file.push(airdrop); this.emit("AirdropSignale", { airdrop, par: this.msg.sender }); }
    prochain() {
      this.require(this.msg.sender === this.majordome_, "Reserve au Majordome");
      this.require(this.file.length > 0, "Rien en attente");
      return this.file.pop();
    }
  }

  const SRC_COFFRE = `// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

/// @title  Coffre personnel de Vorag
/// @notice Vorag a confié la gestion de son coffre à son bot, « le Majordome ».
///         Le Majordome est un compte externe (EOA) : c'est lui l'owner.
contract CoffreDeVorag {
    address public owner;

    constructor() payable {
        owner = msg.sender;
    }

    /// Seul l'owner peut sortir des fonds… vérifié avec soin. Enfin, presque.
    function transferer(address payable to, uint256 montant) external {
        require(tx.origin == owner, "Tu n'es pas Vorag");
        to.transfer(montant);
    }

    receive() external payable {}
}`;
  const SRC_BUREAU = `// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

interface IAirdrop {
    function claim() external;
}

/// @title  Bureau des airdrops
/// @notice Le Majordome adore les jetons gratuits. N'importe qui peut lui
///         signaler un airdrop : à chaque nouveau bloc, son bot les réclame.
contract BureauDesAirdrops {
    address public majordome;
    address[] public enAttente;

    constructor(address _majordome) { majordome = _majordome; }

    function signaler(address airdrop) external {
        enAttente.push(airdrop);
    }

    function prochain() external returns (address a) {
        require(msg.sender == majordome, "Reserve au Majordome");
        require(enAttente.length > 0, "Rien en attente");
        a = enAttente[enAttente.length - 1];
        enAttente.pop();
    }
}

/* ---- Script du bot (hors chaîne), exécuté après chaque bloc ----
 *   while (bureau.nbEnAttente() > 0) {
 *       address a = bureau.prochain();      // tx envoyée par le Majordome
 *       IAirdrop(a).claim();                // tx envoyée par le Majordome
 *   }
 */`;

  /* ===================================================================== */
  /* NIVEAU 2 — La Pièce Maudite (overflow)                                */
  /* ===================================================================== */
  const Token07 = makeToken(WR);
  class PieceMaudite extends Token07 {
    batchTransfer(receivers, value) {
      if (!Array.isArray(receivers)) throw new G.CM.Revert("receivers doit être un tableau d'adresses");
      receivers = receivers.map(addr); value = U(value);
      const me = this.msg.sender;
      const cnt = BigInt(receivers.length);
      const amount = WR.mul(cnt, value);
      this.require(cnt > 0n && cnt <= 20n, "1 a 20 destinataires");
      this.require(value > 0n && this.balanceOf(me) >= amount, "Solde insuffisant");
      this.bal.set(me, WR.sub(this.balanceOf(me), amount));
      for (const r of receivers) this.bal.set(r, WR.add(this.balanceOf(r), value));
      this.emit("BatchTransfer", { from: me, cnt, value });
      return true;
    }
  }
  class Comptoir extends Contract {
    static payable = ["constructor", "receive"];
    static views = ["ame", "TAUX"];
    constructor(ame) { super(); this.ame_ = addr(ame); }
    ame() { return this.ame_; }
    TAUX() { return 1000n; }
    vendre(montantAme) {
      montantAme = U(montantAme);
      this.require(this.at(this.ame_).transferFrom(this.msg.sender, this.address, montantAme), "transferFrom");
      const paiement = CK.div(montantAme, 1000n);
      this.sendValue(this.msg.sender, paiement);
      this.emit("Vente", { vendeur: this.msg.sender, montantAme, paiement });
    }
    receive() {}
  }
  const SRC_PIECE = `// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.7.6;   // ⚠️ avant 0.8 : aucune vérification automatique des débordements

/// @title  La Pièce Maudite — jeton ERC-20 « AME » du protocole Nécropolis
contract PieceMaudite {
    string  public constant symbol = "AME";
    uint8   public constant decimals = 18;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    constructor(uint256 supply) {
        balanceOf[msg.sender] = supply;
        totalSupply = supply;
    }

    function transfer(address to, uint256 value) public returns (bool) {
        require(balanceOf[msg.sender] >= value, "Solde insuffisant");
        balanceOf[msg.sender] -= value;
        balanceOf[to] += value;
        return true;
    }

    function approve(address spender, uint256 value) public returns (bool) {
        allowance[msg.sender][spender] = value;
        return true;
    }

    function transferFrom(address from, address to, uint256 value) public returns (bool) {
        require(balanceOf[from] >= value, "Solde insuffisant");
        require(allowance[from][msg.sender] >= value, "Pas autorise");
        balanceOf[from] -= value;
        balanceOf[to] += value;
        allowance[from][msg.sender] -= value;
        return true;
    }

    /// @notice Distribue \`value\` jetons à chacun des destinataires (1 à 20).
    ///         Pratique pour les airdrops ! Vorag l'a écrite un soir de pleine lune.
    function batchTransfer(address[] calldata receivers, uint256 value) external returns (bool) {
        uint256 cnt = receivers.length;
        uint256 amount = cnt * value;
        require(cnt > 0 && cnt <= 20, "1 a 20 destinataires");
        require(value > 0 && balanceOf[msg.sender] >= amount, "Solde insuffisant");

        balanceOf[msg.sender] -= amount;
        for (uint256 i = 0; i < cnt; i++) {
            balanceOf[receivers[i]] += value;
        }
        return true;
    }
}`;
  const SRC_COMPTOIR = `// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;   // celui-ci est compilé en 0.8 : calculs vérifiés

interface IERC20 {
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}

/// @title  Le Comptoir — rachète vos AME contre de l'ETH
/// @notice Taux fixe : 1 000 AME = 1 ETH. Le Comptoir ne pose pas de questions.
contract Comptoir {
    IERC20  public immutable ame;
    uint256 public constant TAUX = 1000;

    constructor(IERC20 _ame) payable { ame = _ame; }

    /// Pensez à appeler ame.approve(comptoir, montant) avant !
    function vendre(uint256 montantAme) external {
        require(ame.transferFrom(msg.sender, address(this), montantAme), "transferFrom");
        uint256 paiement = montantAme / TAUX;
        payable(msg.sender).transfer(paiement);
    }

    receive() external payable {}
}`;

  /* ===================================================================== */
  /* NIVEAU 3 — La Banque des Âmes (réentrance)                            */
  /* ===================================================================== */
  const MEMO = "0x" + [..."TUFVRElUe2wzc18zdjNudHNfczBudF8zdDNybjNsc30="].map(c => c.charCodeAt(0).toString(16)).join("");
  class BanqueDesAmes extends Contract {
    static payable = ["deposer"];
    static views = ["soldes", "soldeTotal"];
    constructor() { super(); this.soldes_ = new Map(); this.emit("Memo", { data: MEMO }); }
    soldes(a) { return this.soldes_.get(addr(a)) || 0n; }
    soldeTotal() { return this.balance; }
    deposer() {
      const s = this.msg.sender;
      this.soldes_.set(s, CK.add(this.soldes(s), this.msg.value));
      this.emit("Depot", { qui: s, montant: this.msg.value });
    }
    retirer() {
      const s = this.msg.sender;
      const montant = this.soldes(s);
      this.require(montant > 0n, "Rien a retirer");
      this.sendValue(s, montant);          // (bool ok,) = msg.sender.call{value: montant}(""); require(ok);
      this.soldes_.set(s, 0n);
      this.emit("Retrait", { qui: s, montant });
    }
  }
  const SRC_BANQUE = `// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

/// @title  La Banque des Âmes
/// @notice Les fidèles de Nécropolis y déposent leurs ETH.
///         « Compilée en 0.8, donc sûre », répétait Vorag.
contract BanqueDesAmes {
    mapping(address => uint256) public soldes;

    event Memo(bytes data);

    constructor() {
        emit Memo(hex"…");   // note laissée par Vorag lors du déploiement
    }

    function deposer() external payable {
        soldes[msg.sender] += msg.value;
    }

    function retirer() external {
        uint256 montant = soldes[msg.sender];
        require(montant > 0, "Rien a retirer");

        (bool ok, ) = msg.sender.call{value: montant}("");
        require(ok, "Echec de l'envoi");

        soldes[msg.sender] = 0;
    }

    function soldeTotal() external view returns (uint256) {
        return address(this).balance;
    }
}`;

  /* ===================================================================== */
  /* NIVEAU 4 — L'Oracle Aveugle (manipulation d'oracle + prêt flash)      */
  /* ===================================================================== */
  const Token08 = makeToken(CK);
  class Ombre extends Token08 {}
  class PoolOmbre extends Contract {
    static payable = ["constructor", "acheterOmbre"];
    static views = ["ombre", "reserveEth", "reserveOmbre", "prixOmbre"];
    constructor(ombre) { super(); this.ombre_ = addr(ombre); this.rE = this.msg.value; this.rO = 0n; }
    ombre() { return this.ombre_; }
    reserveEth() { return this.rE; }
    reserveOmbre() { return this.rO; }
    amorcer(montant) {
      montant = U(montant);
      this.require(this.rO === 0n, "Deja amorce");
      this.at(this.ombre_).transferFrom(this.msg.sender, this.address, montant);
      this.rO = montant;
    }
    acheterOmbre() {
      const v = this.msg.value;
      this.require(v > 0n, "Envoie des ETH");
      const sortie = CK.sub(this.rO, CK.div(CK.mul(this.rE, this.rO), CK.add(this.rE, v)));
      this.rE = CK.add(this.rE, v); this.rO = CK.sub(this.rO, sortie);
      this.at(this.ombre_).transfer(this.msg.sender, sortie);
      this.emit("Achat", { qui: this.msg.sender, eth: v, ombre: sortie });
      return sortie;
    }
    vendreOmbre(montant) {
      montant = U(montant);
      this.at(this.ombre_).transferFrom(this.msg.sender, this.address, montant);
      const sortie = CK.sub(this.rE, CK.div(CK.mul(this.rE, this.rO), CK.add(this.rO, montant)));
      this.rO = CK.add(this.rO, montant); this.rE = CK.sub(this.rE, sortie);
      this.sendValue(this.msg.sender, sortie);
      this.emit("Vente", { qui: this.msg.sender, ombre: montant, eth: sortie });
      return sortie;
    }
    prixOmbre() { return CK.div(CK.mul(this.rE, G.CM.WEI), this.rO); }
  }
  class PretSurGage extends Contract {
    static payable = ["constructor"];
    static views = ["ombre", "oracle", "gages", "dettes", "valeurGage"];
    constructor(ombre, oracle) { super(); this.ombre_ = addr(ombre); this.oracle_ = addr(oracle); this.gages_ = new Map(); this.dettes_ = new Map(); }
    ombre() { return this.ombre_; }
    oracle() { return this.oracle_; }
    gages(a) { return this.gages_.get(addr(a)) || 0n; }
    dettes(a) { return this.dettes_.get(addr(a)) || 0n; }
    deposerGage(montant) {
      montant = U(montant);
      this.at(this.ombre_).transferFrom(this.msg.sender, this.address, montant);
      this.gages_.set(this.msg.sender, CK.add(this.gages(this.msg.sender), montant));
    }
    valeurGage(qui) { return CK.div(CK.mul(this.gages(qui), this.at(this.oracle_).prixOmbre()), G.CM.WEI); }
    emprunter(montant) {
      montant = U(montant);
      const s = this.msg.sender;
      this.dettes_.set(s, CK.add(this.dettes(s), montant));
      this.require(CK.mul(this.dettes(s), 2n) <= this.valeurGage(s), "Gage insuffisant");
      this.sendValue(s, montant);
      this.emit("Emprunt", { qui: s, montant });
    }
  }
  class PreteurFlash extends Contract {
    static payable = ["constructor", "receive"];
    static views = [];
    constructor() { super(); }
    pretFlash(montant) {
      montant = U(montant);
      const avant = this.balance;
      this.require(montant <= avant, "Liquidite insuffisante");
      this.at(this.msg.sender, montant).executerPret(montant);
      this.require(this.balance >= CK.add(avant, CK.div(montant, 1000n)), "Pret non rembourse");
      this.emit("PretFlash", { qui: this.msg.sender, montant });
    }
    receive() {}
  }
  const SRC_POOL = `// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

interface IERC20 {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}

/// @title  Pool ETH <-> OMBRE (produit constant x * y = k, sans frais)
contract PoolOmbre {
    IERC20  public immutable ombre;
    uint256 public reserveEth;
    uint256 public reserveOmbre;

    constructor(IERC20 _ombre) payable {
        ombre = _ombre;
        reserveEth = msg.value;
    }

    function amorcer(uint256 montant) external {
        require(reserveOmbre == 0, "Deja amorce");
        ombre.transferFrom(msg.sender, address(this), montant);
        reserveOmbre = montant;
    }

    /// Envoie des ETH, reçois des OMBRE
    function acheterOmbre() external payable returns (uint256 sortie) {
        require(msg.value > 0, "Envoie des ETH");
        sortie = reserveOmbre - (reserveEth * reserveOmbre) / (reserveEth + msg.value);
        reserveEth += msg.value;
        reserveOmbre -= sortie;
        ombre.transfer(msg.sender, sortie);
    }

    /// Envoie des OMBRE (approve d'abord), reçois des ETH
    function vendreOmbre(uint256 montant) external returns (uint256 sortie) {
        ombre.transferFrom(msg.sender, address(this), montant);
        sortie = reserveEth - (reserveEth * reserveOmbre) / (reserveOmbre + montant);
        reserveOmbre += montant;
        reserveEth -= sortie;
        payable(msg.sender).transfer(sortie);
    }

    /// Prix « spot » d'1 OMBRE, en wei
    function prixOmbre() external view returns (uint256) {
        return reserveEth * 1e18 / reserveOmbre;
    }
}`;
  const SRC_PRET = `// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

interface IERC20 { function transferFrom(address, address, uint256) external returns (bool); }
interface IOracle { function prixOmbre() external view returns (uint256); }

/// @title  Prêt sur gage de Nécropolis
/// @notice Déposez des OMBRE, empruntez jusqu'à 50 % de leur valeur en ETH.
///         Le prix vient directement du pool : « la source la plus fraîche », dixit Vorag.
contract PretSurGage {
    IERC20  public immutable ombre;
    IOracle public immutable oracle;
    mapping(address => uint256) public gages;
    mapping(address => uint256) public dettes;

    constructor(IERC20 _ombre, IOracle _oracle) payable {
        ombre = _ombre;
        oracle = _oracle;
    }

    function deposerGage(uint256 montant) external {
        ombre.transferFrom(msg.sender, address(this), montant);
        gages[msg.sender] += montant;
    }

    function valeurGage(address qui) public view returns (uint256) {
        return gages[qui] * oracle.prixOmbre() / 1e18;
    }

    function emprunter(uint256 montant) external {
        dettes[msg.sender] += montant;
        require(dettes[msg.sender] * 2 <= valeurGage(msg.sender), "Gage insuffisant");
        payable(msg.sender).transfer(montant);
    }
}`;
  const SRC_FLASH = `// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

interface IEmprunteurFlash {
    function executerPret(uint256 montant) external payable;
}

/// @title  Prêteur flash
/// @notice Empruntez autant d'ETH que vous voulez, sans garantie…
///         à condition de tout rendre (+ 0,1 %) avant la fin de la transaction.
contract PreteurFlash {
    constructor() payable {}

    function pretFlash(uint256 montant) external {
        uint256 avant = address(this).balance;
        require(montant <= avant, "Liquidite insuffisante");

        IEmprunteurFlash(msg.sender).executerPret{value: montant}(montant);

        require(address(this).balance >= avant + montant / 1000, "Pret non rembourse");
    }

    /// Remboursement : renvoyez simplement les ETH au contrat
    receive() external payable {}
}`;

  /* ===================================================================== */
  /* NIVEAU 5 — La Roulette du Trésorier (aléa prévisible)                 */
  /* ===================================================================== */
  class RouletteDuTresorier extends Contract {
    static payable = ["constructor", "jouer", "receive"];
    static views = [];
    constructor() { super(); }
    jouer(numero) {
      numero = U(numero, 8);
      this.require(this.msg.value === E(1), "Mise : exactement 1 ETH");
      this.require(numero <= 36n, "Numero entre 0 et 36");
      const h = keccak256(abi.encodePacked(["bytes32", "uint256", "address"],
        [this.blockhash(this.block.number - 1n), this.block.timestamp, this.msg.sender]));
      const tirage = BigInt(h) % 37n;
      const gagne = numero === tirage;
      this.emit("Partie", { joueur: this.msg.sender, numero, tirage, gagne });
      if (gagne) {
        let gain = E(36);
        if (gain > this.balance) gain = this.balance;
        this.sendValue(this.msg.sender, gain);
      }
    }
    receive() {}
  }
  const SRC_ROULETTE = `// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

/// @title  La Roulette du Trésorier — dernier verrou de Nécropolis
/// @notice Toute la trésorerie du protocole dort ici.
///         Mise : 1 ETH. Trouvez le bon numéro (0 à 36) : la trésorerie paie 36 ETH.
///         « Personne ne peut prédire un keccak256 », ricanait Vorag.
contract RouletteDuTresorier {
    event Partie(address joueur, uint8 numero, uint8 tirage, bool gagne);

    constructor() payable {}

    function jouer(uint8 numero) external payable {
        require(msg.value == 1 ether, "Mise : exactement 1 ETH");
        require(numero <= 36, "Numero entre 0 et 36");

        uint8 tirage = uint8(uint256(keccak256(abi.encodePacked(
            blockhash(block.number - 1),
            block.timestamp,
            msg.sender
        ))) % 37);

        bool gagne = (numero == tirage);
        emit Partie(msg.sender, numero, tirage, gagne);

        if (gagne) {
            uint256 gain = 36 ether;
            if (gain > address(this).balance) gain = address(this).balance;  // on vide la caisse
            payable(msg.sender).transfer(gain);
        }
    }

    receive() external payable {}
}`;

  /* ===================================================================== */
  /* Définition des niveaux                                                */
  /* ===================================================================== */
  const LEVELS = [
    {
      id: "L0", n: 0, title: "Le Grimoire", vuln: "Données « private » sur la blockchain", pts: 50, key: "grimoire",
      swc: "SWC-136 · Données privées non chiffrées",
      intro: `<p>Premier sceau de Nécropolis : un grimoire qui contient <b>5 ETH</b>. Il s'ouvre avec une incantation que Vorag a rangée dans une variable <code>private</code>.</p>
<p>Ce niveau sert aussi de tutoriel. Lisez le contrat, testez la console (<kbd>Ctrl</kbd>+<kbd>Entrée</kbd>), et ouvrez la <a href="docs.html" target="_blank">documentation de la console</a>.</p>`,
      objective: "Briser le sceau et récupérer les 5 ETH du Grimoire.",
      sources: [{ name: "Grimoire.sol", code: SRC_GRIMOIRE }],
      setup(ch) {
        const vorag = ch.createEOA("Vorag", E(100));
        const player = ch.createEOA("Vous", E(1));
        ch.deployTx(vorag, Grimoire, E(5), [INCANTATION, txt32(NOTES)], "Grimoire");
        return { player, vorag, watch: ["Vous", "Grimoire"] };
      },
      check(ch, ctx) {
        const g = ch.byName.get("Grimoire"), b = ch.account(g).balance;
        const sealed = ch.account(g).code.scelle_;
        return { rows: [["Sceau", sealed ? "🔒 intact" : "🔓 brisé"], ["ETH dans le Grimoire", fmt(b)]], won: !sealed && b === 0n };
      },
      hints: [
        "Sur une blockchain, toutes les données sont publiques. « private » empêche seulement les AUTRES CONTRATS de lire la variable.",
        "Chaque variable d'état occupe un « slot » de 32 octets, dans l'ordre de déclaration : creeLe = slot 0, gardien = slot 1… La fonction storageAt(adresse, slot) lit n'importe quel slot.",
        "Lisez le slot de l'incantation, puis passez cette valeur (0x…) telle quelle à briserLeSceau()."
      ],
      skeleton: `// Bienvenue dans la console d'attaque ⛓️
// Chaque appel qui modifie l'état = une transaction envoyée depuis VOTRE compte.
const grimoire = at('Grimoire');

log('Gardien :', grimoire.gardien());
log('Scellé ?', grimoire.scelle());
log('Slot 0 :', storageAt(grimoire, 0));
`
    },
    {
      id: "L1", n: 1, title: "Le Majordome", vuln: "Authentification par tx.origin", pts: 100, key: "majordome",
      swc: "SWC-115 · Autorisation via tx.origin",
      intro: `<p>Vorag a confié son coffre personnel (<b>40 ETH</b>) à un bot : <b>le Majordome</b>. Seul le Majordome peut en sortir des fonds… et il a une faiblesse : il réclame automatiquement tous les <i>airdrops</i> qu'on lui signale.</p>`,
      objective: "Vider le CoffreDeVorag.",
      sources: [{ name: "CoffreDeVorag.sol", code: SRC_COFFRE }, { name: "BureauDesAirdrops.sol", code: SRC_BUREAU }],
      setup(ch) {
        const maj = ch.createEOA("Majordome", E(45));
        const player = ch.createEOA("Vous", E(1));
        ch.deployTx(maj, CoffreDeVorag, E(40), [], "CoffreDeVorag");
        ch.deployTx(maj, BureauDesAirdrops, 0n, [maj], "BureauDesAirdrops");
        return { player, maj, watch: ["Vous", "Majordome", "CoffreDeVorag"] };
      },
      afterTx(ch, ctx, say) {
        const bureau = ch.byName.get("BureauDesAirdrops");
        let guard = 0;
        while (ch.account(bureau).code.file.length > 0 && guard++ < 10) {
          let a;
          try { a = ch.sendTx(ctx.maj, bureau, "prochain", [], 0n); } catch (e) { break; }
          say(`🤵 Le Majordome réclame l'airdrop ${ch.nameOf(a)}…`);
          try { ch.sendTx(ctx.maj, a, "claim", [], 0n); say("🤵 « Merci pour ce cadeau ! »"); }
          catch (e) { say("🤵 « Hmm, cet airdrop ne fonctionne pas. » (" + e.message + ")"); }
        }
      },
      check(ch) {
        const c = ch.byName.get("CoffreDeVorag"), b = ch.account(c).balance;
        const bureau = ch.account(ch.byName.get("BureauDesAirdrops")).code;
        return { rows: [["ETH dans le coffre", fmt(b)], ["Airdrops en attente", String(bureau.file.length)]], won: b === 0n };
      },
      hints: [
        "tx.origin, c'est le compte externe qui a SIGNÉ la transaction, même si l'appel passe par dix contrats intermédiaires. msg.sender, c'est l'appelant direct.",
        "Si le Majordome appelle la fonction claim() d'un contrat que VOUS avez écrit, à l'intérieur de ce claim(), tx.origin vaut… le Majordome.",
        "Déployez un contrat dont claim() appelle CoffreDeVorag.transferer(votreAdresse, soldeDuCoffre), puis signalez-le au BureauDesAirdrops."
      ],
      skeleton: `// Un contrat d'attaque s'écrit comme une classe JavaScript.
// Voir docs.html pour la liste des outils disponibles (this.at, this.tx, this.balanceAt…)
class MonContrat extends Contract {
  constructor() {
    super();
    this.createur = this.msg.sender;   // votre adresse
  }
  claim() {
    log('claim() appelée ! msg.sender =', this.msg.sender, '| tx.origin =', this.tx.origin);
  }
}

const c = deploy(MonContrat);
log('Contrat déployé à', c.address);
`
    },
    {
      id: "L2", n: 2, title: "La Pièce Maudite", vuln: "Dépassement d'entier (Solidity < 0.8)", pts: 150, key: "piece",
      swc: "SWC-101 · Integer overflow / underflow",
      intro: `<p>Le jeton <b>AME</b> a été compilé avec une vieille version de Solidity. Le <b>Comptoir</b> rachète les AME au taux fixe de 1 000 AME pour 1 ETH, et il a <b>80 ETH</b> en caisse.</p>
<p>Vous n'avez pas un seul AME. Pas encore.</p>`,
      objective: "Vider le Comptoir de ses 80 ETH.",
      sources: [{ name: "PieceMaudite.sol", code: SRC_PIECE }, { name: "Comptoir.sol", code: SRC_COMPTOIR }],
      setup(ch) {
        const vorag = ch.createEOA("Vorag", E(100));
        const player = ch.createEOA("Vous", E(1));
        ch.createEOA("Fidèle", E(1));
        const ame = ch.deployTx(vorag, PieceMaudite, 0n, ["AME", E(1000000)], "PieceMaudite");
        ch.deployTx(vorag, Comptoir, E(80), [ame], "Comptoir");
        return { player, vorag, watch: ["Vous", "Comptoir"] };
      },
      check(ch, ctx) {
        const c = ch.byName.get("Comptoir"), b = ch.account(c).balance;
        const t = ch.account(ch.byName.get("PieceMaudite")).code;
        const mine = t.bal.get(ctx.player) || 0n;
        return { rows: [["ETH dans le Comptoir", fmt(b)], ["Vos AME", mine > 10n ** 30n ? "≈ " + mine.toString().length + " chiffres 🤯" : fmt(mine)]], won: b === 0n };
      },
      hints: [
        "En Solidity < 0.8, un uint256 qui dépasse 2²⁵⁶ − 1 repart silencieusement à 0 (comme un compteur kilométrique).",
        "Dans batchTransfer, regardez le calcul de amount = cnt * value. Que vaut 2 × 2²⁵⁵ modulo 2²⁵⁶ ? Et que vérifie le require ensuite ?",
        "Avec 2 destinataires DIFFÉRENTS et value = 2n ** 255n, amount = 0 : vous recevez 2²⁵⁵ AME. Ensuite approve(Comptoir, …) puis vendre exactement 80 000 AME (80 000 × 10¹⁸)."
      ],
      skeleton: `const ame = at('PieceMaudite');
const comptoir = at('Comptoir');

log('Vos AME :', ame.balanceOf(player));
log('Caisse du Comptoir :', fmt(balance(comptoir)), 'ETH');
log('2^256 - 1 =', 2n ** 256n - 1n);
`
    },
    {
      id: "L3", n: 3, title: "La Banque des Âmes", vuln: "Réentrance", pts: 200, key: "banque",
      swc: "SWC-107 · Reentrancy",
      intro: `<p>Les fidèles de Nécropolis ont déposé <b>30 ETH</b> dans la Banque des Âmes. Vous n'avez que <b>1 ETH</b>, mais vous avez le droit d'ouvrir un compte comme tout le monde.</p>
<p>Vorag est persuadé que Solidity 0.8 le protège de tout. Prouvez-lui le contraire — c'est la faille du piratage de <i>The DAO</i> en 2016.</p>`,
      objective: "Vider la Banque des Âmes.",
      sources: [{ name: "BanqueDesAmes.sol", code: SRC_BANQUE }],
      setup(ch) {
        const vorag = ch.createEOA("Vorag", E(10));
        const player = ch.createEOA("Vous", E(1));
        const bank = ch.deployTx(vorag, BanqueDesAmes, 0n, [], "BanqueDesAmes");
        for (const f of ["Fidèle Anna", "Fidèle Bastien", "Fidèle Chloé"]) {
          const a = ch.createEOA(f, E(12));
          ch.sendTx(a, bank, "deposer", [], E(10));
        }
        return { player, watch: ["Vous", "BanqueDesAmes"] };
      },
      check(ch) {
        const b = ch.account(ch.byName.get("BanqueDesAmes")).balance;
        return { rows: [["ETH dans la Banque", fmt(b)]], won: b === 0n };
      },
      hints: [
        "Regardez l'ORDRE des opérations dans retirer() : l'argent part AVANT que le solde soit remis à zéro.",
        "Quand la Banque vous envoie de l'ETH via call, si vous êtes un contrat, votre fonction receive() s'exécute… pendant que retirer() n'est pas fini.",
        "Un contrat qui dépose 1 ETH, appelle retirer(), et dont receive() rappelle retirer() tant que la Banque a encore ≥ 1 ETH. Pensez à récupérer le butin à la fin."
      ],
      skeleton: `class Attaquant extends Contract {
  constructor() {
    super();
    this.banque = this.at('BanqueDesAmes');
  }
  receive() {
    log('receive() : la banque contient encore', fmt(this.balanceAt('BanqueDesAmes')), 'ETH');
  }
}

const a = deploy(Attaquant);
log('Banque :', fmt(balance('BanqueDesAmes')), 'ETH');
`
    },
    {
      id: "L4", n: 4, title: "L'Oracle Aveugle", vuln: "Manipulation d'oracle + prêt flash", pts: 300, key: "oracle",
      swc: "Manipulation de prix (DeFi) · cf. bZx, Harvest, Mango Markets",
      intro: `<p>Le guichet de <b>Prêt sur gage</b> contient <b>500 ETH</b>. Il estime la valeur des jetons OMBRE en regardant <b>le prix instantané d'un seul pool</b>. Un <b>prêteur flash</b> met 1 000 ETH à disposition de n'importe qui, le temps d'une transaction.</p>
<p>Vous avez <b>10 ETH</b> et une calculatrice.</p>`,
      objective: "Vider le PretSurGage (et rembourser le prêt flash, sinon tout est annulé).",
      sources: [{ name: "PoolOmbre.sol", code: SRC_POOL }, { name: "PretSurGage.sol", code: SRC_PRET }, { name: "PreteurFlash.sol", code: SRC_FLASH }],
      setup(ch) {
        const vorag = ch.createEOA("Vorag", E(2000));
        const player = ch.createEOA("Vous", E(10));
        const ombre = ch.deployTx(vorag, Ombre, 0n, ["OMBRE", E(1000000)], "Ombre");
        const pool = ch.deployTx(vorag, PoolOmbre, E(100), [ombre], "PoolOmbre");
        ch.sendTx(vorag, ombre, "approve", [pool, E(10000)], 0n);
        ch.sendTx(vorag, pool, "amorcer", [E(10000)], 0n);
        ch.deployTx(vorag, PretSurGage, E(500), [ombre, pool], "PretSurGage");
        ch.deployTx(vorag, PreteurFlash, E(1000), [], "PreteurFlash");
        return { player, watch: ["Vous", "PoolOmbre", "PretSurGage", "PreteurFlash"] };
      },
      check(ch) {
        const pret = ch.account(ch.byName.get("PretSurGage")).balance;
        const pool = ch.account(ch.byName.get("PoolOmbre")).code;
        const prix = pool.rO ? pool.rE * G.CM.WEI / pool.rO : 0n;
        return { rows: [["ETH dans PretSurGage", fmt(pret)], ["Prix spot d'1 OMBRE", fmt(prix, 6) + " ETH"]], won: pret === 0n };
      },
      hints: [
        "prixOmbre() = reserveEth / reserveOmbre, lu à l'instant T. Si vous achetez massivement des OMBRE, le prix grimpe… pour toute la durée de la transaction.",
        "Il faut beaucoup d'ETH pour bouger le prix : c'est exactement ce que fournit le prêt flash. Votre contrat doit implémenter executerPret(montant) et tout faire DANS cette fonction.",
        "Dans executerPret : acheter des OMBRE avec les ETH empruntés → n'en déposer en gage que juste ce qu'il faut pour emprunter les 500 ETH → revendre le reste au pool → rembourser montant + montant/1000 au prêteur. Testez avec un emprunt de 900 ETH."
      ],
      skeleton: `const pool = at('PoolOmbre');
const ombre = at('Ombre');
log('Réserves du pool :', fmt(pool.reserveEth()), 'ETH /', fmt(pool.reserveOmbre()), 'OMBRE');
log('Prix d\\'1 OMBRE :', fmt(pool.prixOmbre(), 6), 'ETH');

class Emprunteur extends Contract {
  executerPret(montant) {
    log('Prêt flash reçu :', fmt(montant), 'ETH — mon solde :', fmt(this.balance));
    // … votre attaque ici …
    // remboursement : this.sendValue('PreteurFlash', montant + montant / 1000n);
  }
  receive() {}
}
`
    },
    {
      id: "L5", n: 5, title: "La Roulette du Trésorier", vuln: "Aléa prévisible", pts: 250, key: "roulette",
      swc: "SWC-120 · Weak sources of randomness",
      intro: `<p>Dernier verrou. La trésorerie de Nécropolis (<b>350 ETH</b>) dort dans une roulette. Une mise de 1 ETH, 1 chance sur 37, gain de 36 ETH. Vous avez <b>2 ETH</b>.</p>
<p>Les Fossoyeurs frappent à minuit. Il ne vous reste qu'une poignée de blocs.</p>`,
      objective: "Vider la RouletteDuTresorier.",
      sources: [{ name: "RouletteDuTresorier.sol", code: SRC_ROULETTE }],
      setup(ch) {
        const vorag = ch.createEOA("Vorag", E(400));
        const player = ch.createEOA("Vous", E(2));
        ch.deployTx(vorag, RouletteDuTresorier, E(350), [], "RouletteDuTresorier");
        return { player, watch: ["Vous", "RouletteDuTresorier"] };
      },
      check(ch) {
        const b = ch.account(ch.byName.get("RouletteDuTresorier")).balance;
        return { rows: [["Trésorerie", fmt(b) + " ETH"]], won: b === 0n };
      },
      hints: [
        "Une blockchain est déterministe : tous les nœuds doivent calculer le même résultat. Rien de ce que lit le contrat (blockhash, timestamp, msg.sender) n'est secret.",
        "Un contrat qui appelle jouer() dans la MÊME transaction voit exactement le même block.number, block.timestamp et blockhash. Il peut donc calculer le tirage avant de miser.",
        "Attention : msg.sender fait partie du calcul. Si c'est votre contrat qui joue, utilisez this.address. Et dans une même transaction, le tirage reste identique : vous pouvez rejouer en boucle."
      ],
      skeleton: `log('Bloc actuel :', block.number, '— timestamp :', block.timestamp);
log('blockhash du bloc actuel :', blockhash(block.number));

// Petit test : hacher des données comme le fait le contrat
const h = keccak256(abi.encodePacked(['bytes32', 'uint256', 'address'],
  [blockhash(block.number), block.timestamp, player]));
log('keccak256 =', h, '→ % 37 =', BigInt(h) % 37n);
`
    }
  ];

  G.CM_LEVELS = LEVELS;
  G.CM_CLASSES = { Grimoire, CoffreDeVorag, BureauDesAirdrops, PieceMaudite, Comptoir, BanqueDesAmes, Ombre, PoolOmbre, PretSurGage, PreteurFlash, RouletteDuTresorier };
})(typeof window !== "undefined" ? window : globalThis);
