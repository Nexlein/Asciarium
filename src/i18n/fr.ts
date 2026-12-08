// The page's words in French: the same keys as src/i18n/en.ts. Texts signed off by the owner on 2026-12-05 (the tank's
// on 2026-12-06, the share picture's description and the number "n° 12" on 2026-12-07), to revisit once he sees the
// page.
import type { Dictionary } from './en.ts';

// French puts a space before ":", "?", "!" and ";": a no-break one (\u00a0), so the sign never starts a line
export const fr: Dictionary = {
    page: {
        title: 'Asciarium · nexlein.dev',
        description:
            'Un aquarium ASCII partagé\u00a0: chaque visiteur y ajoute un poisson, et tout le monde les regarde nager.',
        shareImageAlt:
            'Des poissons en ASCII de toutes les couleurs nagent dans un aquarium sombre, sous le mot asciarium.',
        intro: 'Un poisson par visiteur, et tous nagent ensemble.',
        noScript: 'Les poissons ont besoin de JavaScript pour nager.',
        skip: "Aller à l'aquarium",
        footer: 'Un projet nexlein.dev',
        legal: 'Mentions légales et confidentialité'
    },
    tank: {
        countOne: '1\u00a0poisson',
        countOther: '{count}\u00a0poissons',
        describedOne: "1\u00a0poisson nage dans l'aquarium\u00a0: {names}.",
        describedFew: "{count}\u00a0poissons nagent dans l'aquarium\u00a0: {names}.",
        describedMany: "{count}\u00a0poissons nagent dans l'aquarium, dont {names}.",
        days: '{count}\u00a0j',
        // "n°", not "#": screen readers read it "numéro", "#" "dièse"; a no-break space keeps it with its number
        number: 'n°\u00a0{number}',
        longDaysOne: "{count}\u00a0jour dans l'aquarium",
        longDaysOther: "{count}\u00a0jours dans l'aquarium",
        yours: 'Votre poisson',
        newest: 'Dernier arrivé',
        hidden: 'Masqué',
        reported: 'Signalé',
        list: 'Liste des poissons',
        empty: "Aucun poisson pour l'instant.",
        error: 'Impossible de charger les poissons. Réessayez plus tard.',
        ownHidden: "Votre poisson est masqué le temps d'une vérification.",
        ownRemoved: 'Votre poisson a été retiré.',
        report: 'Signaler ce poisson',
        reportAsk: 'Signaler {name}\u00a0? Ce poisson sera vérifié.',
        reportYes: 'Signaler',
        reportNo: 'Annuler',
        reportDone: 'Merci, le poisson {name} a bien été signalé.',
        reportTooMany: "Trop de signalements depuis votre réseau aujourd'hui. Réessayez demain.",
        reportGone: "Ce poisson a déjà quitté l'aquarium.",
        reportFailed: "Impossible d'envoyer le signalement. Réessayez plus tard."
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
