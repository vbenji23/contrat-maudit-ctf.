# ⛓️ Contrat Maudit — CTF blockchain / smart contracts

> Vorag, le développeur de Nécropolis Finance, a disparu en laissant six contrats et plus de 900 ETH.
> Les Fossoyeurs prévoient de tout vider à minuit. Vous passez avant eux.

**Contrat Maudit** est un CTF de **sécurité des smart contracts**. Il y a six contrats Solidity vulnérables, à exploiter un par un pour vider la trésorerie du protocole fictif *Nécropolis Finance*.

Tout tourne dans le navigateur, sur une **blockchain simulée** en JavaScript. Pas de MetaMask, pas de nœud, pas de vrai ETH. Vous lisez le code Solidity, puis vous attaquez depuis une **console** où vous écrivez et déployez vos propres contrats d'attaque.

## 🎮 Jouer

- En ligne : activer GitHub Pages sur la branche `main`, site est en ligne sur https://vbenji23.github.io/contrat-maudit-ctf./
- En local : ouvrir `index.html`, ou lancer `python3 -m http.server 8000` puis aller sur http://localhost:8000

## 🗺️ Les six sceaux

| # | Niveau | Vulnérabilité | Référence |
|---|--------|---------------|-----------|
| 0 | Le Grimoire | Variable `private` lisible dans le stockage | SWC-136 |
| 1 | Le Majordome | Authentification par `tx.origin` (phishing par contrat) | SWC-115 |
| 2 | La Pièce Maudite | Dépassement d'entier en Solidity 0.7 (type *batchOverflow* BEC, 2018) | SWC-101 |
| 3 | La Banque des Âmes | Réentrance (type *The DAO*, 2016) | SWC-107 |
| 4 | L'Oracle Aveugle | Oracle de prix manipulable + prêt flash | DeFi |
| 5 | La Roulette du Trésorier | Aléa prévisible on-chain | SWC-120 |

En plus des niveaux, **3 flags bonus** sont cachés : dans le site, dans le stockage d'un contrat et dans les événements de la chaîne.

**9 flags · 1 200 points** · format `MAUDIT{...}`

## 🛠️ Technique

- HTML / CSS / JavaScript pur, sans dépendance ni build
- **Chaîne simulée** (`js/chain.js`) : comptes et soldes, blocs, `msg.sender` / `msg.value` / `tx.origin`, appels imbriqués jusqu'à 1024 niveaux, `revert` qui annule toute la transaction, événements, slots de stockage, `blockhash`
- Arithmétique **uint256** fidèle : vérifiée pour les contrats 0.8, modulo 2²⁵⁶ pour les contrats 0.7
- **keccak256** réimplémenté en JS pur (`js/keccak.js`), identique à celui d'Ethereum
- Chaque contrat Solidity affiché a un « jumeau » JavaScript qui reproduit exactement sa logique
- Flags vérifiés par empreinte SHA-256 (Web Crypto API), progression dans le `localStorage`

## 📚 Ce que le CTF fait pratiquer

- Lire l'état brut d'un contrat (slots, événements)
- Écrire des contrats d'attaque : `receive()`, callbacks, contrat intermédiaire
- Mener une attaque DeFi en une transaction avec un prêt flash
- Retenir les correctifs : Checks-Effects-Interactions, `msg.sender`, Solidity ≥ 0.8, oracles TWAP/Chainlink, Chainlink VRF

## ⚠️ Fair-play

Tout est côté client : lire les fichiers `js/` donne les réponses. Le jeu consiste à lire le **Solidity** et à attaquer depuis la **console**, comme sur une vraie chaîne.

---
Projet pédagogique réalisé par **Benjamin Vincenti** — Guardia Cybersecurity School.
Nécropolis Finance, Vorag, Ilda et les Fossoyeurs sont entièrement fictifs.
