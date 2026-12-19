/* ============================================================
   T20 Automações — Camada de Compatibilidade V13 / V14

   ÚNICO arquivo do módulo que sabe diferenciar as duas gerações.
   Nenhum handler, app ou util deve checar versão diretamente —
   sempre importar daqui.

   Por que uma única flag de geração basta:
     Tormenta20 1.5.x → system.json compatibility min = max = "13"
     Tormenta20 1.6.x → system.json compatibility min = max = "14"
   Geração do Foundry e geração do sistema andam 1:1.

   Diferenças cobertas aqui:
     - ActiveEffect: `changes` (V13) → `system.changes` (V14)
     - ActiveEffect: `icon` removido na V14 → `img`
     - Condições: `flags.tormenta20.condition` (V13) → `system.status` (V14)
     - Condições: T20.conditions mudou de forma; V14 clona do compêndio
     - Área de efeito: MeasuredTemplate (V13) → Region (V14)
     - Magia sustentada: flag do módulo (V13) → `duration.expiry` nativo (V14)
   ============================================================ */

import { MOD } from "./config.mjs";

// ── Detecção de geração ──────────────────────────────────────

/**
 * Cache — resolvido na primeira chamada, depois de `game` existir.
 * @type {boolean|null}
 */
let _v14 = null;

/**
 * Verdadeiro quando rodando em Foundry V14+ (e portanto Tormenta20 1.6+).
 *
 * Avaliação preguiçosa de propósito: esmodules são importados antes de
 * `globalThis.game` existir, então uma `const` de topo leria `undefined`.
 * Todos os call sites rodam em `init` ou depois, quando `game.release` existe.
 *
 * @returns {boolean}
 */
export function isV14() {
  if (_v14 === null) {
    _v14 = Number(game?.release?.generation ?? 13) >= 14;
  }
  return _v14;
}

/** Expiry nativo de efeito sustentado no Tormenta20 1.6+. */
export const SUSTAIN_EXPIRY = "sustainEnd";

// ── Visibilidade de rolagens ─────────────────────────────────

/**
 * Opções de `Roll#toMessage` para uma rolagem pública ou só do mestre.
 *
 * V14: o "Roll Mode" virou modo de visibilidade da mensagem. A opção é
 *      `messageMode`, com as chaves de `CONFIG.ChatMessage.modes`
 *      ("public", "gm", ...). `rollMode` ainda é aceito até a V16, mas com
 *      aviso de depreciação no console.
 * V13: `rollMode` com os valores de `CONST.DICE_ROLL_MODES`.
 *
 * @param {boolean} isPublic  true → todos veem; false → só o mestre (e quem rolou)
 * @returns {object}  segundo argumento de `Roll#toMessage`
 */
export function rollVisibility(isPublic) {
  if (isV14()) return { messageMode: isPublic ? "public" : "gm" };
  const modes = CONST.DICE_ROLL_MODES;
  return { rollMode: isPublic ? modes.PUBLIC : modes.PRIVATE };
}

// ── Handlebars ───────────────────────────────────────────────

/**
 * Renderiza um template Handlebars.
 *
 * O global `renderTemplate` foi depreciado na V13 (removido na V15) em favor
 * do namespace. O caminho namespaced funciona nas duas gerações, então não há
 * ramificação aqui — a função existe para haver um único ponto de troca.
 *
 * @param {string} path  caminho do .hbs
 * @param {object} [ctx] contexto
 * @returns {Promise<string>}
 */
export function renderTpl(path, ctx = {}) {
  return foundry.applications.handlebars.renderTemplate(path, ctx);
}

// ── ActiveEffect ─────────────────────────────────────────────

/**
 * Monta dados de criação de um ActiveEffect na forma da geração corrente.
 *
 * Na V14 o schema do ActiveEffect não tem mais o campo `changes` de topo —
 * ele passou para `system.changes` (via ActiveEffectTypeDataModel). Passar
 * `changes` no topo em V14 não gera erro: o campo é descartado e o efeito
 * nasce sem modificadores. Silencioso, e por isso perigoso.
 *
 * `icon` foi removido na V14; `img` funciona nas duas, então sempre usamos `img`.
 *
 * @param {object} data  dados do efeito
 * @returns {object}
 */
