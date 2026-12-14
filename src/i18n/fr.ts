// The page's words in French: the same keys as src/i18n/en.ts. Texts signed off by the owner on 2026-12-05 (the tank's
// on 2026-12-06, the share picture's description and the number "n° 12" on 2026-12-07), to revisit once he sees the
// page. Changed on 2026-12-09 (reports, the name's characters, a fish's first day, the maker's buttons and the
// agreement of its parts, the missing page), on 2026-12-12 (the maker's prompt, its parts' tabs, Forme, Même couleur
// partout) and on 2026-12-13 (Télécharger, the date on a fish's picture): awaits the owner's sign-off. The search by
// link's signed off for V1 on 2026-12-14.
import type { Dictionary } from './en.ts';

// French puts a space before ":", "?", "!" and ";": a no-break one (\u00a0), so the sign never starts a line
export const fr: Dictionary = {
    page: {
        title: 'Asciarium · nexlein.dev',
        description:
            'Un aquarium ASCII partagé\u00a0: chaque visiteur y ajoute un poisson, et tout le monde les regarde nager.',
        shareImageAlt:
            'Des poissons en ASCII de toutes les couleurs nagent dans un aquarium sombre, sous le mot Asciarium.',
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
        daysToday: "aujourd'hui",
        // "n°", not "#": screen readers read it "numéro", "#" "dièse"; a no-break space keeps it with its number
        number: 'n°\u00a0{number}',
        longDaysOne: "{count}\u00a0jour dans l'aquarium",
        longDaysOther: "{count}\u00a0jours dans l'aquarium",
        longDaysToday: "arrivé aujourd'hui",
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
        reportAsk:
            "Signaler {name}\u00a0? Après plusieurs signalements, un poisson est masqué jusqu'à sa vérification.",
        reportYes: 'Signaler',
        reportNo: 'Annuler',
        reportDone: 'Merci. Le poisson {name} a bien été signalé.',
        reportTooMany: "Trop de signalements depuis votre réseau aujourd'hui. Réessayez demain.",
        reportGone: "Ce poisson a déjà quitté l'aquarium.",
        reportFailed: "Impossible d'envoyer le signalement. Réessayez plus tard.",
        download: 'Télécharger',
        copyLink: 'Copier le lien',
        linkCopied: 'Lien copié.',
        copyFailed: 'Impossible de copier le lien.',
        linkedHere: 'Voici {name}, {number}.',
        linkedGone: "Le poisson {number}\u00a0n'est plus dans l'aquarium.",
        searchLabel: 'Trouver un poisson par LinkedIn ou GitHub',
        searchPrompt: 'Lien ou pseudo',
        search: 'Chercher',
        searching: 'Recherche…',
        searchNotLink: 'Saisissez un lien LinkedIn ou GitHub, ou un pseudo.',
        searchNone: "Aucun poisson n'a ce lien.",
        searchFoundOne: 'Un poisson a ce lien. Choisissez-le pour le faire venir.',
        searchFoundOther: '{count}\u00a0poissons ont ce lien. Choisissez-en un pour le faire venir.',
        searchTooMany: "Trop de recherches depuis votre réseau aujourd'hui. Réessayez demain.",
        searchFailed: "La recherche n'a pas abouti. Réessayez plus tard.",
        searchResults: 'Poissons avec ce lien',
        since: "Dans l'aquarium depuis le {date}",
        feed: 'Nourrir',
        fedOne: '1\u00a0poisson vient manger.',
        fedOther: '{count}\u00a0poissons viennent manger.',
        fedNone: "Aucun poisson n'a faim.",
        fedFull: "Assez de nourriture dans l'eau pour l'instant."
    },
    maker: {
        make: 'Créer votre poisson',
        title: 'Votre poisson',
        name: 'Nom',
        prompt: 'Nommez-le',
        count: '{count}/{max}',
        tail: 'Queue',
        body: 'Corps',
        eye: 'Œil',
        parts: 'Votre poisson, partie par partie, puis ses liens',
        shape: 'Forme',
        size: 'Taille',
        colour: 'Couleur',
        ink: 'Sans couleur',
        same: 'Même couleur partout',
        random: 'Surprenez-moi',
        drawn: '{part}\u00a0: {value}.',
        send: "Ajouter à l'aquarium",
        cancel: 'Annuler',
        made: "Votre poisson {name} nage dans l'aquarium.",
        empty: 'Donnez un nom à votre poisson.',
        tooLong: '{max}\u00a0caractères maximum.',
        badCharacter:
            "Lettres latines (avec ou sans accent), chiffres, espaces, apostrophes ('), tirets bas (_) et traits d'union (-) uniquement.",
        noLetter: 'Le nom doit contenir une lettre.',
        refused: 'Choisissez un autre nom.',
        notAdded: "Votre poisson n'a pas été ajouté. Choisissez un autre nom.",
        tooMany: 'Trop de nouveaux poissons depuis votre réseau. Réessayez plus tard.',
        tankFull: "L'aquarium n'accepte plus de nouveaux poissons aujourd'hui. Revenez demain.",
        failed: "Impossible d'ajouter le poisson. Réessayez.",
        tails: { '><': 'Fourchue', '}<': 'Bouclée', ']<': 'Carrée', '>=': 'Striée', '>-': 'Fine', '>>': 'Double' },
        bodies: { '(': 'Rond', '{': 'Bouclé', '[': 'Carré', '#': 'Écailleux', '=': 'Rayé', '~': 'Ondulé' },
        eyes: { '°': 'Petit', o: 'Rond', O: 'Grand', '*': 'Étoile', '@': 'Spirale', x: 'Croix' },
        // The size names the fish's length under "Taille": they agree with it
        sizes: { 2: 'Petite', 3: 'Moyenne', 4: 'Grande' },
        colours: {
            red: 'rouge',
            orange: 'orange',
            yellow: 'jaune',
            green: 'vert',
            cyan: 'cyan',
            blue: 'bleu',
            purple: 'violet',
            pink: 'rose'
        },
        tailColours: {
            red: 'rouge',
            orange: 'orange',
            yellow: 'jaune',
            green: 'verte',
            cyan: 'cyan',
            blue: 'bleue',
            purple: 'violette',
            pink: 'rose'
        }
    },
    links: {
        kinds: { linkedin: 'LinkedIn', github: 'GitHub', site: 'Site' },
        placeholders: {
            linkedin: 'linkedin.com/in/votre-nom',
            github: 'github.com/votre-nom',
            site: 'votre-site.fr'
        },
        notA: {
            linkedin: "Ce n'est pas un profil LinkedIn\u00a0: collez son adresse ou votre identifiant.",
            github: "Ce n'est pas un compte GitHub\u00a0: collez son adresse ou votre identifiant.",
            site: "Ce n'est pas une adresse web."
        },
        legend: 'Liens, si vous le souhaitez',
        hint: "Visibles par tous sur la carte de votre poisson. N'ajoutez que les vôtres\u00a0: personne ne les vérifie.",
        edit: 'Vos liens',
        save: 'Enregistrer les liens',
        close: 'Fermer',
        saved: "Liens enregistrés. Les autres les verront d'ici une minute.",
        noFish: 'Votre poisson ne nage plus\u00a0: ses liens ne peuvent plus changer.',
        tooMany: "Trop de changements aujourd'hui. Réessayez demain.",
        failed: "Les liens n'ont pas pu être enregistrés. Réessayez.",
        tooLong: 'Trop long.',
        notHttps: 'Adresses https uniquement.',
        refused: 'Ce lien ne peut pas être affiché. Choisissez-en un autre.',
        notAdded: "Votre poisson n'a pas été ajouté. Vérifiez ses liens.",
        notSaved: "Vos liens n'ont pas été enregistrés\u00a0: l'un d'eux a été refusé.",
        of: 'Liens de {name}',
        newTab: '(nouvel onglet)',
        has: 'liens en dessous',
        tab: 'Liens',
        tabCount: 'Liens ({count})',
        locked: "Les liens de votre poisson ont été retirés par le responsable de l'aquarium\u00a0: ils ne peuvent plus changer."
    },
    hint: {
        label: 'Astuces',
        look: 'Survolez un poisson ou choisissez-le dans la liste pour voir sa carte',
        lookTouch: 'Touchez un poisson ou choisissez-le dans la liste pour voir sa carte',
        feed: "Appuyez sur Nourrir, puis cliquez dans l'eau",
        feedTouch: "Appuyez sur Nourrir, puis touchez l'eau",
        done: 'Fait.',
        close: 'Compris'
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
        text: "Cette page n'existe pas, ou elle a pris le large.",
        home: "Retour à l'aquarium"
    }
};
