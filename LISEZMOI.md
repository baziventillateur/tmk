# TMK
Tchat IA public (tmk.paceapp.fr) : 3 questions gratuites, puis connexion et 5 € les 20 questions. Site statique (GitHub Pages) + Supabase + Venice + Stripe. Sans Lovable.

Règles : aucune conversation côté serveur ni dans les journaux ; chaque demande passe par le contrôle de `core.ts` avant la réponse, et un contrôle illisible rend la question ; prix et crédits décidés par le serveur ; le webhook ne traite que `metadata.app = tmk`.

Secrets Supabase : VENICE_API_KEY, TMK_STRIPE_SECRET_KEY, TMK_STRIPE_WEBHOOK_SECRET. Réglages Auth : connexion anonyme activée, code à 6 chiffres dans les modèles « Magic link » et « Change email » (`{{ .Token }}`), protection anti-robots conseillée.

Base partagée avec Bonplein et Lobby (choix de coût) : tout est préfixé `tmk_`, ne jamais compter ni lire `auth.users` sans passer par `tmk_accounts`. Les réglages Auth (connexion anonyme, modèles d'e-mail, expéditeur) sont communs aux trois sites.

Panneau : `/admin/` (compte administrateur seulement, vérifié en base par `tmk_is_admin`). Consignes modifiables = `tmk_settings.prompt` ; `FIXED_PROMPT` et `JUDGE` (core.ts) restent fixes et affichés en lecture seule, textes lus dans la fonction en ligne.

À chaque mise en ligne : augmenter `VERSION` et ajouter une ligne à `VERSIONS` (app.js), mettre le même numéro dans les `?v=` de index.html et admin/index.html, et donner le numéro à Samy. Les pages ouvertes lisent ce `?v=` pour proposer « Mettre à jour ».

Charte : deux couleurs (vert profond, menthe) et `--hot` pour l'action principale seulement ; la liste des endroits permis est en tête du bloc « Charte » de style.css.
