/**
 * Drives the real app in Chromium. Every scenario has its own page, and they run side by side.
 *   npm run e2e              all of them
 *   npm run e2e -- texte     only those whose name contains "texte"
 * Needs Playwright (npm i --no-save playwright && npx playwright install chromium).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer as http } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright'), dir = import.meta.dirname, out = join(dir, 'out'), media = f => join(dir, 'media', f); mkdirSync(out, { recursive: true });
const only = process.argv[2] ?? '', vite = await createServer({ root: join(dir, '..'), server: { port: 0 }, logLevel: 'error' }); await vite.listen(); const url = vite.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const ok = (v, what) => { if (!v) throw new Error(what); }, same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what} : ${JSON.stringify(a)} au lieu de ${JSON.stringify(b)}`);
const probe = f => { try { return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', f], { encoding: 'utf8' })).streams; } catch { return null; } };

async function open(o = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, ...o }), page = await ctx.newPage(); page.setDefaultTimeout(30000); page.faults = []; page.on('pageerror', e => page.faults.push(e.message)); page.on('console', m => { if (m.type() === 'error' || /INVALID_OPERATION/.test(m.text())) page.faults.push(m.text()); });
  await page.goto(url); await page.waitForFunction('window.linx?.s.ready && window.linx.player'); return page;
}
const pick = (p, name) => p.getByRole('radio', { name }).check();
const shots = p => p.evaluate(() => window.linx.s.project.shots), project = p => p.evaluate(() => window.linx.s.project);
/** Exports through the interface and returns what ffprobe says of the file. */
async function film(page, name) {
  await page.getByRole('button', { name: 'Exporter', exact: true }).click(); await pick(page.getByRole('dialog'), '720p'); await page.getByRole('button', { name: 'Lancer le rendu' }).click();
  const save = page.getByRole('button', { name: 'Télécharger le MP4' }); await save.waitFor({ timeout: 100000 }); const [d] = await Promise.all([page.waitForEvent('download'), save.click()]), f = join(out, name + '.mp4'); await d.saveAs(f); return { file: f, name: d.suggestedFilename(), streams: probe(f) };
}

