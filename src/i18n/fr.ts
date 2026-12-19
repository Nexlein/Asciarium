// The page's words in French: the same keys as src/i18n/en.ts. Texts signed off by the owner on 2026-12-05 (the tank's
// on 2026-12-06, the share picture's description and the number "n° 12" on 2026-12-07), to revisit once he sees the
// page. Changed on 2026-12-09 (reports, the name's characters, a fish's first day, the maker's buttons and the
// agreement of its parts, the missing page), on 2026-12-12 (the maker's prompt, its parts' tabs, Forme, Même couleur
// partout) and on 2026-12-13 (Télécharger, the date on a fish's picture): awaits the owner's sign-off. The search by
// link's signed off for V1 on 2026-12-14. The legal page's (legal), written in French on 2026-12-14, not word for
// word from the English, signed off the same day; accuracy fixes on 2026-12-14 after review.
import type { Dictionary, TankWords } from './en.ts';

// French puts a space before ":", "?", "!" and ";", here and in `fr` below: a no-break one (\u00a0), so the sign never
// starts a line

/** The words the tank's script reads in the browser, as enTank (src/i18n/en.ts). */
export const frTank: TankWords = {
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
        // French writes the 1st as an ordinal: "1er décembre 2026"
        firstOfMonth: '1er',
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
    }
};

/** Every French word: the tank's script's (frTank), and those only the templates take. */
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
    ...frTank,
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
    },
    legal: {
        title: 'Mentions légales et confidentialité · Asciarium',
        description:
            "Ce qu'Asciarium garde de vous, pourquoi et combien de temps ; qui l'édite et l'héberge ; vos droits.",
        heading: 'Mentions légales et confidentialité',
        intro: "Ce que l'aquarium garde, pourquoi et combien de temps.",
        home: "Retour à l'aquarium",
        keeps: {
            title: "Ce que l'aquarium garde",
            fish: {
                item: 'Votre poisson',
                meta: "public · jusqu'à sa suppression",
                what: "Son nom, ses formes, ses couleurs, sa taille, son numéro, son identifiant, ainsi que la date et l'heure de sa création. Rien ne vous oblige à en créer un.",
                after: "Une fois supprimé, seuls son numéro et son identifiant restent : ce numéro n'est jamais redonné, et votre navigateur apprend que son poisson n'est plus là."
            },
            links: {
                item: 'Ses liens',
                meta: "publics · jusqu'à ce que vous les retiriez",
                what: 'Si vous en ajoutez : LinkedIn, GitHub, votre propre site, affichés sur la carte de votre poisson.',
                own: "N'ajoutez que les vôtres : personne ne les vérifie. L'éditeur peut retirer un lien.",
                change: "Modifiez-les ou retirez-les quand vous voulez avec « Vos liens » : un lien retiré quitte la base aussitôt ; d'autres peuvent encore le voir environ une minute, plus longtemps si la base est en panne."
            },
            cookie: {
                item: 'Un cookie',
                meta: 'votre navigateur · 400 jours',
                what: "contient l'identifiant signé de votre poisson, posé quand vous en créez un.",
                why: 'Il reconnaît votre poisson à votre retour, en refuse un second, et vous permet de signaler et de modifier vos liens.',
                age: 'Il dure 400 jours et se renouvelle à chaque visite, même après la suppression de votre poisson. Strictement nécessaire à un service que vous avez demandé, il est exempté de consentement.'
            },
            network: {
                item: 'Empreintes de réseau',
                meta: 'jamais affichées · 24 heures au plus',
                what: 'Deux empreintes à sens unique de votre réseau, tirées de votre adresse IP (en IPv6, son /64) et de sa plage (IPv4 /24, IPv6 /48), avec une clé secrète et la date du jour : elles changent chaque jour.',
                why: 'Elles freinent les abus : robots, signalements en masse, recherches à la chaîne.',
                gone: "La base de données les efface en 24 heures au plus ; un serveur oublie ses comptes à sa première requête du lendemain (heure UTC), ou à son arrêt. Asciarium n'enregistre jamais l'adresse IP elle-même."
            },
            reports: {
                item: 'Vos signalements',
                meta: "l'éditeur · 24 heures",
                what: "Le poisson signalé, l'identifiant de votre poisson, l'empreinte de votre plage et l'heure, effacés au bout de 24 heures.",
                hide: "Des signalements venus de 3 plages de réseau en 24 heures masquent un poisson jusqu'à ce que l'éditeur le vérifie, 5 poissons par jour au plus. Les vôtres comptent une fois que votre poisson nage depuis un jour.",
                decision: "Aucune décision produisant un effet juridique n'est automatisée."
            },
            searches: {
                item: 'Vos recherches',
                meta: 'non conservées',
                what: "Ce que vous cherchez, un nom LinkedIn ou GitHub, passe dans l'adresse de la requête que la page envoie. Asciarium n'en garde rien.",
                vercel: 'Les journaux de requêtes de Vercel la voient comme toute adresse, et son réseau garde la réponse une minute environ.'
            },
            choices: {
                item: 'Vos choix',
                meta: 'votre navigateur seulement',
                what: 'Le thème, la langue, la pause, et si vous avez rangé les astuces de la première visite : gardés dans votre navigateur, jamais envoyés.',
                keys: 'Leurs clés :',
                local: "Télécharger l'image d'un poisson et nourrir les poissons se font entièrement dans votre navigateur."
            },
            nothing: {
                item: "Rien d'autre",
                meta: "c'est tout",
                what: "Pas de mesure d'audience, pas de publicité, rien de chargé depuis d'autres sites."
            }
        },
        who: {
            title: 'Qui',
            publisher: 'Éditeur',
            publisherText: 'Nielsen COMBE--BRACCIALE, à titre personnel.',
            host: 'Hébergeur',
            hostText: 'Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis.'
        },
        rights: {
            title: 'Vos droits',
            remove: 'Retirer un poisson ou un lien',
            removeText: "Le vôtre ou celui d'un autre : envoyez son numéro à",
            report: 'Vous pouvez aussi signaler un poisson depuis la liste des poissons.',
            data: 'Vos données',
            dataText: 'Accès, rectification, effacement, limitation, opposition : à la même adresse.',
            complaint: 'Une réclamation',
            complaintText: 'Auprès de la CNIL :'
        },
        fine: {
            title: 'Le détail juridique',
            controller: 'Responsable du traitement',
            controllerText: "l'éditeur, ci-dessus.",
            purposes: 'Finalités',
            purposesText:
                "afficher votre poisson et ses liens, le retrouver à votre retour, protéger l'aquarium des abus.",
            basis: 'Base légale',
            basisText: "l'intérêt légitime, RGPD art. 6.1.f.",
            processors: 'Sous-traitants',
            processorsText:
                'Vercel Inc. (hébergement ; fonctions à Francfort, pages servies par son réseau mondial ; États-Unis, Data Privacy Framework UE-États-Unis) ; Upstash, Inc. (base de données à Francfort ; clauses contractuelles types et Data Privacy Framework).',
            logs: 'Journaux de requêtes',
            logsText: 'Vercel garde les siens (adresse IP, navigateur) selon sa propre politique.',
            backup: 'Sauvegarde',
            backupText:
                "l'éditeur garde une sauvegarde des poissons et de leurs liens, jamais des empreintes ni des signalements, sur son ordinateur personnel ; chaque nouvelle remplace la précédente.",
            content: 'Contenus',
            contentText: 'les textes et les dessins appartiennent à leurs auteurs.'
        }
    }
};
