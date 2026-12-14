# Genesis — The Isle TCG
Démo fan-made non officielle. Nuxt 3, TypeScript, Vue 3, CSS. Node 22 recommandé.

## Démarrer
```sh
npm install
npm run dev
```
Ouvrir http://localhost:3000.

## Netlify
```sh
npm run generate
```
Déposer `.output/public` dans Netlify Drop, ou connecter le dépôt Git au projet Netlify existant. Le fichier netlify.toml configure la génération statique.

## Cartes
132 entrées prévues, 12 espèces avec liens Canva, 10 à venir. 12 illustrations originales intégrées : Omniraptor (007–012) et Herrerasaurus (043–048), au format WebP. Les boosters tirent uniquement parmi ces cartes. Les autres cartes restent des aperçus temporaires. Les probabilités sont des règles de démo, non officielles. La collection est stockée dans localStorage, export JSON possible. Pas de compte ni serveur. Pas encore d'export PDF ou PNG depuis le site, ni de routes individuelles (fiches en modal).

## Vérification
Les dépendances doivent être installées avant de tester ou compiler le projet. Aucun déploiement automatique.
