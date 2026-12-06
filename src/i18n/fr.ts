// The page's words in French: the same keys as src/i18n/en.ts. Texts signed off by the owner on 2026-12-05 (the tank's
// on 2026-12-06), to revisit once he sees the page.
import type { Dictionary } from './en.ts';

export const fr: Dictionary = {
    page: {
        title: 'Asciarium · nexlein.dev',
        description:
            'Un aquarium ASCII partagé : chaque visiteur y ajoute un poisson, et tout le monde les regarde nager.',
        intro: 'Un poisson par visiteur, et tous nagent ensemble.',
        noScript: 'Les poissons ont besoin de JavaScript pour nager.',
        skip: "Aller à l'aquarium",
        footer: 'Un projet nexlein.dev',
        legal: 'Mentions légales et confidentialité'
    },
    tank: {
        countOne: '1 poisson',
        countOther: '{count} poissons',
        describedOne: "1 poisson nage dans l'aquarium : {names}.",
        describedFew: "{count} poissons nagent dans l'aquarium : {names}.",
        describedMany: "{count} poissons nagent dans l'aquarium, dont {names}.",
        days: '{count} j',
        spokenNumber: 'numéro {number}',
        spokenDaysOne: "{count} jour dans l'aquarium",
        spokenDaysOther: "{count} jours dans l'aquarium",
        yours: 'Votre poisson',
        newest: 'Dernier arrivé',
        list: 'Liste des poissons',
        empty: "Aucun poisson pour l'instant.",
        error: "Les poissons n'ont pas pu être chargés. Réessayez plus tard."
    },
    controls: {
        label: 'Affichage',
        otherLanguage: 'English',
        theme: 'Choisir un thème',
        pause: 'Mettre les animations en pause'
    },
    themes: {
        midnight: 'Minuit',
        daylight: 'Plein jour'
    },
    notFound: {
        title: 'Page introuvable · Asciarium',
        heading: 'Pas de poisson ici.',
        text: "Cette page n'existe pas, ou elle a filé.",
        home: "Retour à l'aquarium"
    }
};
