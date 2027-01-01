// The page's words in French: the same keys as src/i18n/en.ts, written in French rather than word for word from the
// English. The owner signed off every text for V1 on 2026-12-19: a new or changed one needs that sign-off again.
import type { Dictionary, TankWords } from './en.ts';

// French puts a space before ":", "?", "!" and ";", inside « », and between a number and its word, here and in `fr`
// below: a no-break one, so the sign never starts a line. It is always written \u00a0, never the bare character, which
// a review cannot see (dictionaries.test.ts)

/** The words the tank's script reads in the browser, as enTank (src/i18n/en.ts). */
export const frTank: TankWords = {
    tank: {
        countOne: '1\u00a0poisson',
        countOther: '{count}\u00a0poissons',
        describedOne: "Un seul poisson nage dans l'aquarium\u00a0: {names}.",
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
        doing: {
            swims: 'Se balade',
            hungry: 'A faim',
            eats: 'Va manger',
            scared: 'A eu peur',
            rests: 'Se repose',
            follows: 'Suit {name}',
            followed: 'Suivi par {name}',
            leads: 'Mène une bande de {count}',
            escorts: 'Escorte le roi',
            reigns: 'Tient sa cour',
            looks: {
                mouse: 'Vous regarde',
                fish: 'Regarde {name}',
                octopus: 'Regarde la pieuvre',
                shrimp: 'Regarde la crevette',
                jellyfish: 'Regarde la méduse',
                turtle: 'Regarde la tortue'
            }
        },
        yours: 'Votre poisson',
        newest: 'Dernier arrivé',
        hidden: 'Masqué',
        reported: 'Signalé',
        list: 'Liste des poissons',
        listShort: 'Liste',
        empty: "Aucun poisson pour l'instant.",
        error: 'Impossible de charger les poissons. Réessayez plus tard.',
        ownHidden: "Votre poisson est masqué le temps d'une vérification.",
        ownRemoved: 'Votre poisson a été retiré.',
        report: 'Signaler ce poisson',
        reportAsk:
            "Signaler {name}\u00a0? Après plusieurs signalements, un poisson est masqué jusqu'à sa vérification.",
        reportAskOwners: 'Signaler {name}\u00a0? Chaque signalement est vérifié.',
        reportYes: 'Signaler',
        reportNo: 'Annuler',
        reportDone: 'Merci. Le poisson {name} a bien été signalé.',
        reportTooMany: "Trop de signalements depuis votre réseau aujourd'hui. Réessayez demain.",
        reportGone: "Ce poisson a déjà quitté l'aquarium.",
        reportFailed: "Impossible d'envoyer le signalement. Réessayez plus tard.",
        download: 'Télécharger',
        formats: { picture: 'Image', sticker: 'Autocollant', text: 'Copier le texte' },
        textCopied: 'Texte copié.',
        textFailed: 'Impossible de copier le texte.',
        saveFailed: 'Impossible de créer le fichier. Rechargez la page et réessayez.',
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
        fedOne: 'Un poisson vient manger.',
        fedOther: '{count}\u00a0poissons viennent manger.',
        fedNone: "Aucun poisson n'a faim.",
        fedFull: "Il y a déjà assez à manger dans l'eau."
    },
    maker: {
        make: 'Créer le vôtre',
        title: 'Votre poisson',
        name: 'Nom',
        prompt: 'Nommez-le',
        count: '{count}/{max}',
        tail: 'Queue',
        body: 'Corps',
        eye: 'Œil',
        parts: 'Les parties de votre poisson, puis ses liens',
        shape: 'Forme',
        size: 'Taille',
        colour: 'Couleur',
        ink: 'Sans couleur',
        same: 'Même couleur partout',
        random: 'Au hasard',
        drawn: '{part}\u00a0: {value}.',
        send: "Ajouter à l'aquarium",
        cancel: 'Annuler',
        legal: "Ce que l'aquarium garde, et vos droits",
        made: "Votre poisson {name} nage dans l'aquarium.",
        share: 'Partager',
        shareSays: 'Mon poisson {name} nage dans Asciarium.',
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
            linkedin:
                "Ce n'est pas un profil LinkedIn\u00a0: collez son adresse, ou seulement le pseudo qu'elle contient.",
            github: "Ce n'est pas un compte GitHub\u00a0: collez son adresse, ou seulement le pseudo qu'elle contient.",
            site: "Ce n'est pas une adresse web."
        },
        legend: 'Liens, si vous le souhaitez',
        hint: "Visibles par tous sur la carte de votre poisson. N'ajoutez que les vôtres\u00a0: personne ne les vérifie.",
        edit: 'Vos liens',
        save: 'Enregistrer les liens',
        close: 'Fermer',
        saved: "Liens enregistrés. Ils apparaîtront d'ici une minute pour les visiteurs qui ouvrent la page.",
        noFish: 'Votre poisson ne nage plus\u00a0: vous ne pouvez plus modifier ses liens.',
        tooMany: "Trop de modifications aujourd'hui. Réessayez demain.",
        failed: "Les liens n'ont pas pu être enregistrés. Réessayez.",
        tooLong: 'Trop long.',
        notHttps: 'Adresses https uniquement.',
        refused: 'Ce lien ne peut pas être affiché. Choisissez-en un autre.',
        notAdded: "Votre poisson n'a pas été ajouté. Vérifiez ses liens.",
        notSaved: "Vos liens n'ont pas été enregistrés\u00a0: l'un d'eux a été refusé.",
        of: 'Liens de {name}',
        newTab: "(s'ouvre dans un nouvel onglet)",
        has: 'liens en dessous',
        tab: 'Liens',
        tabCount: 'Liens ({count})',
        locked: "L'éditeur du site a retiré les liens de votre poisson\u00a0: vous ne pouvez plus les modifier."
    }
};

