'use strict';
// Les nouveautés montrées une fois après une mise à jour (demandé le 2026-11-23) : quelques points par version, ceux
// qui changent quelque chose pour le joueur, en français. Ils sont traduits par les dictionnaires de l'interface
// (lifelegend/i18n, vérifié par tests/news.test.js). Le détail complet reste dans CHANGELOG.md. À écrire à chaque version
// publiée, la plus récente en premier. icon : une icône de l'interface (HI dans lifelegend/app.js).

const { compareVersions } = require('./update');

const NEWS = [
  {
    version: '1.4.7',
    items: [
      { icon: 'contract', title: 'Choisis tes crampons', text: 'Sous contrat avec une marque, choisis ta paire : LifeLegend peut l’écrire dans ta sauvegarde, jeu fermé. Deux marques peuvent se disputer ta signature, avec des objectifs et des primes comptés sur tes vrais matchs. Dans Dossier de carrière › Équipementier.' },
      { icon: 'hashtag', title: 'Kop à ta vraie mesure', text: 'Les supporters ont des noms du pays de leur club. Les tendances et la presse suivent ta notoriété : un débutant n’est plus en tête. Des comptes publient le onze, le score et le classement en image, et tu peux joindre une photo ou une vidéo à tes posts.' },
      { icon: 'swap', title: 'Change de carrière en deux clics', text: 'Clique sur ton nom, en haut à droite : toutes tes carrières sont là. LifeLegend ouvre celle que tu choisis et suit sa sauvegarde. Une ancienne carrière dont la sauvegarde a disparu se relit encore.' },
      { icon: 'mic', title: 'Dicte tes mails', text: 'Le bouton « Dicter » arrive dans Mails, pour répondre ou écrire un nouveau message au micro. Il marche avec Google Gemini.' },
      { icon: 'clock', title: 'Les buts à la bonne minute', text: 'Un but à la 97e pouvait s’afficher à la 53e. C’est corrigé, et tes matchs déjà enregistrés sont réparés quand leur feuille de match le permet. Un joueur que le jeu n’a pas noté ne compte plus pour 0 dans les moyennes.' },
      { icon: 'language', title: 'LifeLegend en néerlandais', text: 'Une neuvième langue, pour l’interface et pour tout ce que l’IA écrit. À choisir dans Réglages › Apparence. Tu parles néerlandais et une phrase te paraît bizarre ? Signale-la.' },
    ],
  },
  {
    version: '1.4.6',
    items: [
      { icon: 'film', title: 'Le film du match', text: 'Dans Scoreline, chaque match de ton club a sa frise : les buts, les changements, les cartons rouges. Et sur Kop, ton club publie le match en direct : clique sur la carte du score pour le revivre. Synchronise après chaque match, car le jeu ne garde les minutes des buts que pour le dernier.' },
      { icon: 'trophy', title: 'Le bon tour de coupe', text: 'L’IA pouvait se tromper de tour : un club qualifié pour la finale était annoncé en demi-finale. LifeLegend lit maintenant le vrai tour dans ta sauvegarde, et La Transversale et Scoreline l’affichent par son nom.' },
      { icon: 'back', title: 'Ta carrière d’avant LifeLegend', text: 'Tu jouais déjà avant d’installer LifeLegend ? Synchronise : il retrouve dans ta sauvegarde tes anciens clubs, tes matchs, buts et passes par club, tes titres et ta sélection. À voir dans Panthéon et dans Dossier.' },
      { icon: 'mic', title: 'La conférence dans sa propre fenêtre', text: 'La conférence d’avant-match et l’interview d’après-match peuvent s’ouvrir dans une fenêtre à part, à déplacer et à étirer. Pratique pour OBS si tu streames. Dans Réglages › Apparence › Conférence de presse.' },
    ],
  },
  {
    version: '1.4.5',
    items: [
      { icon: 'chat', title: 'Chacun a son avis sur toi', text: 'Ton entraîneur, tes coéquipiers, ton rival et tes supporters se souviennent de tes vrais matchs : une titularisation, un carton rouge, un grand soir. Leur avis change leur façon de te parler. À lire dans Dossier › Leur avis.' },
      { icon: 'photo', title: 'L’album de ta saison', text: 'Chaque saison a son album : tes chiffres, tes grands moments, ce que la presse et Kop ont dit de toi. À partir de deux saisons, toute ta carrière a le sien. Dans Panthéon › Album, à enregistrer en PDF ou à partager en image.' },
      { icon: 'trophy', title: 'La course aux récompenses', text: 'Meilleur joueur, meilleur buteur, meilleur passeur de ton championnat : suis ta place journée après journée dans Scoreline › Joueur › Récompenses. Si tu es dans la course, la presse et Kop en parlent.' },
      { icon: 'shieldCheck', title: 'Ta carrière mieux protégée', text: 'LifeLegend garde les 5 dernières versions de ta carrière : si le fichier est abîmé, il remet la dernière et te prévient. Et une page qui ne peut pas s’afficher te dit quoi faire, au lieu de rester blanche.' },
      { icon: 'clock', title: 'Ta synchro d’un coup d’œil', text: 'Une pastille en haut donne l’heure de ta dernière synchro et dit si une partie a échoué. Et si tu sauvegardes dans un autre emplacement du jeu, LifeLegend te propose de le suivre.' },
      { icon: 'user', title: 'Un ton à ton niveau', text: 'L’IA sait maintenant si tu es un espoir, un titulaire régulier ou une star. Un remplaçant ne devrait plus être raconté comme une vedette.' },
    ],
  },
  {
    version: '1.4.4',
    items: [
      { icon: 'check', title: 'Les matchs qui n’étaient pas lus', text: 'Avec une sauvegarde FL Mod Studio ou GigaPack, LifeLegend ne voyait pas les matchs joués dans certains championnats : ni résultats, ni statistiques, ni nouvelle édition. C’est corrigé : synchronise, et tes matchs apparaissent.' },
      { icon: 'flag', title: 'Les réponses de LifeStyle dans ta langue', text: 'Dans les décisions, les boutons de réponse pouvaient s’afficher en français alors que tu joues dans une autre langue. Les prochaines décisions auront leurs réponses dans ta langue.' },
    ],
  },
  {
    version: '1.4.3',
    items: [
      { icon: 'swap', title: 'Formation et transferts avec FL Mod Studio', text: 'Avec une sauvegarde FL Mod Studio ou GigaPack, la formation acceptée par ton entraîneur et les transferts acceptés par ton club s’écrivent maintenant dans le jeu. Avant, LifeLegend refusait. Il garde toujours une copie de ta sauvegarde avant d’écrire.' },
    ],
  },
  {
    version: '1.4.2',
    items: [
      { icon: 'flag', title: 'Le rouge direct', text: 'Un rouge direct n’était pas reconnu : la presse croyait à un remplacement, ou à une suspension pour des cartons jaunes. C’est corrigé.' },
      { icon: 'pencil', title: 'Tous tes rêves dans La Licence', text: 'La Licence propose toutes les compétitions du jeu pour tes rêves, même celles qui n’ont pas encore commencé dans ta carrière (Premier League, Ligue des champions, Coupe du monde…).' },
    ],
  },
  {
    version: '1.4.1',
    items: [
      { icon: 'flag', title: 'Cartons jaunes et rouges', text: 'LifeLegend lit maintenant les cartons de chaque match. Une expulsion n’est plus racontée comme un remplacement, et la presse sait combien de matchs tu es suspendu.' },
    ],
  },
  {
    version: '1.4.0',
    items: [
      { icon: 'sparkles', title: 'LifeStyle : ta vie hors du terrain', text: 'Un nouvel espace : ton argent et tes placements, une boutique aux vraies marques, tes proches, ta vie amoureuse et un bilan à chaque fin de saison. Tes décisions (une soirée la veille d’un match, un club qui t’approche en secret…) font réagir la presse, Kop et ton club.' },
      { icon: 'clipboard', title: 'Influence refaite, avec un onglet Tactique', text: 'Influence a sa place dans la barre de gauche. L’onglet Tactique montre le plan de jeu de ton club : 7 consignes et 3 curseurs à demander à ton entraîneur. Ce qu’il accepte, un repos ou un bonus de points d’entraînement peut s’écrire dans le jeu, avec une copie de ta sauvegarde.' },
      { icon: 'hashtag', title: 'Kop devient une communauté', text: 'Les supporters de ton club ont leur communauté, comme sur X. Les stars du football réagissent à tes posts, tu peux écrire en privé à n’importe quel joueur du jeu, et des journalistes inspirés de figures connues suivent ton championnat, Fabrizio Romani en tête pour le mercato.' },
      { icon: 'pencil', title: 'La Licence : l’histoire de ton joueur créé', text: 'Un questionnaire, de sa naissance à son premier vestiaire : sa famille, sa première licence, ses rêves, son caractère. L’IA en écrit son histoire, que la presse tient pour vraie, et ses rêves sont suivis toute sa carrière.' },
      { icon: 'bolt', title: 'L’IA sur ton PC avec Ollama', text: 'Le modèle gemma4 tourne sur ton ordinateur, gratuitement et sans clé. Il peut aussi prendre le relais quand ton IA habituelle ne peut plus écrire (Réglages › Intelligence artificielle).' },
      { icon: 'mic', title: 'Presse, coéquipiers et proches', text: 'Ton coach t’emmène parfois en conférence d’avant-match, un coéquipier t’accompagne après le match, et chacun a son caractère dans les médias. Ta famille et ton ami d’enfance t’écrivent, et tu peux écrire le premier dans Mails.' },
      { icon: 'trophy', title: 'Panthéon : score, succès et retraite', text: 'Un score de carrière sur 1000 avec ses paliers, 26 succès, ta retraite racontée jusqu’à l’épilogue « Cinq ans plus tard », et une nouvelle carrière qui peut être le fils ou le protégé de l’ancienne.' },
      { icon: 'check', title: 'Plus fidèle à ta sauvegarde', text: 'Les prolongations et les tirs au but, l’ordre des buts, le titre fêté dès qu’il est mathématiquement acquis, toutes les équipes de Football Life 2027 avec leur écusson, l’Apertura et la Clausura, les dates du mercato.' },
    ],
  },
  {
    version: '1.3.0',
    items: [
      { icon: 'language', title: 'LifeLegend parle russe et vietnamien', text: 'Deux nouvelles langues : русский et Tiếng Việt, pour l’interface, les textes de LifeLegend et tout ce que l’IA écrit. À choisir dans Réglages › Apparence.' },
    ],
  },
  {
    version: '1.2.0',
    items: [
      { icon: 'clipboard', title: 'Propose ton style de jeu à ton entraîneur', text: 'Dans Influence, propose-lui d’autres consignes : style offensif, construction, pressing… S’il accepte, LifeLegend les écrit dans ta sauvegarde et le plan de jeu les affiche quand tu relances le jeu.' },
      { icon: 'shieldCheck', title: 'Le GigaPack mieux pris en charge', text: 'Effectifs complets, écussons des clubs, logos de toutes les ligues et un compte Kop par ligue. Le style de jeu et les sanctions de ton club s’écrivent aussi dans ces sauvegardes.' },
      { icon: 'flag', title: 'Les sanctions de ton club comptent dans le jeu', text: 'Si ton club te met à l’écart pour tes propos, un bouton de Mails écrit ta suspension dans ta sauvegarde (1 ou 2 matchs), comme après un carton rouge. Le jeu l’affiche dans l’écran Composition et décompte les matchs tout seul.' },
      { icon: 'bars', title: 'Scoreline plus juste', text: 'Les notes sont au dixième près, comme dans le jeu (5,8 au lieu de 6,0). Dans le GigaPack, tous tes matchs et toutes les ligues apparaissent enfin.' },
      { icon: 'pencil', title: 'Des posts plus longs sur Kop', text: 'Jusqu’à 1 000 caractères pour un post, une réponse ou une citation, au lieu de 280.' },
      { icon: 'clock', title: 'Une synchro qui ne reste plus bloquée', text: 'Quand l’IA est lente, la barre de progression le dit. Si elle ne répond plus pendant 5 minutes, LifeLegend passe au modèle suivant au lieu d’attendre.' },
      { icon: 'swap', title: 'Plus de choix pour l’IA', text: 'Mistral AI, DeepSeek, xAI (Grok) et Cerebras rejoignent la liste, et LifeLegend demande à ton fournisseur ses modèles du moment : GPT-6, Claude Fable, Gemini 4…' },
      { icon: 'bell', title: 'Cet écran', text: 'À chaque mise à jour, LifeLegend te montre ses nouveautés. Tu les retrouves dans Réglages › À propos.' },
    ],
  },
];

// Ce qu'il faut montrer à l'ouverture. seen : la dernière version dont il a vu les nouveautés (réglage newsSeen).
// returning : il utilisait déjà LifeLegend (une sauvegarde choisie). Sans seen, une nouvelle installation ne voit rien ;
// un joueur qui vient d'une version d'avant cet écran voit celles de la version installée. Rend { show, last } : show,
// les versions pas encore vues jusqu'à celle installée (la plus récente d'abord) ; last, les nouveautés de la version
// installée ou de la dernière avant elle (pour les revoir dans les réglages), ou null.
function whatsNew({ seen = '', current, returning = false, news = NEWS }) {
  const upTo = news.filter((n) => compareVersions(n.version, current) <= 0).sort((a, b) => compareVersions(b.version, a.version));
  let show;
  if (seen) show = upTo.filter((n) => compareVersions(n.version, seen) > 0);
  else show = returning ? upTo.filter((n) => compareVersions(n.version, current) === 0) : [];
  return { show, last: upTo[0] || null };
}

module.exports = { NEWS, whatsNew };
