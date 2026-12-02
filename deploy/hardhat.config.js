// Configuration de déploiement de Nécropolis Finance — NE PAS PUBLIER
// (Vorag, 23 déc. : "je retire ça du site demain, promis")
require("@nomicfoundation/hardhat-toolbox");

const DEPLOYER_PRIVATE_KEY = "0x449019e18aa4e97ed081601d64bfcf9439380f4fbc613764970e505bda44bce5"; // compte de Vorag
// rappel perso : MAUDIT{n3_j4m41s_publ13r_s4_cl3_pr1v33}

module.exports = {
  solidity: {
    compilers: [
      { version: "0.7.6" },   // PieceMaudite (j'ai la flemme de migrer)
      { version: "0.8.20" }
    ]
  },
  networks: {
    necropolis: {
      url: "https://rpc.necropolis.fi",
      chainId: 6660666,
      accounts: [DEPLOYER_PRIVATE_KEY]
    }
  }
};
