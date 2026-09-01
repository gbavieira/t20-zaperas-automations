/* ============================================================
   T20 Automações — Handler: Teste de Resistência Automático

   Quando uma magia/poder com teste de resistência é usada e o
   conjurador tem alvos marcados (targeted), abre automaticamente
   um prompt para o jogador (ou GM) do alvo rolar o teste.

   Para magias de ÁREA: em vez de rolar imediatamente, aguarda a área ser
   colocada no mapa e então rola para os alvos. `onAreaPlaced` ramifica
   sozinho entre MeasuredTemplate (V13) e Region (V14).

   CRÍTICO: Este handler roda em TODOS os clients (não só GM).
   Cada client processa apenas os tokens que controla.
   ============================================================ */

import {
  parseSaveType,
  extractCD,
  extractItemName,
  extractResistenciaTxt,
  promptSavesForTargets,
} from "../utils/saves.mjs";

import { MOD } from "../config.mjs";
import { onAreaPlaced } from "../compat.mjs";

export async function handleAutoSave(message) {
  const itemData = message.flags?.tormenta20?.itemData;
  const content = message.content || "";

  let resistTxt = itemData?.resistencia?.txt;
  if (!resistTxt) {
    resistTxt = extractResistenciaTxt(content);
  }
  if (!resistTxt) return;

  const saveType = parseSaveType(resistTxt);
  if (!saveType) return;

  // O HTML renderizado é a única fonte da CD: o schema de `resistencia` não
  // tem campo `cd` em nenhuma das duas gerações (só txt/pericia/atributo/bonus),
  // e o valor exibido já reflete poderes e atributo-base customizado.
  const cd = extractCD(content);
  if (!cd) return;

  const authorId = message.author?.id;
  const author = game.users.get(authorId);
  if (!author) return;

  const spellName = extractItemName(content);
  const casterName = message.speaker?.alias || "???";
  const showCD = game.settings.get(MOD, "autoSaveShowCD") || game.user.isGM;

  const hasTemplate = message.getFlag("tormenta20", "template");
  if (hasTemplate) {
    onAreaPlaced(message, async (targets) => {
      await promptSavesForTargets(
        targets,
        saveType,
        cd,
        spellName,
        casterName,
        message,
        showCD,
      );
    });
    return;
  }

  const targets = author.targets;
  if (!targets?.size) return;

  await promptSavesForTargets(
    targets,
    saveType,
    cd,
    spellName,
    casterName,
    message,
    showCD,
  );
}
