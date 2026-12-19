/* ============================================================
   T20 Automações — Handler: Condições de Combate

   Automatiza três condições que têm efeitos no início do turno:
   - Em Chamas: rola 1d6 de fogo no início do turno e oferece
     apagar as chamas com uma ação padrão
   - Sangrando: pede o teste de Constituição (CD 15); na falha,
     rola 1d6 de perda de PV
   - Confuso: rola 1d6 e aplica o efeito

   Fluxo:
     1. updateCombat → detecta condições ativas e posta os prompts
     2. renderChatMessageHTML → wira botões dos prompts

   Quem pode clicar: o GM e os donos (OWNER) do ator. A permissão é
   checada ao desenhar o prompt e de novo no clique.

   Cada prompt resolve uma vez por turno. A marca fica gravada no
   próprio ActiveEffect (que o dono do ator pode atualizar), então
   sobrevive a re-render e F5 e vale em todos os navegadores. O GM
   pode refazer um prompt já resolvido depois de confirmar. Avisos de
   turnos anteriores, e os postados antes desta versão (sem turnKey),
   ficam travados para jogadores.

   O dano (fogo e perda) só é rolado no chat — o PV não é descontado.
   ============================================================ */

import { MOD, CONDITION_STATUS_IDS, CONDITION_TURNS_FLAG } from "../config.mjs";
import { unwrapHtml } from "../utils/dom.mjs";
import { getCurrentTurnActor } from "../utils/combat.mjs";
import { normalizeText } from "../utils/text.mjs";
import { moduleFlags } from "../utils/flags.mjs";
import { renderTpl, rollVisibility } from "../compat.mjs";

// ── Tabela de efeitos para Confuso ───────────────────────────
const CONFUSO_EFFECTS = {
  1: "Move-se para uma direção aleatória (rola 1d8: N, NE, L, SE, S, SO, O, NO)",
  2: "Não pode fazer ações, balbuciando incoerentemente",
  3: "Não pode fazer ações, balbuciando incoerentemente",
  4: "Ataca a criatura mais próxima com a arma empunhada",
  5: "Ataca a criatura mais próxima com a arma empunhada",
  6: "A confusão passou — age normalmente",
};

const DIRECTIONS_1D8 = [
  "Norte",
  "Nordeste",
  "Leste",
  "Sudeste",
  "Sul",
  "Sudoeste",
  "Oeste",
  "Noroeste",
];

const SANGRANDO_CD = 15;

/** Flag gravada no ActiveEffect quando o prompt do turno é resolvido. */
const RESOLVED_FLAG = "conditionTurnResolved";

/** Prompts com rolagem em andamento neste cliente (evita clique duplo). */
const busyPrompts = new Set();

/**
 * Último turno em que cada efeito de Em Chamas rolou fogo, para não rolar
 * de novo quando o mestre volta e avança o turno.
 * shortcut: memória deste cliente. Se um cliente avança e outro volta o
 * mesmo turno, o fogo pode sair duas vezes. Gravar no efeito exigiria que
 * quem avança o turno fosse dono do ator, o que não vale para NPCs.
 */
const fireRolledAt = new Map();

const TPL_DIR = "modules/t20-zaperas-automations/templates/condition-turns";

// ── Helpers ──────────────────────────────────────────────────

/**
 * Chave do turno atual de um combate: "combatId:round:combatantId".
 * Usa o combatente, e não o índice do turno: o Foundry muda o índice
 * quando alguém entra no combate ou rola iniciativa, mantendo a vez
 * com o mesmo combatente.
 * @param {Combat} combat
 * @returns {string}
 */
function turnKeyOf(combat) {
  return `${combat.id}:${combat.round}:${combat.combatant?.id ?? combat.turn}`;
}

/**
 * Resolve o ator do prompt. Prefere o ator do token, que é o certo
 * para tokens não vinculados; cai para o ator base.
 *
 * O token é buscado pelo UUID gravado no prompt, que acha o token na
 * cena do combate mesmo com quem clica olhando outra cena. Prompts
 * antigos só têm tokenId: aí vale a cena aberta.
 *
 * @returns {{actor: Actor|null, token: TokenDocument|null}}
 */
