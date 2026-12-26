// L'adresse des contrôles : celle écrite dans zz-adresse.txt, ou une imitation locale pour la répétition (ZZ_REPETITION=1).
import fs from 'node:fs';
export const BASE = process.env.ZZ_REPETITION ? 'http://127.0.0.1:8899' : fs.readFileSync(new URL('./zz-adresse.txt', import.meta.url), 'utf8').trim();
if (!['https://app.kalimati.ma', 'http://127.0.0.1:8899'].includes(BASE)) throw new Error(`adresse refusée : ${BASE}`);
