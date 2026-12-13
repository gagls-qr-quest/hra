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
    (stanoviste) => normalizuj(stanoviste.code) === hladanyKod,
  );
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

function ziskajMoznosti(uloha) {
  const surove = uloha?.options ?? uloha?.choices ?? uloha?.moznosti ?? [];
  if (!Array.isArray(surove)) return [];
  return surove.map((moznost, index) => {
    if (typeof moznost === 'object' && moznost !== null) {
      const label = String(moznost.label ?? moznost.text ?? moznost.title ?? moznost.value ?? '');
      const value = String(moznost.value ?? moznost.id ?? label);
      return { index, label, value };
    }
    const text = String(moznost);
    return { index, label: text, value: text };
  });
}

function ziskajSpravneOdpovede(uloha) {
  const surove =
    uloha?.answers ??
    uloha?.correctAnswers ??
    uloha?.correct ??
    uloha?.answer ??
    uloha?.correctAnswer ??
    uloha?.correctIndex;

  if (Array.isArray(surove)) return surove;
  if (surove !== undefined && surove !== null && surove !== '') return [surove];
  return [];
}

export function skontrolujOdpoved(uloha, vstup) {
  if (!uloha || typeof uloha !== 'object') {
    return { spravne: false, dovod: 'Chýba definícia úlohy.' };
  }

  const typ = normalizuj(uloha.type ?? uloha.typ ?? 'text');
  const spravne = ziskajSpravneOdpovede(uloha);

  if (typ === 'number' || typ === 'cislo' || typ === 'numeric') {
    const retazec = String(vstup ?? '').trim().replace(',', '.');
    if (!retazec) {
      return { spravne: false, dovod: 'Zadaj číslo.' };
    }
    const zadaneCislo = Number(retazec);
    if (!Number.isFinite(zadaneCislo)) {
      return { spravne: false, dovod: 'Zadaj platné číslo.' };
    }

    const tolerancia = Number(uloha.tolerance ?? 0);
    const jeSpravne = spravne.some((polozka) => {
      const ocakavane = Number(String(polozka ?? '').trim().replace(',', '.'));
      if (!Number.isFinite(ocakavane)) return false;
      return Math.abs(zadaneCislo - ocakavane) <= (Number.isFinite(tolerancia) ? tolerancia : 0);
    });

    return { spravne: jeSpravne };
  }

  if (typ === 'choice' || typ === 'vyber' || typ === 'single-choice') {
    const moznosti = ziskajMoznosti(uloha);
    const zadanyVstup = normalizuj(vstup);
    if (!zadanyVstup) {
      return { spravne: false, dovod: 'Vyber jednu z možností.' };
    }

    const jeSpravne = spravne.some((polozka) => {
      if (polozka === undefined || polozka === null) return false;

      if (typeof polozka === 'number' && Number.isInteger(polozka) && moznosti[polozka]) {
        const cil = moznosti[polozka];
        return normalizuj(cil.label) === zadanyVstup || normalizuj(cil.value) === zadanyVstup;
      }

      const normPolozka = normalizuj(polozka);
      if (normPolozka === zadanyVstup) return true;

      const najdenaMoznost = moznosti.find(
        (m) => normalizuj(m.value) === normPolozka || String(m.index) === normPolozka,
      );
      if (najdenaMoznost) {
        return (
          normalizuj(najdenaMoznost.label) === zadanyVstup ||
          normalizuj(najdenaMoznost.value) === zadanyVstup
        );
      }

      return false;
    });

    return { spravne: jeSpravne };
  }

  const zadanyText = normalizuj(vstup);
  if (!zadanyText) {
    return { spravne: false, dovod: 'Napíš odpoveď.' };
  }

  const jeSpravne = spravne.some(
    (polozka) =>
      polozka !== undefined &&
      polozka !== null &&
      normalizuj(polozka) === zadanyText,
  );

  return { spravne: jeSpravne };
}

