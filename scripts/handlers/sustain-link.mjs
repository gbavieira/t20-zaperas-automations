/* ============================================================
   T20 Automações — Handler: Vínculo de Efeitos da Magia Sustentada

   Liga os ActiveEffects aplicados nos alvos (pelo botão do card da
   magia) ao efeito "Sustentando: X" do conjurador. Quando o sustento
   termina — por qualquer caminho — os efeitos vinculados caem junto.

   Fluxo:
     1. captureSustainApply  → guarda o contexto ao clicar `.chat-apply-ae`
     2. stampSustainLink     → carimba a flag de vínculo no efeito criado
     3. cascadeSustainEnd    → remove os vinculados ao apagar o sustento

   Hooks:
     - renderChatMessageHTML → listener de captura no card da magia
     - preCreateActiveEffect → grava flags[MOD].sustainLink
     - deleteActiveEffect    → cascata de remoção nos alvos
   ============================================================ */

import { MOD } from "../config.mjs";

// ── Constantes ───────────────────────────────────────────────

const SUSTAIN_FLAG = "sustainedSpell";
const LINK_FLAG = "sustainLink";
const PENDING_TTL_MS = 5000;

// ── Contexto pendente (clique → criação do efeito) ───────────

/**
 * O sistema T20 aplica os efeitos de forma síncrona logo após o clique
 * (`_onChatCardApplyEffect` → `createEmbeddedDocuments`). Guardamos o
 * vínculo aqui nesse intervalo curtíssimo; o TTL é só uma rede de segurança
 * para nunca carimbar um efeito criado por outro caminho.
 *
 * @type {{ uuid: string, spellName: string, expires: number } | null}
 */
let pending = null;

function setPending(link) {
  pending = { ...link, expires: Date.now() + PENDING_TTL_MS };
  const current = pending;
  setTimeout(() => {
    if (pending === current) pending = null;
  }, PENDING_TTL_MS);
}

function readPending() {
  if (!pending) return null;
  if (Date.now() > pending.expires) {
    pending = null;
    return null;
  }
  return pending;
}

// ── Fase 1: Capturar o clique no botão de aplicar efeito ─────

/**
 * Registra um listener em fase de captura na raiz da mensagem de chat.
 *
 * O sistema T20 registra o listener no próprio `<button class="chat-apply-ae">`.
 * Um listener de captura num ancestral sempre roda antes dos handlers do alvo,
 * então conseguimos gravar o contexto sem interceptar nem duplicar a lógica do
 * sistema (não chamamos `stopPropagation`).
 *
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 */
export function captureSustainApply(message, html) {
  if (!html?.dataset) return;
  if (html.dataset.t20SustainLink) return;

  if (message.flags?.tormenta20?.itemData?.duracao?.units !== "sust") return;
  if (!html.querySelector(".chat-apply-ae")) return;

  html.dataset.t20SustainLink = "1";

  html.addEventListener(
    "click",
    (event) => {
      if (!event.target.closest?.(".chat-apply-ae")) return;

      const actor = game.actors.get(message.speaker?.actor);
      const sustainEffect = actor?.effects.find(
        (e) =>
          e.flags?.tormenta20?.[SUSTAIN_FLAG] &&
          e.flags.tormenta20.castMessageId === message.id,
      );
      // Sem efeito de sustento (já encerrado, ou automação desligada) → sem vínculo
      if (!sustainEffect) return;

      setPending({
        uuid: sustainEffect.uuid,
        spellName: sustainEffect.flags.tormenta20.spellName || "Magia",
      });
    },
    true,
  );
}

// ── Fase 2: Carimbar o vínculo no efeito criado ──────────────

/**
 * Grava `flags[MOD].sustainLink` no efeito que está sendo criado.
 * `preCreateActiveEffect` só roda no client que originou a criação — o mesmo
 * que clicou no botão —, então o contexto pendente é sempre o correto.
 *
 * @param {ActiveEffect} effect
 * @param {object} _data
 * @param {object} _options
 * @param {string} _userId
 */
export function stampSustainLink(effect, _data, _options, _userId) {
  const link = readPending();
  if (!link) return;

  if (effect.parent?.documentName !== "Actor") return;
  // Nunca carimbar o próprio efeito de rastreamento do sustento
  if (effect.flags?.tormenta20?.[SUSTAIN_FLAG]) return;

  effect.updateSource({
    [`flags.${MOD}.${LINK_FLAG}`]: {
      uuid: link.uuid,
      spellName: link.spellName,
    },
  });
}

// ── Fase 3: Cascata ao encerrar o sustento ───────────────────

/**
 * Reúne todos os atores onde um efeito vinculado pode estar:
 * atores do mundo (tokens linkados) e atores sintéticos de tokens
 * não-linkados de todas as cenas (efeitos vivem no `token.delta`).
 *
 * @returns {Actor[]}
 */
function collectCandidateActors() {
  const seen = new Set();
  const actors = [];

  const push = (actor) => {
    if (!actor || seen.has(actor.uuid)) return;
    seen.add(actor.uuid);
    actors.push(actor);
  };

  for (const actor of game.actors) push(actor);

  for (const scene of game.scenes) {
    for (const token of scene.tokens) {
      if (token.actorLink) continue;
      push(token.actor);
    }
  }

  return actors;
}

/**
 * Ao apagar um efeito "Sustentando: X", remove todos os efeitos vinculados
 * a ele nos demais atores. Cobre os quatro caminhos de encerramento (botão
 * "Encerrar", PM insuficiente no turno, erro ao gastar PM, delete manual).
 *
 * @param {ActiveEffect} effect
 * @param {object} _options
 * @param {string} _userId
 */
export async function cascadeSustainEnd(effect, _options, _userId) {
  // Só um GM executa: evita delete duplicado e resolve falta de permissão do jogador
  if (!game.user.isActiveGM) return;
  if (!effect.flags?.tormenta20?.[SUSTAIN_FLAG]) return;

  const casterUuid = effect.uuid;
  const spellName = effect.flags.tormenta20.spellName || "Magia";
  const removed = [];

  for (const actor of collectCandidateActors()) {
    const linked = actor.effects.filter(
      (e) => e.flags?.[MOD]?.[LINK_FLAG]?.uuid === casterUuid,
    );
    if (!linked.length) continue;

    try {
      await actor.deleteEmbeddedDocuments(
        "ActiveEffect",
        linked.map((e) => e.id),
      );
      for (const e of linked) {
        removed.push({ targetName: actor.name, effectName: e.name });
      }
    } catch (err) {
      console.error(
        `T20 Zapera | Erro ao remover efeitos vinculados em ${actor.name}:`,
        err,
      );
    }
  }

  if (!removed.length) return;

  const content = await renderTemplate(
    `modules/${MOD}/templates/sustain/effects-removed.hbs`,
    { spellName, removed },
  );

  await ChatMessage.create({
    content,
    speaker: ChatMessage.getSpeaker({ actor: effect.parent }),
    ...(game.settings.get(MOD, "sustainedSpellPublic")
      ? {}
      : { whisper: ChatMessage.getWhisperRecipients("GM") }),
  });
}