const tests = {
  async 'texte vers plans'() {
    const p = await open(); await p.getByLabel('Décrivez le plan').fill('Un phare dans la tempête, nuit, éclairs, orbite gauche, 5 s, carré\nUn monolithe dans le désert, crash zoom'); await p.getByRole('button', { name: 'Créer les plans' }).click();
    await p.getByText(/Linx a compris : .*Phare.*Éclairs/).waitFor(); const s = await shots(p); same(s.length, 4, 'nombre de plans'); same(s[0].source, { kind: 'world', world: 'ocean', subject: 'phare' }, 'décor'); same([s[0].time, s[0].duration, s[0].moves[0].id, s[1].moves[0].id], ['nuit', 5, 'orbite-g', 'crash-in'], 'réglages'); same((await project(p)).format, '1:1', 'format');
    await p.getByRole('button', { name: 'Annuler' }).click(); same((await shots(p)).length, 3, 'annuler'); await p.getByRole('button', { name: 'Rétablir' }).click(); same((await shots(p)).length, 4, 'rétablir');
    await p.getByRole('button', { name: /^Plan 2/ }).click(); await p.getByLabel('Décrivez le plan').fill('Un chat roux joue du piano dans un salon'); await p.getByRole('button', { name: 'Créer le plan' }).click(); await p.getByText('Rien de reconnu.').waitFor(); await p.getByRole('button', { name: 'Passer à l’IA gratuite' }).click(); same((await project(p)).engine, 'ltx', 'moteur'); return p;
  },
  async 'réglages du plan et montage'() {
    const p = await open(); const tab = n => p.getByRole('tab', { name: n }).click(), sel = () => p.evaluate(() => window.linx.shot);
    await p.getByRole('button', { name: 'Orbite 360°' }).click(); await p.getByRole('button', { name: 'Drone FPV' }).click(); await p.getByRole('button', { name: 'Vertigo' }).click(); same((await sel()).moves.map(m => m.id), ['orbite-360', 'fpv', 'vertigo'], 'trois mouvements au plus');
    await tab('Optique'); await pick(p, '85 mm'); await p.getByRole('switch', { name: 'Anamorphique' }).check(); await tab('Look'); await p.getByRole('button', { name: 'Noir et blanc' }).click(); await tab('Effets'); await p.getByRole('switch', { name: 'Braises' }).check(); await tab('Titre'); await p.getByLabel('Texte', { exact: true }).last().fill('Été à Çeşme'); await tab('Son'); await pick(p, 'Pulsation');
    const s = await sel(); same([s.focal, s.anamorphic, s.look.id, s.fx[0].id, s.title.text], [85, true, 'noir', 'braises', 'Été à Çeşme'], 'réglages'); await p.getByRole('button', { name: 'Caler les coupes' }).click();
    const cuts = await p.evaluate(() => { const l = window.linx.s.project.shots; return l.map(x => x.duration); }); ok(cuts.every(d => d >= 1), 'durées');
    await p.getByRole('button', { name: 'Dupliquer le plan' }).click(); await p.getByRole('button', { name: 'Reculer le plan' }).click(); await p.getByRole('button', { name: 'Supprimer le plan' }).click(); same((await shots(p)).length, 3, 'plans après suppression'); await p.getByLabel(/Raccord entre le plan 1/).selectOption('glitch'); same((await shots(p))[1].transition, 'glitch', 'raccord');
    await p.getByRole('button', { name: 'Enregistrer au micro' }).click(); await p.waitForTimeout(700); await p.getByRole('button', { name: 'Arrêter' }).click(); await p.getByText('Volume de la voix').waitFor(); return p;
  },
  async 'photo, fin et relief'() {
    const p = await open(); await pick(p, 'Photo'); await p.getByLabel('Ajouter une photo').setInputFiles(media('photo.jpg')); await p.getByText('photo.jpg').waitFor(); await p.getByLabel('Ajouter une image de fin').setInputFiles(media('fin.jpg')); await p.getByText('fin.jpg').waitFor();
    const s = await p.evaluate(() => window.linx.shot); ok(s.source.kind === 'photo' && s.source.end, 'image de fin'); same(s.look.id, 'naturel', 'couleurs d’origine'); await p.waitForTimeout(4000);
    const lit = await p.evaluate(() => { const c = document.querySelector('.frame canvas'), o = new OffscreenCanvas(32, 32), x = o.getContext('2d'); x.drawImage(c, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let m = 0; for (let i = 0; i < d.length; i += 4) m += d[i + 1]; return m / 1024; }); ok(lit > 25 && lit < 235, `image visible (${lit})`); return p;
  },
  async 'vidéo, export et bibliothèque'() {
    const p = await open({ viewport: { width: 1280, height: 800 } }); await p.evaluate(() => { const l = window.linx; l.edit(q => ({ ...q, format: '16:9', shots: [q.shots[0]] })); }); await p.getByRole('tab', { name: 'Caméra' }).waitFor();
    await p.evaluate(() => window.linx.set({ tab: 'camera' })); await pick(p, 'Vidéo'); await p.getByLabel('Ajouter une vidéo').setInputFiles(media('clip.mp4')); await p.getByText('clip.mp4').waitFor(); same((await shots(p))[0].duration, 2, 'durée reprise de la vidéo');
    await p.evaluate(() => window.linx.tune({ duration: 0.5 })); await p.getByLabel('Nom du film').fill('Mon été'); const f = await film(p, 'video'); same(f.name, 'Mon-ete.mp4', 'nom du fichier');
    if (f.streams) { const v = f.streams.find(s => s.codec_type === 'video'), a = f.streams.find(s => s.codec_type === 'audio'); same([v.codec_name, v.width, v.height, v.nb_frames, a?.codec_name], ['h264', 1280, 720, '12', 'aac'], 'fichier'); }
    await p.getByRole('button', { name: 'Fermer', exact: true }).click(); await p.waitForTimeout(700); await p.reload(); await p.getByRole('link', { name: 'Bibliothèque' }).click(); await p.getByRole('button', { name: /Mon été/ }).click(); await p.getByRole('button', { name: 'Rouvrir le projet' }).click(); same((await project(p)).name, 'Mon été', 'projet rouvert');
    await p.getByRole('link', { name: 'Bibliothèque' }).click(); await p.getByRole('button', { name: /Mon été/ }).click(); await p.getByRole('button', { name: 'Supprimer' }).click(); await p.getByRole('button', { name: 'Supprimer' }).click(); await p.getByText('Rien ici').waitFor(); return p;
  },
  async 'reel de trois décors avec transitions'() {
    const p = await open(); await p.evaluate(() => { const l = window.linx; l.edit(q => ({ ...q, format: '1:1', shots: q.shots.map((s, i) => ({ ...s, duration: 0.25, transition: i ? 'fondu' : 'coupe' })) })); }); const f = await film(p, 'reel');
    if (f.streams) { same([f.streams[0].width, f.streams[0].height], [720, 720], 'taille'); const luma = execFileSync('ffmpeg', ['-v', 'error', '-i', f.file, '-vf', 'scale=1:1,format=gray', '-f', 'rawvideo', '-']); ok([...luma].every(v => v > 24), `aucune image noire (${[...luma].join(' ')})`); } return p;
  },
  async 'ComfyUI, de la photo au clip'() {
    const seen = []; let polls = 0; const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, srv = http((q, r) => {
      const send = (b, t = 'application/json') => { r.writeHead(200, { ...cors, 'content-type': t }); r.end(b); }, path = q.url.split('?')[0]; if (q.method === 'OPTIONS') return send(''); seen.push(`${q.method} ${path}`); let body = ''; q.on('data', d => { body += d; }); q.on('end', () => {
        if (path === '/upload/image') return send('{"name":"a.png","subfolder":""}'); if (path === '/prompt') { const g = JSON.parse(body).prompt; seen.push(g['5'].inputs.text, String(g['7'].inputs.length)); return send('{"prompt_id":"x1"}'); }
        if (path === '/history/x1') return send(polls++ ? '{"x1":{"status":{"status_str":"success"},"outputs":{"11":{"images":[{"filename":"Linx.mp4","subfolder":"video","type":"output"}]}}}}' : '{}'); send(readFileSync(media('clip.mp4')), 'video/mp4'); }); }); await new Promise(k => srv.listen(0, k));
    try {
      const p = await open(); await p.getByRole('link', { name: 'Réglages' }).click(); await p.getByLabel('Adresse de ComfyUI').fill(`http://127.0.0.1:${srv.address().port}/`); await p.getByRole('link', { name: 'Studio', exact: true }).click(); await pick(p, 'Photo'); await p.getByLabel('Ajouter une photo').setInputFiles(media('photo.jpg')); await p.getByText('photo.jpg').waitFor();
      await pick(p, 'Votre carte graphique'); await p.getByLabel('Que se passe-t-il ?').fill('Le vent se lève'); await p.getByRole('button', { name: 'Générer ce plan' }).click(); await p.getByText(/Plan généré avec Wan 2.2/).waitFor();
      const s = await p.evaluate(() => window.linx.shot); same([s.source.kind, s.from.kind, s.duration], ['video', 'photo', 2], 'clip placé'); ok(seen.some(x => /^Le vent se lève\. Camera: slow dolly in/.test(x)), 'consigne envoyée'); same(seen.filter(x => x.startsWith('POST')), ['POST /upload/image', 'POST /prompt'], 'appels'); await p.getByRole('button', { name: 'Générer à nouveau' }).waitFor(); await p.getByRole('link', { name: 'Bibliothèque' }).click(); await p.getByRole('button', { name: /Le vent se lève/ }).waitFor(); return p;
    } finally { srv.close(); }
  },
  async 'Gemini, clé absente puis refusée puis valide'() {
    const p = await open(); let mode = 'refus', sent; await p.route('https://generativelanguage.googleapis.com/**', r => { if (r.request().method() === 'POST') sent = r.request(); return mode === 'refus' ? r.fulfill({ status: 400, json: { error: { message: 'API key not valid. Please pass a valid API key.' } } }) : r.fulfill({ json: { id: 'i', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'video', mime_type: 'video/mp4', data: readFileSync(media('clip.mp4')).toString('base64') }] }] } }); });
    await pick(p, 'Google Gemini Omni'); await p.getByLabel('Décrivez le plan').fill('Un chat roux sur un toit de Paris'); await p.getByLabel('Dialogue').fill('Bonsoir Paris'); await p.getByRole('button', { name: 'Générer ce plan' }).click(); await p.getByText(/Ajoutez votre clé Gemini/).waitFor(); await p.getByRole('button', { name: 'Ouvrir les réglages' }).click(); await p.getByLabel('Clé Gemini').fill('cle-de-test'); await p.getByRole('link', { name: 'Studio', exact: true }).click();
    const go = p.getByRole('button', { name: 'Générer ce plan' }); await go.click(); await p.getByText(/Google refuse cette clé/).waitFor(); mode = 'ok'; await go.click(); await p.getByText(/Plan généré avec Gemini Omni/).waitFor(); const b = sent.postDataJSON(); ok(b.input.includes('says: "Bonsoir Paris"') && b.response_format.resolution === '4k' && b.response_format.aspect_ratio === '9:16', 'demande'); same(sent.headers()['x-goog-api-key'], 'cle-de-test', 'clé dans l’en-tête'); p.faults = p.faults.filter(x => !/status of 400/.test(x)); return p;
  },
  async 'lecture avec le son'() {
    const p = await open(); await p.evaluate(() => { const l = window.linx; l.edit(q => ({ ...q, format: '1:1', shots: q.shots.map(s => ({ ...s, duration: 2 })) })); l.player.seek(0); }); await p.getByRole('button', { name: 'Lire' }).click(); await p.waitForTimeout(6000);
    const r = await p.evaluate(() => { const q = window.linx.player; return { t: q.t, on: q.playing, state: q.ctx?.state, mix: q.mix?.buf.duration, node: !!q.node, step: q.step }; }); ok(r.on && r.state === 'running' && r.mix > 4 && r.node, 'lecture en cours ' + JSON.stringify(r)); ok(r.step < 3, 'image allégée sur un ordinateur lent'); await p.getByRole('button', { name: 'Pause' }).click(); const a = await p.evaluate(() => window.linx.player.t); await p.waitForTimeout(400); same(await p.evaluate(() => window.linx.player.t), a, 'pause'); return p;
  },
  async 'accessibilité et petit écran'() {
    const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8'), bad = []; const check = async (p, where) => { await p.evaluate(axe); for (const v of (await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }))).violations) bad.push(`${where} / ${v.id} / ${v.nodes.slice(0, 3).map(n => n.target).join(' ')}`); };
    const p = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); for (const t of ['Source', 'Caméra', 'Optique', 'Look', 'Effets', 'Son', 'Titre']) { await p.getByRole('tab', { name: t }).click(); await check(p, t); same(await p.evaluate(() => document.documentElement.scrollWidth), 390, `largeur, ${t}`); }
    await p.evaluate(() => window.linx.set({ render: { step: 'run', progress: { done: 1, total: 340, left: 19800 }, stop: new AbortController() } })); await p.getByText('Ce rendu sera long').waitFor(); await check(p, 'Rendu'); same(await p.evaluate(() => document.documentElement.scrollWidth), 390, 'largeur, rendu'); await p.getByRole('button', { name: 'Annuler le rendu' }).click(); await p.getByText('Arrêt après l’image en cours').waitFor(); await p.evaluate(() => window.linx.set({ render: null }));
    await p.getByRole('button', { name: 'Exporter', exact: true }).click(); await check(p, 'Export'); await p.keyboard.press('Escape'); await p.getByRole('link', { name: 'Réglages' }).click(); await check(p, 'Réglages'); await p.getByRole('link', { name: 'Bibliothèque' }).click(); await check(p, 'Bibliothèque'); same(bad, [], 'accessibilité'); return p;
  },
};

const list = Object.entries(tests).filter(([n]) => n.includes(only)); let failed = 0, next = 0; const width = Number(process.env.E2E_WORKERS ?? 3);
await Promise.all(Array.from({ length: width }, async () => { while (next < list.length) { const [name, f] = list[next++], t = Date.now(); let page; try { page = await f(); same(page.faults, [], 'erreurs dans la console'); console.log(`ok     ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { failed++; console.log(`ÉCHEC  ${name}\n       ${String(e.message).split('\n').slice(0, 6).join('\n       ')}`); if (page) writeFileSync(join(out, 'echec.png'), await page.screenshot()); } await page?.context().close(); } }));
await browser.close(); await vite.close(); console.log(failed ? `${failed} échec(s) sur ${list.length}` : `${list.length} scénarios réussis`); process.exit(failed ? 1 : 0);
