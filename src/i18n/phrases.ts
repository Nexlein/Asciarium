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
        { en: 'Blub.', fr: 'Bloup.' }
    ],
    octopus: [
        { en: 'Eight arms, zero bugs.', fr: 'Huit bras, zéro bug.' },
        { en: 'I type with eight hands.', fr: 'Je tape à huit mains.' },
        { en: 'Three hearts, all taken.', fr: 'Trois cœurs, tous pris.' },
        { en: 'Need a hand? Or eight?', fr: 'Un coup de main\u00a0? Ou huit\u00a0?' },
        { en: 'Multitasking? Easy.', fr: 'Le multitâche\u00a0? Facile.' },
        { en: 'I can open that jar.', fr: "Ce bocal, je sais l'ouvrir." }
    ],
    shrimp: [
        { en: 'No time, no time!', fr: 'Pas le temps, pas le temps\u00a0!' },
        { en: 'I go backwards to go faster.', fr: 'Je recule pour mieux filer.' },
        { en: 'Small, but quick.', fr: 'Petite, mais rapide.' },
        { en: 'My heart is in my head.', fr: "J'ai le cœur dans la tête." },
        { en: 'Cocktail? Never heard of it.', fr: 'Un cocktail\u00a0? Connais pas.' },
        { en: 'Mind the feelers.', fr: 'Attention aux antennes.' }
    ],
    jellyfish: [
        { en: 'No brain, no worries.', fr: 'Pas de cerveau, pas de souci.' },
        { en: 'Still floating…', fr: 'Je flotte, je flotte…' },
        { en: "Look, but don't touch.", fr: 'On regarde, on ne touche pas.' },
        { en: 'Mostly water. The rest is style.', fr: "Surtout de l'eau. Le reste, c'est du style." },
        { en: 'Older than the dinosaurs.', fr: 'Plus vieille que les dinosaures.' },
        { en: 'I go with the flow.', fr: 'Je me laisse porter.' }
    ],
    turtle: [
        { en: 'Slow, but I get there.', fr: 'Lentement, mais sûrement.' },
        { en: 'No hurry, I brought my house.', fr: "Rien ne presse, j'ai ma maison sur le dos." },
        { en: 'A hundred years, still swimming.', fr: 'Cent ans, et toujours dans le bain.' },
        { en: 'The hare? Far behind.', fr: 'Le lièvre\u00a0? Loin derrière.' },
        { en: "I know a shortcut. It's long.", fr: 'Je connais un raccourci. Il est long.' },
        { en: 'Quick breath, then back down.', fr: "Une bouffée d'air, et je replonge." }
    ],
    touched: [
        { en: 'Hey!', fr: 'Hé\u00a0!' },
        { en: 'That tickles.', fr: 'Ça chatouille.' },
        { en: 'Easy now!', fr: 'Doucement\u00a0!' },
        { en: 'Yes?', fr: 'Oui\u00a0?' },
        { en: 'I felt that.', fr: "J'ai senti quelque chose." },
        { en: "Please don't tap the glass.", fr: 'Merci de ne pas taper sur la vitre.' }
    ]
} as const satisfies Record<string, readonly Phrase[]>;
