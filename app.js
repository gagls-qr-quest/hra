// Modul HRA – hráčska aplikácia QR Questu
// ------------------------------------------------------------------
// Spoločné funkcie (načítanie questu, postup hráča, adresy) sú v shared/v1/qrq.js.
// Formát dát: https://github.com/gagls-qr-quest/gagls-qr-quest.github.io/blob/main/FORMAT.md
//
// Vyskúšaj:  .../hra/                  → úvod questu
//            .../hra/?s=G6A9WP         → naskenované stanovište (Skrinky v ukážke)
//            .../hra/?q=draft          → rozpracovaný quest z editora (neskôr)
// ------------------------------------------------------------------
import { loadQuest, getQuestId, getParam } from 'https://gagls-qr-quest.github.io/shared/v1/qrq.js';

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
    (stanoviste) => normalizuj(stanoviste.code ?? stanoviste.kod ?? stanoviste.id) === hladanyKod
  );
}

function vykresliStanoviste(stanoviste) {
  console.log('Načítané stanovište:', stanoviste);

 const nazovStanovista = stanoviste.name ?? stanoviste.title ?? stanoviste.nazov ?? 'Stanovište';

  const surovaOtazka =
    stanoviste.task?.question ??
    stanoviste.question ??
    stanoviste.otazka ??
    stanoviste.prompt ??
    stanoviste.task ??
    stanoviste.zadanie ??
    stanoviste.text ??
    '';

  const textOtazky =
    typeof surovaOtazka === 'string'
      ? surovaOtazka
      : surovaOtazka?.text ?? surovaOtazka?.question ?? '';

  const suroveOdpovede =
    stanoviste.task?.answers ??
    stanoviste.task?.answer ??
    stanoviste.answers ??
    stanoviste.odpovede ??
    stanoviste.answer ??
    stanoviste.odpoved;

  let spravneOdpovede = [];
  if (Array.isArray(suroveOdpovede)) {
    spravneOdpovede = suroveOdpovede;
  } else if (suroveOdpovede !== undefined && suroveOdpovede !== null) {
    spravneOdpovede = [suroveOdpovede];
  }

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

    const normalizovanyVstup = normalizuj(vstup.value);
    const jeSpravne = spravneOdpovede.some(
      (spravna) => normalizuj(spravna) === normalizovanyVstup
    );

    if (jeSpravne) {
      spatnaVazba.textContent = 'Správne!';
      spatnaVazba.className = 'qrq-ok';
    } else {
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

    // TODO (úloha z 3. stretnutia): nájdi stanovište podľa kódu v quest.stations
    //   a zobraz jeho názov a otázku. Pri neznámom kóde zobraz „Tento QR kód nepoznám“.
const stanoviste = najdiStanoviste(quest, kod);

    if (!stanoviste) {
      obsah.replaceChildren(odsek('Tento QR kód nepoznám', 'qrq-error'));
      return;
    }

    vykresliStanoviste(stanoviste);
  }catch (chyba) {
    obsah.replaceChildren(odsek(chyba.message, 'qrq-error'));
    console.error(chyba);
  }
}

spusti();