function resolvePromptActor(flags) {
  const token =
    (flags.tokenUuid && foundry.utils.fromUuidSync(flags.tokenUuid)) ||
    canvas.tokens?.get(flags.tokenId)?.document ||
    null;
  const actor = token?.actor ?? game.actors.get(flags.actorId) ?? null;
  return { actor, token };
}

/** GM ou dono do ator. */
function canActOn(actor) {
  return game.user.isGM || Boolean(actor?.testUserPermission(game.user, "OWNER"));
}

function findStatusEffect(actor, statusId) {
  return actor.effects.find((e) => e.statuses?.has(statusId)) ?? null;
}

/**
 * Efeito ao qual o prompt se refere. O effectId da flag pode ter
 * expirado se o sistema já processou o turno; cai para o status.
 */
function getPromptEffect(flags, actor) {
  const type = flags[CONDITION_TURNS_FLAG];
  const statusId =
    type === "testeMorte" ? CONDITION_STATUS_IDS.sangrando : CONDITION_STATUS_IDS[type];
  return actor.effects.get(flags.effectId) ?? findStatusEffect(actor, statusId);
}

/** Chave que identifica o turno deste prompt (prompts antigos não têm turnKey). */
function promptKey(message, flags) {
  return flags.turnKey ?? message.id;
}

/**
 * Diz se o prompt ainda pode ser resolvido e, se não, por quê.
 * @returns {{blocked: boolean, reason?: string, effect: ActiveEffect|null}}
 */
function promptState(message, flags, actor) {
  const effect = getPromptEffect(flags, actor);
  if (!effect) {
    return { blocked: true, reason: "A condição já foi removida.", effect };
  }

  if (flags[CONDITION_TURNS_FLAG] === "testeMorte") {
    const pv = Number(actor.system?.attributes?.pv?.value ?? 0);
    if (pv > 0) {
      return { blocked: true, reason: "O personagem já tem PV acima de zero.", effect };
    }
  }

  // Prompt postado antes desta versão: não dá para saber de que turno é.
  if (!flags.turnKey) {
    return { blocked: true, reason: "Este aviso é de uma versão anterior do módulo.", effect };
  }

  const combatId = flags.turnKey.split(":")[0];
  const combat = game.combats?.get(combatId);
  if (!combat?.started || turnKeyOf(combat) !== flags.turnKey) {
    return { blocked: true, reason: "Este aviso é de um turno anterior.", effect };
  }

  if (effect.flags?.[MOD]?.[RESOLVED_FLAG] === promptKey(message, flags)) {
    return { blocked: true, reason: "Este aviso já foi resolvido neste turno.", effect };
  }

  return { blocked: false, effect };
}

/** Destinatários do prompt conforme o setting de visibilidade. */
function promptWhisper() {
  const showPublic = game.settings.get(MOD, "conditionTurnsPublic") ?? false;
  return showPublic ? null : ChatMessage.getWhisperRecipients("GM");
}

// ── Fase 1: Detector de turnos com condições ─────────────────

/**
 * Verifica a cada turno se o ator tem condições que precisam de
 * ação automática (Em Chamas, Sangrando, Confuso).
 * Chamado em updateCombat.
 *
 * @param {Combat} combat
 * @param {object} data
 * @param {object} options
 * @param {string} userId
 */
export async function handleConditionTurns(combat, data, _options, userId) {
  const ctx = getCurrentTurnActor(combat, data, userId);
  if (!ctx) return;
  const { actor, tokenId, combatant } = ctx;

  const token = canvas.tokens?.get(tokenId);
  const turn = {
    actor,
    tokenId,
    tokenUuid: combatant.token?.uuid ?? null,
    actorName: token?.name ?? actor.name,
    turnKey: turnKeyOf(combat),
  };

  // Processa cada efeito ativo, coletando por statusId
  const processedStatuses = new Set();

  for (const effect of actor.effects) {
    for (const status of effect.statuses ?? []) {
      if (status === CONDITION_STATUS_IDS.emchamas) {
        if (!processedStatuses.has(status)) {
          processedStatuses.add(status);
          await processEmChamas(turn, effect);
        }
      } else if (status === CONDITION_STATUS_IDS.sangrando) {
        const currentPV = Number(actor.system?.attributes?.pv?.value ?? 0);
        if (currentPV <= 0) {
          // Com 0 PV: posta botão de morte uma única vez, ignora stacks adicionais
          if (!processedStatuses.has(status)) {
            processedStatuses.add(status);
            await processSangrando(turn, effect);
          }
        } else {
          // PV normal: processa cada stack de sangrando individualmente
          await processSangrando(turn, effect);
        }
      } else if (status === CONDITION_STATUS_IDS.confuso) {
        if (!processedStatuses.has(status)) {
          await processConfuso(turn, effect);
          processedStatuses.add(status);
        }
      }
    }
  }
}