/** Every French word: the tank's script's (frTank), and those only the templates take. */
export const fr: Dictionary = {
    page: {
        title: 'Asciarium · nexlein.dev',
        description:
            'Un aquarium ASCII partagé\u00a0: chaque visiteur y ajoute un poisson, et tout le monde les regarde nager.',
        fishTitle: '{name} {number} · Asciarium',
        fishDescription:
            '{name} nage dans un aquarium ASCII partagé\u00a0: chaque visiteur y ajoute un poisson, et tout le monde les regarde nager.',
        fishImageAlt: '{name}, {number}, un poisson dans un aquarium sombre, sous le mot Asciarium.',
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
        lookTouch: 'Touchez un poisson pour voir sa carte',
        orList: ', ou choisissez-le dans la liste',
        feed: "Cliquez sur Nourrir, puis dans l'eau",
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
            "Ce qu'Asciarium garde de vous, pourquoi et combien de temps\u00a0; qui l'édite et l'héberge\u00a0; vos droits.",
        heading: 'Mentions légales et confidentialité',
        intro: "Ce que l'aquarium garde, pourquoi et combien de temps.",
        home: "Retour à l'aquarium",
        keeps: {
            title: "Ce que l'aquarium garde",
            fish: {
                item: 'Votre poisson',
                meta: "public · jusqu'à sa suppression",
                what: "Son nom, ses formes, ses couleurs, sa taille, son numéro, son identifiant, ainsi que la date et l'heure de sa création. Rien ne vous oblige à en créer un.",
                after: "Une fois supprimé, son numéro et son identifiant restent tant que l'aquarium existe\u00a0: ce numéro n'est jamais redonné, et votre navigateur sait alors que son poisson n'est plus là. Le poisson peut encore apparaître une minute environ à qui ouvre la page, plus longtemps si la base est en panne, et jusqu'au rechargement sur une page déjà ouverte. Vos signalements et votre cookie restent le temps indiqué plus bas, et le compteur de modifications de liens de votre poisson, un jour au plus.",
                shared: 'Un lien vers votre poisson montre son image, son nom et son numéro là où il est partagé. LinkedIn, WhatsApp et les autres en gardent leur propre copie\u00a0: elle peut y rester une fois votre poisson supprimé, et Asciarium ne peut pas la retirer.'
            },
            links: {
                item: 'Ses liens',
                meta: "publics · jusqu'à ce que vous les retiriez",
                what: 'Si vous en ajoutez\u00a0: LinkedIn, GitHub, votre propre site, affichés sur la carte de votre poisson.',
                own: "N'ajoutez que les vôtres\u00a0: personne ne les vérifie. L'éditeur peut retirer définitivement les liens d'un poisson.",
                change: "Tant que votre poisson nage, modifiez-les ou retirez-les avec «\u00a0Vos liens\u00a0»\u00a0: un lien retiré quitte la base aussitôt\u00a0; il peut encore apparaître une minute environ à qui ouvre la page, plus longtemps si la base est en panne, et jusqu'au rechargement sur une page déjà ouverte."
            },
            cookie: {
                item: 'Un cookie',
                meta: 'votre navigateur · 400\u00a0jours',
                what: "contient l'identifiant signé de votre poisson, posé quand vous en créez un.",
                why: 'Il reconnaît votre poisson à votre retour, en refuse un second, et vous permet de signaler des poissons et de modifier vos liens.',
                age: 'Il dure 400\u00a0jours et se renouvelle à chaque visite, même après la suppression de votre poisson. Strictement nécessaire à un service que vous avez demandé, il est exempté de consentement.'
            },
            network: {
                item: 'Empreintes de réseau',
                meta: 'jamais affichées · environ un jour',
                what: 'Deux empreintes irréversibles de votre réseau, calculées à partir de votre adresse IP (en IPv6, son /64) et de sa plage (IPv4 /24, IPv6 /48), avec une clé secrète et la date du jour\u00a0: elles changent chaque jour.',
                why: 'Elles freinent les abus\u00a0: robots, signalements en masse, recherches à la chaîne.',
                gone: "La base de données les efface en 24\u00a0heures au plus\u00a0; nos serveurs gardent aussi des compteurs en mémoire, remis à zéro à leur première requête après minuit (UTC) ou à leur redémarrage. Asciarium n'enregistre jamais l'adresse IP elle-même. Pour parer aux afflux de requêtes, le pare-feu de Vercel compte, selon une règle fixée par l'éditeur, les requêtes de chaque adresse IP vers l'API et les pages des poissons, par périodes de 10\u00a0minutes."
            },
            reports: {
                item: 'Vos signalements',
                meta: "l'éditeur · 24\u00a0heures",
                what: "Le poisson signalé, l'identifiant de votre poisson, l'empreinte de votre plage et l'heure, effacés au bout de 24\u00a0heures. D'ici là, l'éditeur peut voir quel poisson a fait chaque signalement, pour écarter les signalements de mauvaise foi.",
                hide: "Des signalements venus de 3\u00a0plages de réseau en 24\u00a0heures masquent un poisson jusqu'à ce que l'éditeur le vérifie\u00a0; 5\u00a0poissons au plus sont masqués ainsi chaque jour. Le poisson de l'éditeur, étiqueté Owner, n'est jamais masqué ainsi\u00a0: l'éditeur lit lui-même les signalements qui le visent. Vos signalements comptent pour masquer un poisson une fois que votre poisson nage depuis un jour\u00a0; avant, un signalement ne masque rien et ne garde rien de votre poisson, mais peut porter le poisson signalé à l'attention de l'éditeur. Tout signalement d'un autre poisson est décompté de la limite quotidienne de votre réseau.",
                decision: "Aucune décision produisant un effet juridique n'est automatisée."
            },
            searches: {
                item: 'Vos recherches',
                meta: 'non conservées',
                what: "Ce que vous cherchez, un pseudo LinkedIn ou GitHub, passe dans l'adresse de la requête que la page envoie. Asciarium n'en garde rien.",
                vercel: "Les journaux de requêtes de Vercel enregistrent cette adresse comme toutes les autres, et l'éditeur peut les consulter pendant l'heure qui suit chaque requête\u00a0; le réseau de Vercel garde la réponse une minute environ."
            },
            choices: {
                item: 'Vos choix',
                meta: 'votre navigateur seulement',
                what: "Le thème, la langue, la pause, si vous avez fermé ou suivi les astuces de la première visite, et le jour de votre dernière plongée complète dans l'aquarium\u00a0: gardés dans votre navigateur, jamais envoyés.",
                keys: 'Leurs clés\u00a0:',
                local: "Télécharger l'image ou l'autocollant d'un poisson, en copier le texte et nourrir les poissons se font entièrement dans votre navigateur."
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
            hostText: 'Vercel Inc., 440\u00a0N Barranca Avenue #4133, Covina, CA 91723, États-Unis.'
        },
        rights: {
            title: 'Vos droits',
            remove: 'Retirer un poisson ou un lien',
            removeText: "Le vôtre ou celui d'un autre\u00a0: envoyez le numéro du poisson à",
            report: 'Vous pouvez aussi signaler un poisson depuis la liste des poissons.',
            data: 'Vos données',
            dataText:
                'Accès, rectification, effacement, limitation\u00a0: à la même adresse. Vous recevez une réponse sous un mois\u00a0; pour une demande complexe, ce délai peut être prolongé de deux mois au plus, et la raison vous en est donnée dans le premier mois.',
            object: 'Vous opposer',
            objectText:
                'Vous pouvez à tout moment vous opposer au traitement de vos données, pour des raisons tenant à votre situation particulière\u00a0: écrivez à la même adresse.',
            complaint: 'Une réclamation',
            complaintText: 'Auprès de la CNIL\u00a0:'
        },
        fine: {
            title: 'Le détail juridique',
            controller: 'Responsable du traitement',
            controllerText: "l'éditeur, ci-dessus.",
            purposes: 'Finalités',
            purposesText:
                "afficher votre poisson et ses liens, le retrouver à votre retour, protéger l'aquarium des abus.",
            basis: 'Base légale',
            basisText: "l'intérêt légitime, RGPD art.\u00a06.1.f.",
            processors: 'Sous-traitants',
            processorsText:
                'Vercel Inc. (hébergement\u00a0; fonctions à Francfort, pages servies par son réseau mondial\u00a0; États-Unis, Data Privacy Framework UE-États-Unis)\u00a0; Upstash, Inc. (base de données à Francfort\u00a0; clauses contractuelles types et Data Privacy Framework).',
            logs: 'Journaux de requêtes',
            logsText:
                "Vercel garde les siens (adresse IP, navigateur) selon sa propre politique. L'éditeur peut les consulter pendant l'heure qui suit chaque requête\u00a0: le chemin, le navigateur et son heure.",
            backup: 'Sauvegarde',
            backupText:
                "l'éditeur garde une sauvegarde des poissons et de leurs liens, jamais des empreintes ni des signalements, sur son ordinateur personnel\u00a0; chaque nouvelle remplace la précédente.",
            content: 'Contenus',
            contentText: 'les textes et les dessins appartiennent à leurs auteurs.'
        }
    }
};