export function effectData({ changes = [], icon, img, system, ...rest } = {}) {
  /** @type {Record<string, any>} */
  const base = { ...rest };
  const image = img ?? icon;
  if (image) base.img = image;

  if (isV14()) {
    base.system = { ...(system ?? {}), changes };
    return base;
  }
  if (system) base.system = system;
  base.changes = changes;
  return base;
}

/**
 * Lê os `changes` de um ActiveEffect independente da geração.
 * @param {ActiveEffect|object} effect
 * @returns {Array}
 */
export function effectChanges(effect) {
  return effect?.system?.changes ?? effect?.changes ?? [];
}

/**
 * Verdadeiro se o efeito é uma Condição do Tormenta20.
 *
 * V13: o sistema marcava `flags.tormenta20.condition = true`.
 * V14: essa flag deixou de existir; a identidade passou para `system.status`
 *      (o documento expõe o getter `isCondition`).
 *
 * @param {ActiveEffect} effect
 * @returns {boolean}
 */
export function isCondition(effect) {
  if (!effect) return false;
  if (isV14()) {
    if (typeof effect.isCondition === "boolean") return effect.isCondition;
    return Boolean(effect.system?.status);
  }
  return effect.getFlag?.("tormenta20", "condition") === true;
}

/**
 * Verdadeiro se o efeito carrega o expiry nativo de sustento.
 *
 * Lê `duration.expiry` cru em vez do getter `isSustained` porque os call sites
 * incluem `deleteActiveEffect`, quando o documento está em remoção e `active`
 * já não é confiável.
 *
 * @param {ActiveEffect} effect
 * @returns {boolean}
 */
export function hasNativeSustain(effect) {
  return effect?.duration?.expiry === SUSTAIN_EXPIRY;
}

/**
 * Chaves presentes em CONFIG.T20.conditions / CONFIG.statusEffects que não
 * pertencem ao schema do ActiveEffect e precisam sair antes de criar.
 */
const NON_SCHEMA_KEYS = ["uuid", "id", "link", "category", "_source"];

/**
 * Monta dados criáveis de uma condição do T20 a partir do statusId,
 * na forma da geração corrente.
 *
 * V14: o sistema popula `CONFIG.statusEffects[id].uuid` apontando para o
 *      compêndio `world.statuses` e clona de lá (mesmo caminho de
 *      `ActiveEffectT20._fromStatusEffect`). Resolvemos o UUID direto em vez
 *      de chamar `ActiveEffect.fromStatusEffect`, porque o núcleo faz
 *      `CONFIG.statusEffects.find(...)` e o sistema substituiu esse array por
 *      um objeto indexado por id.
 * V13: `CONFIG.T20.conditions[id]` já é um objeto criável.
 *
 * @param {string} statusId  ex: "sangrando", "inconsciente"
 * @returns {Promise<object|null>}
 */
export async function buildConditionData(statusId) {
  let data = null;

  if (isV14()) {
    const uuid = CONFIG.statusEffects?.[statusId]?.uuid;
    if (uuid) {
      const doc = await foundry.utils.fromUuid(uuid);
      if (doc) data = doc.toObject();
    }
  }

  // V13 sempre; V14 como fallback quando o compêndio não resolveu.
  if (!data) {
    const raw = CONFIG.T20?.conditions?.[statusId];
    if (!raw) return null;
    data = foundry.utils.deepClone(raw);
  }

  for (const key of NON_SCHEMA_KEYS) delete data[key];
  if (data.icon && !data.img) data.img = data.icon;
  delete data.icon;
  delete data._id;

  return data;
}

// ── Área de efeito ───────────────────────────────────────────

/** Janela de espera pela colocação da área (5 min). */
const AREA_TIMEOUT_MS = 300000;

/**
 * Aguarda o autor da mensagem posicionar a área de efeito e então invoca
 * `onTargets(tokens, message)`.
 *
 * V14: o sistema cria uma **Region** (`canvas.regions.placeRegionT20`) marcada
 *      com `flags.tormenta20.message = message.id`. Isso permite correlacionar
 *      exatamente com a mensagem que originou a área e ler os tokens realmente
 *      contidos (`region.tokens`), em vez de depender de alvos marcados à mão.
 * V13: o sistema cria um MeasuredTemplate, que não carrega vínculo com a
 *      mensagem. Só dá para casar pelo autor, esperar a marcação de alvos e
 *      ler `user.targets`.
 *
 * @param {ChatMessage} message
 * @param {(tokens: Array, message: ChatMessage) => Promise<void>} onTargets
 */