// ── Processadores de condições ───────────────────────────────

/**
 * Posta um prompt de condição no chat, com as flags que os botões leem.
 *
 * @param {string} type      valor de CONDITION_TURNS_FLAG
 * @param {string} template  nome do .hbs em templates/condition-turns
 * @param {object} turn      dados do turno montados em handleConditionTurns
 * @param {ActiveEffect} effect
 * @param {object} [speaker]
 */
async function postPrompt(type, template, turn, effect, speaker) {
  const { actor, actorName, tokenId, tokenUuid, turnKey } = turn;
  const content = await renderTpl(`${TPL_DIR}/${template}.hbs`, {
    actorName,
    actorId: actor.id,
    tokenId,
    effectId: effect.id,
    promptClass: `t20-${template}-prompt`,
  });

  await ChatMessage.create({
    content,
    speaker: speaker ?? ChatMessage.getSpeaker({ actor }),
    whisper: promptWhisper(),
    flags: {
      [MOD]: {
        [CONDITION_TURNS_FLAG]: type,
        actorId: actor.id,
        tokenId,
        tokenUuid,
        effectId: effect.id,
        turnKey,
      },
    },
  });
}

/**
 * Em Chamas: no início do turno o personagem sofre 1d6 de fogo.
 * Durante o turno pode gastar uma ação padrão para apagar as chamas.
 *
 * O dano é rolado aqui, no mesmo fluxo que cria o aviso, com a mesma
 * visibilidade do prompt (`rollVisibility` cuida da diferença V13/V14).
 * Rola uma vez por turno, mesmo que o mestre volte e avance o turno.
 * Não desconta PV.
 */
async function processEmChamas(turn, effect) {
  const { actor, actorName, tokenId, turnKey } = turn;
  const token = canvas.tokens?.get(tokenId);
  if (!token) return;

  const speaker = ChatMessage.getSpeaker({ actor, token: token.document });

  if (fireRolledAt.get(effect.id) !== turnKey) {
    fireRolledAt.set(effect.id, turnKey);
    const showPublic = game.settings.get(MOD, "conditionTurnsPublic") ?? false;
    try {
      const fireRoll = await new Roll("1d6[fogo]").evaluate();
      await fireRoll.toMessage(
        {
          speaker,
          flavor: `Em Chamas — ${actorName} sofre dano de fogo no início do turno`,
        },
        rollVisibility(showPublic),
      );
    } catch (err) {
      console.error("T20 | Erro ao rolar dano de Em Chamas:", err);
    }
  }

  await postPrompt("emchamas", "em-chamas", turn, effect, speaker);
}

/**
 * Sangrando: pede o teste de Constituição (CD 15).
 * - Sucesso (≥15) → remove a condição
 * - Falha (<15) → rola 1d6 de perda de PV
 * Com 0 PV ou menos, pede o Teste de Morte (macro "Sangrando" do sistema).
 *
 * Múltiplos stacks geram múltiplos prompts.
 */
async function processSangrando(turn, effect) {
  const token = canvas.tokens?.get(turn.tokenId);
  if (!token) return;

  const currentPV = Number(turn.actor.system?.attributes?.pv?.value ?? 0);
  if (currentPV <= 0) {
    await postPrompt("testeMorte", "teste-morte", turn, effect);
    return;
  }
  await postPrompt("sangrando", "sangrando", turn, effect);
}

