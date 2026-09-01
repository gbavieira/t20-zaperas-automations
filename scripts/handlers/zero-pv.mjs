/* ============================================================
   T20 Automações — Handler: Condições Automáticas em 0 PV

   Ao cair para 0 PV ou menos, aplica:
     Sangrando, Indefeso, Desprevenido, Caído, Inconsciente

   Ao voltar para 1+ PV, remove:
     Sangrando, Indefeso, Desprevenido, Inconsciente
     (Caído permanece)
   ============================================================ */

import {
  MOD,
  ZERO_PV_CONDITIONS,
  ZERO_PV_FLAG,
  ZERO_PV_FLAG_STATUS,
} from "../config.mjs";
import { normalizeConditionName } from "../utils/text.mjs";
import { buildConditionData, isCondition, renderTpl } from "../compat.mjs";

/** Previne reprocessamento do mesmo ator — evita loop updateActor → createEmbeddedDocuments → updateActor */
const processing = new Set();

// ── Helpers ─────────────────────────────────────────────────

/**
 * Lê a marca deixada por este handler no efeito.
 *
 * Grava em `flags[MOD]`; até a 0.4.x ia em `flags.world`, então a leitura
 * aceita os dois e mundos em andamento continuam limpando corretamente.
 *
 * @param {ActiveEffect} effect
 * @param {string} key
 * @returns {any}
 */
function readZeroPVFlag(effect, key) {
  return effect.getFlag?.(MOD, key) ?? effect.getFlag?.("world", key);
}

/**
 * Conjunto de statusIds já presentes no ator.
 * Sem isto as condições empilham a cada update de PV.
 *
 * @param {Actor} actor
 * @returns {Set<string>}
 */
function collectExistingStatuses(actor) {
  const existingStatuses = new Set();

  for (const effect of actor.effects) {
    for (const status of effect.statuses ?? []) {
      existingStatuses.add(status);
    }
    // Condição do T20 sem statusId legível: cai para o nome normalizado.
    if (isCondition(effect) && effect.name) {
      existingStatuses.add(normalizeConditionName(effect.name));
    }
  }

  return existingStatuses;
}

/**
 * Monta a condição já marcada como criada por este handler.
 *
 * A forma do objeto muda entre gerações (`changes` × `system.changes`,
 * `icon` × `img`), e na V14 o dado canônico vem do compêndio `world.statuses`
 * — `buildConditionData` de compat.mjs resolve os dois casos.
 *
 * @param {string} statusId
 * @returns {Promise<object|null>}
 */
async function buildZeroPVCondition(statusId) {
  const data = await buildConditionData(statusId);
  if (!data) return null;

  data.transfer = false;
  data.flags ??= {};
  data.flags[MOD] = {
    ...(data.flags[MOD] ?? {}),
    [ZERO_PV_FLAG]: true,
    [ZERO_PV_FLAG_STATUS]: statusId,
  };

  return data;
}

/**
 * Ids dos efeitos que devem sair quando o ator volta a 1+ PV.
 *
 * @param {Actor} actor
 * @param {string[]} removableConditions
 * @returns {string[]}
 */
function getConditionIdsToRemove(actor, removableConditions) {
  const removable = new Set(removableConditions);

  return actor.effects
    .filter((effect) => {
      // 1) Condições criadas por este handler (pela marca)
      if (readZeroPVFlag(effect, ZERO_PV_FLAG) === true) {
        const flaggedStatus = readZeroPVFlag(effect, ZERO_PV_FLAG_STATUS);
        if (flaggedStatus && removable.has(flaggedStatus)) return true;
      }

      // 2) Condições que batem pelo statusId
      for (const status of effect.statuses ?? []) {
        if (removable.has(status)) return true;
      }

      // 3) Condições do T20 identificadas pelo nome normalizado
      if (isCondition(effect) && effect.name) {
        if (removable.has(normalizeConditionName(effect.name))) return true;
      }

      return false;
    })
    .map((effect) => effect.id);
}

// ── Handler principal ───────────────────────────────────────

/**
 * Handler de updateActor para condições automáticas em 0 PV.
 * GM only.
 */
export async function handleZeroPV(actor, changes) {
  if (!game.user.isGM) return;
  if (actor.type !== "character") return;

  const changedPV = foundry.utils.getProperty(
    changes,
    "system.attributes.pv.value",
  );
  if (changedPV === undefined) return;

  if (processing.has(actor.id)) return;
  processing.add(actor.id);

  try {
    const currentPV = Number(actor.system?.attributes?.pv?.value ?? 0);

    if (currentPV <= 0) {
      const existingStatuses = collectExistingStatuses(actor);

      const toCreate = [];
      for (const statusId of ZERO_PV_CONDITIONS.apply) {
        if (existingStatuses.has(statusId)) continue;
        const data = await buildZeroPVCondition(statusId);
        if (data) toCreate.push(data);
      }

      if (toCreate.length) {
        await actor.createEmbeddedDocuments("ActiveEffect", toCreate);

        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor }),
          whisper: ChatMessage.getWhisperRecipients("GM"),
          content: await renderTpl(
            `modules/t20-zaperas-automations/templates/zero-pv/apply.hbs`,
            { actorName: actor.name },
          ),
        });
      }

      return;
    }

    // PV >= 1: remove condições
    const toDelete = getConditionIdsToRemove(actor, ZERO_PV_CONDITIONS.remove);

    if (toDelete.length) {
      await actor.deleteEmbeddedDocuments("ActiveEffect", toDelete);

      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        whisper: ChatMessage.getWhisperRecipients("GM"),
        content: await renderTpl(
          `modules/t20-zaperas-automations/templates/zero-pv/remove.hbs`,
          { actorName: actor.name },
        ),
      });
    }
  } catch (err) {
    console.error(
      "T20 Auto Zero PV | Erro ao processar condições automáticas:",
      err,
    );
    ui.notifications.error(
      `Erro ao processar condições automáticas em ${actor.name}. Veja o console.`,
    );
  } finally {
    processing.delete(actor.id);
  }
}
