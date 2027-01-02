// What the creatures that pass by say (docs/adr/0077-passers-by.md), in every language: change, add or remove a line
// here, nothing else to do, as long as each list keeps one. `any` is for all of them, each kind has its own, and
// `touched` answers a press. One is drawn at random, the same one not again until all have been said. In French, a
// no-break space (\u00a0) before ? ! : ; Relative imports only, as the other words (dictionaries.ts).
import type { Lang } from '../core/lang.ts';

/** A line in each language. */
export type Phrase = Readonly<Record<Lang, string>>;

export const PHRASES = {
    any: [
        { en: 'Just passing through.', fr: 'Je ne fais que passer.' },
        { en: 'Which way is the sea?', fr: "La mer, c'est par où\u00a0?" },
        { en: "The water's lovely in here.", fr: "L'eau est bonne, ici." },
        { en: "Don't mind me.", fr: "Faites comme si je n'étais pas là." },
        { en: 'Lovely place. A bit damp.', fr: 'Joli coin. Un peu humide.' },
        { en: 'Oops, wrong tank.', fr: 'Oups, pas le bon aquarium.' },
        { en: 'My regards to the fish.', fr: 'Le bonjour aux poissons.' },
        { en: 'Is this the deep end?', fr: "C'est ici, le grand bain\u00a0?" },
        { en: 'Blub.', fr: 'Bloup.' },
        { en: 'I run on coffee and tokens.', fr: 'Je marche au café et aux tokens.' },
        { en: 'It works in my ocean.', fr: 'Ça marche dans mon océan.' },
        { en: '404: plankton not found.', fr: '404\u00a0: plancton introuvable.' },
        { en: 'I read the code. I said nothing.', fr: "J'ai lu le code. Je n'ai rien dit." },
        { en: 'Friday? No deploys today.', fr: 'Vendredi\u00a0? On ne déploie pas.' },
        { en: 'Who left the console open?', fr: 'Qui a laissé la console ouverte\u00a0?' },
        { en: 'Try turning the sea off and on.', fr: "Essayez d'éteindre la mer et de la rallumer." },
        { en: 'I was in the backlog.', fr: "J'étais dans le backlog." },
        { en: "I'm not a bug.", fr: 'Je ne suis pas un bug.' },
        { en: 'No fish were harmed in this commit.', fr: 'Aucun poisson maltraité dans ce commit.' }
    ],
    octopus: [
        { en: 'Eight arms, zero bugs.', fr: 'Huit bras, zéro bug.' },
        { en: 'I type with eight hands.', fr: 'Je tape à huit mains.' },
        { en: 'Three hearts, all taken.', fr: 'Trois cœurs, tous pris.' },
        { en: 'Need a hand? Or eight?', fr: 'Un coup de main\u00a0? Ou huit\u00a0?' },
        { en: 'Multitasking? Easy.', fr: 'Le multitâche\u00a0? Facile.' },
        { en: 'I can open that jar.', fr: "Ce bocal, je sais l'ouvrir." },
        { en: 'One arm codes, seven review.', fr: 'Un bras code, sept relisent.' },
        { en: 'I run eight pods. One per arm.', fr: 'Je gère huit pods. Un par bras.' },
        { en: 'Eight branches, no conflicts.', fr: 'Huit branches, aucun conflit.' },
        { en: 'Nine brains, one stand-up.', fr: 'Neuf cerveaux, une seule réunion.' },
        { en: 'Pair programming? I do it alone.', fr: 'Le pair programming\u00a0? Je le fais seule.' },
        { en: "Eight tabs. I know which one's noisy.", fr: 'Huit onglets. Je sais lequel fait du bruit.' },
        { en: 'I hug in parallel.', fr: 'Je fais des câlins en parallèle.' },
        { en: 'Ink is my Ctrl+Z.', fr: "L'encre, c'est mon Ctrl+Z." }
    ],
    shrimp: [
        { en: 'No time, no time!', fr: 'Pas le temps, pas le temps\u00a0!' },
        { en: 'I go backwards to go faster.', fr: 'Je recule pour mieux filer.' },
        { en: 'Small, but quick.', fr: 'Petite, mais rapide.' },
        { en: 'My heart is in my head.', fr: "J'ai le cœur dans la tête." },
        { en: 'Cocktail? Never heard of it.', fr: 'Un cocktail\u00a0? Connais pas.' },
        { en: 'Mind the feelers.', fr: 'Attention aux antennes.' },
        { en: 'Zero downtime, coming through!', fr: 'Mise à jour sans coupure, je file\u00a0!' },
        { en: 'Commit small, commit often.', fr: 'De petits commits, et souvent.' },
        { en: 'Shipped! Next!', fr: "C'est livré\u00a0! Au suivant\u00a0!" },
        { en: 'A hotfix on legs.', fr: 'Un hotfix sur pattes.' },
        { en: 'Under ten kilobytes, shell included.', fr: 'Moins de dix kilo-octets, carapace comprise.' },
        { en: 'CI running? So am I.', fr: 'La CI tourne\u00a0? Moi, je cours.' },
        { en: 'Low latency, long feelers.', fr: 'Faible latence, longues antennes.' }
    ],
    jellyfish: [
        { en: 'No brain, no worries.', fr: 'Pas de cerveau, pas de souci.' },
        { en: 'Still floating…', fr: 'Je flotte, je flotte…' },
        { en: "Look, but don't touch.", fr: 'On regarde, on ne touche pas.' },
        { en: 'Mostly water. The rest is style.', fr: "Surtout de l'eau. Le reste, c'est du style." },
        { en: 'Older than the dinosaurs.', fr: 'Plus vieille que les dinosaures.' },
        { en: 'I go with the flow.', fr: 'Je me laisse porter.' },
        { en: 'No brain, just a neural network.', fr: 'Pas de cerveau, juste un réseau de neurones.' },
        { en: 'My data? Transparent, like me.', fr: 'Mes données\u00a0? Transparentes, comme moi.' },
        { en: 'Stateless, and fine with it.', fr: "Sans état, et sans états d'âme." },
        { en: 'I hallucinate a bit. Blame the light.', fr: "J'hallucine un peu. C'est la lumière." },
        { en: 'Serverless since forever.', fr: 'Sans serveur depuis toujours.' },
        { en: 'A small model, but it floats.', fr: 'Un petit modèle, mais il flotte.' },
        { en: 'Async by nature.', fr: 'Asynchrone de nature.' }
    ],
    turtle: [
        { en: 'Slow, but I get there.', fr: 'Lentement, mais sûrement.' },
        { en: 'No hurry, I brought my house.', fr: "Rien ne presse, j'ai ma maison sur le dos." },
        { en: 'A hundred years, still swimming.', fr: 'Cent ans, et toujours dans le bain.' },
        { en: 'The hare? Far behind.', fr: 'Le lièvre\u00a0? Loin derrière.' },
        { en: "I know a shortcut. It's long.", fr: 'Je connais un raccourci. Il est long.' },
        { en: 'Quick breath, then back down.', fr: "Une bouffée d'air, et je replonge." },
        { en: 'In production for a hundred years.', fr: 'En production depuis cent ans.' },
        { en: 'I write the test first. Hence the pace.', fr: "J'écris le test d'abord. D'où la lenteur." },
        { en: 'Long-term support, in person.', fr: "Le support à long terme, c'est moi." },
        { en: 'Never broke a build. Yet.', fr: "Jamais cassé un build. Pour l'instant." },
        { en: 'My shell? Hardened.', fr: 'Mon shell\u00a0? Blindé.' },
        { en: 'Still on version one.', fr: 'Toujours en version un.' },
        { en: 'I read the docs. All of them.', fr: "J'ai lu la doc. En entier." }
    ],
    touched: [
        { en: 'Hey!', fr: 'Hé\u00a0!' },
        { en: 'That tickles.', fr: 'Ça chatouille.' },
        { en: 'Easy now!', fr: 'Doucement\u00a0!' },
        { en: 'Yes?', fr: 'Oui\u00a0?' },
        { en: 'I felt that.', fr: "J'ai senti quelque chose." },
        { en: "Please don't tap the glass.", fr: 'Merci de ne pas taper sur la vitre.' },
        { en: 'Click received.', fr: 'Clic bien reçu.' },
        { en: "I'm not a button!", fr: 'Je ne suis pas un bouton\u00a0!' },
        { en: 'Permission denied.', fr: 'Permission refusée.' },
        { en: "Hey, I'm swimming here!", fr: 'Hé, je nage, là\u00a0!' },
        { en: 'Opening a ticket.', fr: "J'ouvre un ticket." },
        { en: 'One click is plenty.', fr: 'Un clic suffit.' }
    ]
} as const satisfies Record<string, readonly Phrase[]>;