function vykresliStanoviste(stanoviste, questId) {
  const uloha = stanoviste.task ?? stanoviste;
  const typ = normalizuj(uloha.type ?? uloha.typ ?? 'text');
  const nazovStanovista = stanoviste.name ?? stanoviste.title ?? 'Stanovište';
  const textOtazky = uloha.question ?? uloha.prompt ?? uloha.text;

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
  const stavPokusov = odsek(
    `Pokusy: ${postup.stations[kluc].attempts ?? 0}`,
    'qrq-muted',
  );

  if (uzVyriesene) {
    obsah.replaceChildren(
      nadpis,
      otazka,
      odsek('Už vyriešené', 'qrq-ok'),
      odsek(
        `Body: ${postup.stations[kluc].points ?? 0} · Pokusy: ${postup.stations[kluc].attempts ?? 0}`,
        'qrq-muted',
      ),
    );
    return;
  }

  ulozPostup(questId, postup);

  const spatnaVazba = odsek('', 'qrq-feedback');
  // [DOPLNENÉ PRE S06] Kontajner pre ovládacie prvky podľa typu úlohy
  const ovladace = document.createElement('div');
  ovladace.className = 'qrq-uloha-vstup';

  // [DOPLNENÉ PRE S06] Zjednotené vyhodnotenie odpovede a aktualizácia pokusov/postupu
  const spracujPokus = (hodnota, prvkyNaZamknutie = []) => {
    const aktualnyPostup = ziskajPostup(questId);
    aktualnyPostup.stations[kluc] ??= {
      foundAt: postup.stations[kluc].foundAt ?? new Date().toISOString(),
      solvedAt: null,
      attempts: 0,
      points: 0,
    };

    const vysledok = skontrolujOdpoved(uloha, hodnota);

    if (vysledok.spravne) {
      aktualnyPostup.stations[kluc].solvedAt = new Date().toISOString();
      aktualnyPostup.stations[kluc].points =
        uloha.points ?? stanoviste.points ?? 0;

      ulozPostup(questId, aktualnyPostup);

      spatnaVazba.textContent = 'Správne!';
      spatnaVazba.className = 'qrq-ok';
      prvkyNaZamknutie.forEach((prvok) => {
        prvok.disabled = true;
      });
    } else {
      aktualnyPostup.stations[kluc].attempts += 1;
      ulozPostup(questId, aktualnyPostup);

      stavPokusov.textContent = `Pokusy: ${aktualnyPostup.stations[kluc].attempts}`;
      spatnaVazba.textContent = vysledok.dovod ?? 'Skús znova';
      spatnaVazba.className = 'qrq-error';
    }
  };

  if (typ === 'choice' || typ === 'vyber' || typ === 'single-choice') {
    const moznosti = ziskajMoznosti(uloha);
    const tlacidla = [];

    moznosti.forEach((moznost) => {
      const tlacidlo = document.createElement('button');
      tlacidlo.type = 'button';
      tlacidlo.className = 'qrq-btn';
      tlacidlo.textContent = moznost.label;
      tlacidla.push(tlacidlo);
      ovladace.appendChild(tlacidlo);
    });

    tlacidla.forEach((tlacidlo) => {
      tlacidlo.addEventListener('click', () => {
        spracujPokus(tlacidlo.textContent, tlacidla);
      });
    });
  // [DOPLNENÉ PRE S06] Typ number – číselné vstupné pole
  } else if (typ === 'number' || typ === 'cislo' || typ === 'numeric') {
    const formular = document.createElement('form');
    formular.className = 'qrq-form';

    const vstup = document.createElement('input');
    vstup.type = 'number';
    vstup.step = uloha.step ?? 'any';
    vstup.className = 'qrq-input';
    vstup.placeholder = 'Zadaj číslo';
    vstup.required = true;

    const tlacidlo = document.createElement('button');
    tlacidlo.type = 'submit';
    tlacidlo.className = 'qrq-btn';
    tlacidlo.textContent = 'Over';

    formular.append(vstup, tlacidlo);
    formular.addEventListener('submit', (udalost) => {
      udalost.preventDefault();
      spracujPokus(vstup.value, [vstup, tlacidlo]);
      if (!vstup.disabled) {
        vstup.focus();
        vstup.select();
      }
    });

    ovladace.appendChild(formular);
  } else {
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

    formular.append(vstup, tlacidlo);
    formular.addEventListener('submit', (udalost) => {
      udalost.preventDefault();
      if (!vstup.value.trim()) return;
      spracujPokus(vstup.value, [vstup, tlacidlo]);
      if (!vstup.disabled) {
        vstup.focus();
        vstup.select();
      }
    });

    ovladace.appendChild(formular);
  }

  obsah.replaceChildren(nadpis, otazka, ovladace, spatnaVazba, stavPokusov);
}

async function spusti() {
  const questId = getQuestId();
  const kod = getParam('s'); // kód stanovišťa z QR kódu

  try {
    const quest = await loadQuest(questId);
    console.log('2.quest:', quest);
    if (nazov && quest.title) {
      nazov.textContent = quest.title;
    }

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

    vykresliStanoviste(stanoviste, questId);
  } catch (chyba) {
    obsah.replaceChildren(odsek(chyba.message, 'qrq-error'));
    console.error(chyba);
  }
}

spusti();