/**
 * Confuso: posta prompt no chat para rolar 1d6.
 * O botão executa a lógica de roll e aplica o efeito.
 */
async function processConfuso(turn, effect) {
  await postPrompt("confuso", "confuso-prompt", turn, effect);
}

// ── Ações dos botões ─────────────────────────────────────────

/** Em Chamas: remove a condição (ação padrão). */
async function apagarChamas({ actor, effect, actorName }) {
  await actor.deleteEmbeddedDocuments("ActiveEffect", [effect.id]);
  await ChatMessage.create({
    content: `<span class="t20-status-msg success"><i class="fas fa-fire"></i> <b>${actorName}</b> apagou as chamas!</span>`,
    speaker: ChatMessage.getSpeaker({ actor }),
  });
}

/** Sangrando: teste de Constituição CD 15; na falha, 1d6 de perda. */
async function rolarConstituicao({ actor, effect, actorName }) {
  const con = Number(actor.system?.atributos?.con?.value ?? 0);
  const testRoll = await new Roll("1d20 + @con", { con }).evaluate();
  const total = testRoll.total;

  if (total >= SANGRANDO_CD) {
    if (actor.effects.get(effect.id)) {
      await actor.deleteEmbeddedDocuments("ActiveEffect", [effect.id]);
    }

    await ChatMessage.create({
      content: `<span class="t20-status-msg success"><i class="fas fa-heart-pulse"></i> <b>${actorName}</b> conseguiu estancar o sangramento! (${total} vs CD ${SANGRANDO_CD})</span>`,
      speaker: ChatMessage.getSpeaker({ actor }),
      rolls: [testRoll],
    });
    return;
  }

  // Falha: rola a perda de PV. Só no chat — o PV não é descontado.
  const lossRoll = await new Roll("1d6").evaluate();
  await ChatMessage.create({
    content: `<span class="t20-status-msg damage"><i class="fas fa-droplet"></i> <b>${actorName}</b> continua sangrando! (${total} vs CD ${SANGRANDO_CD}) — perde <b>${lossRoll.total}</b> PV (1d6).</span>`,
    speaker: ChatMessage.getSpeaker({ actor }),
    rolls: [testRoll, lossRoll],
  });
}

/** Confuso: rola 1d6 (e 1d8 de direção no resultado 1). */
async function rolarConfusao({ actor, effect, actorName }) {
  const confoRoll = await new Roll("1d6").evaluate();

  const result = confoRoll.total;
  let effectText = CONFUSO_EFFECTS[result] ?? "Efeito desconhecido";
  const rolls = [confoRoll];

  // Se resultado é 1, rola 1d8 para direção
  if (result === 1) {
    const dirRoll = await new Roll("1d8").evaluate();
    const dirIndex = Math.max(0, dirRoll.total - 1);
    effectText = `Move-se para ${DIRECTIONS_1D8[dirIndex]}`;
    rolls.push(dirRoll);
  }

  const content = await renderTpl(
    "modules/t20-zaperas-automations/templates/condition-turns/confuso.hbs",
    { actorName, result, effectText },
  );

  await ChatMessage.create({
    content,
    speaker: ChatMessage.getSpeaker({ actor }),
    rolls,
  });

  if (result === 6 && actor.effects.get(effect.id)) {
    await actor.deleteEmbeddedDocuments("ActiveEffect", [effect.id]);
  }
}

/** Teste de Morte: executa a macro "Sangrando" do sistema T20. */
async function executarTesteMorte({ actor, token }) {
  const macro =
    game.macros.getName("Sangrando") ??
    game.macros.find((m) => normalizeText(m.name) === "sangrando");

  if (!macro) {
    throw new Error(
      'macro "Sangrando" não encontrada ou sem permissão. Execute o Teste de Morte manualmente.',
    );
  }

  await macro.execute({ actor, token });
}

/**
 * Ação de cada tipo de prompt.
 * `markResolved`: grava a marca do turno no efeito antes de rolar.
 * Em Chamas não precisa: apagar remove o próprio efeito.
 */
