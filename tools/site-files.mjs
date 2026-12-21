// site-files.mjs — liste unique des fichiers publiés de l'application.
// Partagée par tools/build-pages.mjs (GitHub Pages) et tools/build-vercel.mjs (Vercel),
// pour que les deux hébergements publient exactement les mêmes fichiers
// (jamais docs/, supabase/, tools/, journaux .log ni AGENTS.md).
export const FILES = ['index.html', 'boot-guard.js', 'theme-boot.js', 'style.css', 'app.js', 'db.js', 'data.js', 'speech.js', 'media.js', 'editor.js', 'backup.js', 'manifest.webmanifest', 'sw.js'];
// Lot I (v10.79) : les feuilles css/lot-i-*.css complètent style.css ; sans elles,
// l'artefact publié et les tests Playwright servaient la coque sans le nouveau design.
export const DIRS = ['assets', 'contenu', 'css', 'decouvrir', 'icons', 'locales', 'modules', 'voix'];
export const REQUIRED = ['index.html', 'app.js', 'sw.js'];
