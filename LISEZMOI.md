# TMK
Tchat IA public (tmk.paceapp.fr) : 3 questions gratuites, puis connexion et trois offres (2 € les 10, 5 € les 30, 20 € les 200 ; `PACKS` dans core.ts et app.js). Site statique (GitHub Pages) + Supabase + Venice + Stripe. Sans Lovable.

Règles : échanges enregistrés dans `tmk_log` sans compte ni e-mail, 30 jours, seulement si la page affiche l'avis (`avis: 1`) ; ne jamais y ajouter d'identifiant sans changer les conditions ; chaque demande passe par le contrôle de `core.ts` avant la réponse, et un contrôle illisible rend la question ; prix et crédits décidés par le serveur ; le webhook ne traite que `metadata.app = tmk`.

Secrets Supabase : VENICE_API_KEY, TMK_STRIPE_SECRET_KEY, TMK_STRIPE_WEBHOOK_SECRET. Réglages Auth : connexion anonyme activée, code à 6 chiffres dans les modèles « Magic link » et « Change email » (`{{ .Token }}`), protection anti-robots conseillée.

Base partagée avec Bonplein et Lobby (choix de coût) : tout est préfixé `tmk_`, ne jamais compter ni lire `auth.users` sans passer par `tmk_accounts`. Les réglages Auth (connexion anonyme, modèles d'e-mail, expéditeur) sont communs aux trois sites.

Panneau : `/admin/` (compte administrateur seulement, vérifié en base par `tmk_is_admin`). Textes modifiables = `tmk_settings` (prompt, regles, fixe, criteres, socle, rappel, refus_*). Le verrou (`LOCK`, `LOCK_PROMPT`, `FORMAT` dans core.ts) ne se modifie pas : il double le contrôle dès que socle ou rappel est réécrit, et suit « fixe ».

À chaque mise en ligne : augmenter `VERSION` et ajouter une ligne à `VERSIONS` (app.js), mettre le même numéro dans les `?v=` de index.html et admin/index.html, et donner le numéro à Samy. Les pages ouvertes lisent ce `?v=` pour proposer « Mettre à jour ».

Anti-abus (0008) : 1re question sans compte, les suivantes avec e-mail ; mêmes compteurs par connexion, par navigateur et par boîte aux lettres (`tmk_free_left`) ; adresses jetables dans `tmk_throwaway`. Webhook Stripe à abonner à : checkout.session.completed, checkout.session.async_payment_succeeded, charge.refunded, charge.dispute.created.

Support : Tidio (même compte que PaceApp), chargé au clic seulement, visiteurs étiquetés « tmk ».

Charte : deux couleurs (vert profond, menthe) et `--hot` pour l'action principale seulement ; la liste des endroits permis est en tête du bloc « Charte » de style.css.

Appli : `sw.js` (cache, notifications), `bienvenue.js` (installation, notifications, présentation). Clés d'envoi créées par `tmk-push` dans `tmk_push_keys`, jamais ailleurs.

Dictée : `voix.js`, trois façons selon l'appareil (mots du navigateur + enregistrement, mots du navigateur seuls, petits passages transcrits). Le choix est retenu dans `localStorage` `tmk.micro`. `tmk-voice` transcrit le son ou remet au propre un texte dicté.

Historique : `historique.js` + `tmk_chats` + espace privé `tmk-photos`. Synchronisé pour les comptes par e-mail ; en cas de changements différents sur deux appareils, les deux versions sont gardées.

Provenance : lien `https://tmk.paceapp.fr/?de=nom` → `tmk_visit` → « D'où viennent les gens » dans l'admin.