const PROMPT_ACTIONS = {
  emchamas: { action: "apagar-chamas", run: apagarChamas, markResolved: false },
  sangrando: { action: "rolar-constituicao", run: rolarConstituicao, markResolved: true },
  confuso: { action: "rolar-confusao", run: rolarConfusao, markResolved: true },
  testeMorte: { action: "executar-teste-morte", run: executarTesteMorte, markResolved: true },
};

// ── Fase 2: Handlers dos botões ──────────────────────────────

/**
 * Registra os listeners dos botões dos prompts de condição.
 * Chamado em renderChatMessageHTML.
 *
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 */
export function renderConditionButtons(message, html) {
  const flags = moduleFlags(message);
  const flagValue = flags[CONDITION_TURNS_FLAG];
  if (!flagValue) return;

  const el = unwrapHtml(html);

  // Prompts de Em Chamas postados antes desta versão têm "Não apagar".
  el.querySelectorAll('[data-action="nao-apagar-chamas"]').forEach((b) => b.remove());

  const buttons = [...el.querySelectorAll("button[data-action]")];
  if (!buttons.length) return;

  const setDisabled = (value) => buttons.forEach((b) => { b.disabled = value; });

  const handler = PROMPT_ACTIONS[flagValue];
  const { actor } = resolvePromptActor(flags);
  if (!handler || !actor || !canActOn(actor)) {
    setDisabled(true);
    return;
  }

  // Jogador vê o botão desabilitado se o prompt já não vale mais.
  // O GM continua podendo clicar (refazer pede confirmação).
  if (!game.user.isGM && promptState(message, flags, actor).blocked) {
    setDisabled(true);
    return;
  }

  for (const btn of buttons) {
    if (btn.dataset.action !== handler.action) continue;
    btn.addEventListener("click", () => onPromptClick(message, flags, handler, setDisabled));
  }
}

/**
 * Clique num botão de prompt. Checa permissão e estado de novo,
 * porque o DOM pode estar desatualizado.
 */
async function onPromptClick(message, flags, handler, setDisabled) {
  if (busyPrompts.has(message.id)) return;

  const { actor, token } = resolvePromptActor(flags);
  if (!actor) {
    ui.notifications.warn("O personagem deste aviso não está disponível.");
    return;
  }
  if (!canActOn(actor)) {
    ui.notifications.warn("Você não é dono deste personagem.");
    return;
  }

  const state = promptState(message, flags, actor);
  if (state.blocked) {
    if (!game.user.isGM || !state.effect) {
      ui.notifications.warn(state.reason);
      setDisabled(true);
      return;
    }
    const redo = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Refazer aviso de condição" },
      content: `<p>${state.reason}</p><p>Rolar de novo mesmo assim?</p>`,
    });
    if (!redo) return;
  }

  const key = promptKey(message, flags);
  const { effect } = state;
  busyPrompts.add(message.id);
  setDisabled(true);
  let resolved = false;
  try {
    // Marca antes de rolar: outro navegador que clicar depois que a marca
    // chegar encontra o prompt resolvido.
    // shortcut: ler e gravar não é uma operação só. Se o GM e o dono clicam
    // no mesmo instante, antes de a marca de um chegar ao outro, os dois
    // rolam. O Foundry não tem gravação condicional; a saída seria passar
    // toda resolução pelo GM via socket, o que não vale para uma mesa.
    if (handler.markResolved) await effect.setFlag(MOD, RESOLVED_FLAG, key);
    const actorName = token?.name ?? message.speaker?.alias ?? actor.name;
    await handler.run({ actor, token, effect, actorName, flags });
    resolved = true;
  } catch (err) {
    console.error(`T20 | Erro no aviso de condição (${handler.action}):`, err);
    ui.notifications.error(`Não foi possível executar: ${err.message}`);
    // Deixa tentar de novo se nada foi rolado.
    if (handler.markResolved && actor.effects.get(effect.id)) {
      await effect.unsetFlag(MOD, RESOLVED_FLAG).catch(() => {});
    }
  } finally {
    busyPrompts.delete(message.id);
    // Jogador: prompt resolvido fica travado (a marca no efeito mantém
    // isso no re-render). GM: botão volta, refazer pede confirmação.
    if (game.user.isGM || !resolved) setDisabled(false);
  }
}