export function onAreaPlaced(message, onTargets) {
  const authorId = message.author?.id;

  if (isV14()) {
    const hookId = Hooks.on("createRegion", async (region) => {
      if (region.getFlag?.("tormenta20", "message") !== message.id) return;
      Hooks.off("createRegion", hookId);

      // O vínculo token↔região (`region.tokens`) é recalculado após a criação.
      // Timeout em vez de requestAnimationFrame: rAF não dispara com a aba em
      // segundo plano, e aí o prompt de resistência nunca apareceria.
      await new Promise((r) => setTimeout(r, 100));

      let tokens = [...(region.tokens ?? [])]
        .map((td) => td.object ?? canvas.tokens?.get(td.id) ?? td)
        .filter((t) => t?.actor);

      // Região vazia (ou containment ainda não resolvido) → alvos marcados.
      if (!tokens.length) {
        tokens = [...(game.users.get(authorId)?.targets ?? [])];
      }
      if (!tokens.length) return;

      await onTargets(tokens, message);
    });
    setTimeout(() => Hooks.off("createRegion", hookId), AREA_TIMEOUT_MS);
    return;
  }

  const hookId = Hooks.on("createMeasuredTemplate", async (templateDoc) => {
    if (templateDoc.author?.id !== authorId) return;
    Hooks.off("createMeasuredTemplate", hookId);

    await new Promise((r) => setTimeout(r, 150));

    const targets = [...(game.users.get(authorId)?.targets ?? [])];
    if (!targets.length) return;

    await onTargets(targets, message);
  });
  setTimeout(() => Hooks.off("createMeasuredTemplate", hookId), AREA_TIMEOUT_MS);
}

// ── Magia sustentada ─────────────────────────────────────────

/**
 * Flag do efeito de rastreamento criado pelo módulo (somente V13).
 * Gravada em `flags[MOD]`; mundos vindos da 0.4.x ainda têm em
 * `flags.tormenta20`, por isso a leitura aceita os dois.
 */
export const MODULE_SUSTAIN_FLAG = "sustainedSpell";

/**
 * Localiza, no conjurador, o efeito que representa o sustento desta magia.
 *
 * V14: o sustento é nativo — `ability-use.mjs` carimba
 *      `duration.expiry = "sustainEnd"` nos efeitos gerados. Ver
 *      `isSustainAnchor` para como a cópia do conjurador é distinguida das
 *      cópias dos alvos. Preferimos casar pelo nome da magia e caímos para o
 *      efeito ancorado mais recente quando não há match.
 * V13: o efeito é criado pelo próprio módulo, com `castMessageId`.
 *
 * @param {Actor} actor
 * @param {ChatMessage} message
 * @param {string} [spellName]
 * @returns {ActiveEffect|null}
 */
export function findSustainEffect(actor, message, spellName) {
  if (!actor) return null;

  if (isV14()) {
    const candidates = actor.effects.filter((e) => isSustainAnchor(e));
    if (!candidates.length) return null;
    if (spellName) {
      const named = candidates.find((e) => e.name === spellName);
      if (named) return named;
    }
    return candidates.at(-1) ?? null;
  }

  return (
    actor.effects.find((e) => {
      const f = e.flags?.[MOD] ?? e.flags?.tormenta20 ?? {};
      return f[MODULE_SUSTAIN_FLAG] && f.castMessageId === message.id;
    }) ?? null
  );
}

/**
 * Verdadeiro se este efeito é o "sustento" cuja remoção deve cascatear
 * para os efeitos vinculados nos alvos.
 *
 * @param {ActiveEffect} effect
 * @returns {boolean}
 */
export function isSustainAnchor(effect) {
  if (isV14()) {
    if (!hasNativeSustain(effect)) return false;
    // Efeito duplicado por RegionBehavior não é âncora de ninguém.
    if (effect?._stats?.duplicateSource) return false;
    // `ability-use.mjs` carimba `origin = actor.uuid` do conjurador em TODAS as
    // cópias, inclusive nas dos alvos — que também herdam `sustainEnd`. Só na
    // cópia do próprio conjurador `origin` coincide com o dono do efeito.
    const parentUuid = effect?.parent?.uuid;
    return Boolean(parentUuid) && effect.origin === parentUuid;
  }
  const f = effect?.flags?.[MOD] ?? effect?.flags?.tormenta20 ?? {};
  return Boolean(f[MODULE_SUSTAIN_FLAG]);
}
