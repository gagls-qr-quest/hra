// Modul HRA – hráčska aplikácia QR Questu
// ------------------------------------------------------------------
// Spoločné funkcie (načítanie questu, postup hráča, adresy) sú v shared/v1/qrq.js.
// Formát dát: https://github.com/gagls-qr-quest/gagls-qr-quest.github.io/blob/main/FORMAT.md
//
// Vyskúšaj:  .../hra/                  → úvod questu
//            .../hra/?s=G6A9WP         → naskenované stanovište (Skrinky v ukážke)
//            .../hra/?q=draft          → rozpracovaný quest z editora (neskôr)
// ------------------------------------------------------------------
import { 
  loadQuest, 
  getQuestId, 
  getParam,
  loadProgress,
  saveProgress,
 } from 'https://gagls-qr-quest.github.io/shared/v1/qrq.js';

const nazov = document.querySelector('#nazov');
const obsah = document.querySelector('#obsah');

/** Vytvorí odsek s textom. Text vkladáme cez textContent, nie cez innerHTML (bezpečnosť – 12. stretnutie). */
function odsek(text, trieda = '') {
  const p = document.createElement('p');
  p.textContent = text;
  if (trieda) p.className = trieda;
  return p;
}
function normalizuj(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function najdiStanoviste(quest, kod) {
  if (!quest || !Array.isArray(quest.stations)) {
    return undefined;
  }
  const hladanyKod = normalizuj(kod);
  return quest.stations.find(
    (stanoviste) => normalizuj(stanoviste.code) === hladanyKod);
}
function ziskajPostup(questId) {
  const ulozeny = loadProgress(questId);
  if (ulozeny && typeof ulozeny === 'object') {
    ulozeny.stations ??= {};
    return ulozeny;
  }
  return { questId, stations: {} };
}

function ulozPostup(questId, postup) {
  saveProgress(postup);
}

function vykresliStanoviste(stanoviste) {
const nazovStanovista = stanoviste.name;
const textOtazky =stanoviste.task.question;
const suroveOdpovede=stanoviste.task.answers;

  let spravneOdpovede = [];
  if (Array.isArray(suroveOdpovede)) {
    spravneOdpovede = suroveOdpovede;
  } else if (suroveOdpovede !== undefined && suroveOdpovede !== null) {
    spravneOdpovede = [suroveOdpovede];
  }
 const postup = ziskajPostup(questId);
  const kluc = stanoviste.code ?? stanoviste.id;
  const teraz = new Date().toISOString();

  postup.stations[kluc] ??= {
    foundAt: teraz,
    solvedAt: null,
    attempts: 0,
    points: 0,
  };
  postup.stations[kluc].foundAt ??= teraz;

  const uzVyriesene = Boolean(postup.stations[kluc].solvedAt);

  const nadpis = document.createElement('h2');
  nadpis.textContent = nazovStanovista;

  const otazka = odsek(textOtazky || 'Otázka sa nenačítala (skontroluj konzolu F12).');

  if (uzVyriesene) {
    obsah.replaceChildren(
      nadpis,
      otazka,
      odsek('Už vyriešené', 'qrq-ok'),
      odsek(`Body: ${postup.stations[kluc].points ?? 0} · Pokusy: ${postup.stations[kluc].attempts ?? 0}`, 'qrq-muted'),
    );
    return;
  }
  ulozPostup(questId, postup);

  const nadpis = document.createElement('h2');
  nadpis.textContent = nazovStanovista;

  const otazka = odsek(textOtazky || 'Otázka sa nenačítala (skontroluj konzolu F12).');

  const formular = document.createElement('form');
  formular.className = 'qrq-form';

  const vstup = document.createElement('input');
  vstup.type = 'text';
  vstup.className = 'qrq-input';
  vstup.placeholder = 'Tvoja odpoveď';
  vstup.autocomplete = 'off';
  vstup.required = true;

  const tlacidlo = document.createElement('button');
  tlacidlo.type = 'submit';
  tlacidlo.className = 'qrq-btn';
  tlacidlo.textContent = 'Over';

  const spatnaVazba = odsek('', 'qrq-feedback');

  formular.append(vstup, tlacidlo);

  formular.addEventListener('submit', (udalost) => {
    udalost.preventDefault();
    if (!vstup.value.trim()) return;
    const aktualnyPostup = ziskajPostup(questId);
    aktualnyPostup.stations[kluc] ??= {
      foundAt: postup.stations[kluc].foundAt ?? new Date().toISOString(),
      solvedAt: null,
      attempts: 0,
      points: 0,
    };

    aktualnyPostup.stations[kluc].attempts += 1;

    const normalizovanyVstup = normalizuj(vstup.value);
    const jeSpravne = spravneOdpovede.some(
      (spravna) => normalizuj(spravna) === normalizovanyVstup
    );

    if (jeSpravne) {
      aktualnyPostup.stations[kluc].solvedAt = new Date().toISOString();
      aktualnyPostup.stations[kluc].points =
        stanoviste.task?.points ?? stanoviste.points ?? 0;
        
        ulozPostup(questId, aktualnyPostup);

      spatnaVazba.textContent = 'Správne!';
      spatnaVazba.className = 'qrq-ok';
      vstup.disabled = true;
      tlacidlo.disabled = true;
    } else {
      ulozPostup(questId, aktualnyPostup);

      spatnaVazba.textContent = 'Skús znova';
      spatnaVazba.className = 'qrq-error';
      vstup.focus();
      vstup.select();
    }
  });

  obsah.replaceChildren(nadpis, otazka, formular, spatnaVazba);
}

async function spusti() {
  const questId = getQuestId();
  const kod = getParam('s'); // kód stanovišťa z QR kódu

  try {
    const quest = await loadQuest(questId);
  
    if (!kod) {
      obsah.replaceChildren(
        odsek(quest.intro),
        odsek('Naskenuj QR kód na stanovišti fotoaparátom v mobile.', 'qrq-muted'),
      );
      return;
    }

const stanoviste = najdiStanoviste(quest, kod);

    if (!stanoviste) {
      obsah.replaceChildren(odsek('Tento QR kód nepoznám', 'qrq-error'));
      return;
    }

    vykresliStanoviste(stanoviste,questId);
  }catch (chyba) {
    obsah.replaceChildren(odsek(chyba.message, 'qrq-error'));
    console.error(chyba);
  }
}

spusti();
