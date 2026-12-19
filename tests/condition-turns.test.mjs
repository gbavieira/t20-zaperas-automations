/* ============================================================
   Testes — Condições de Combate (scripts/handlers/condition-turns.mjs)

   Roda em Node puro, com o mínimo do Foundry simulado:
     npm test

   Cobre a trava por turno e a permissão dos prompts, que é onde um
   erro deixa o jogador rolar de novo ou trava o aviso no turno dele.
   ============================================================ */

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const MOD = "t20-zaperas-automations";

// ── Foundry simulado ─────────────────────────────────────────

/** Coleção com get/find e iteração, como as do Foundry. */
class Collection extends Map {
  find(fn) {
    for (const v of this.values()) if (fn(v)) return v;
    return undefined;
  }
  [Symbol.iterator]() {
    return this.values();
  }
}

function makeEffect(id, status) {
  return {
    id,
    statuses: new Set([status]),
    flags: {},
    async setFlag(scope, key, value) {
      this.flags[scope] ??= {};
      this.flags[scope][key] = value;
    },
    async unsetFlag(scope, key) {
      delete this.flags[scope]?.[key];
    },
  };
}

function makeActor({ id = "actor1", owners = ["player1"], pv = 10, effects = [] } = {}) {
  const actor = {
    id,
    name: "Arieltón",
    system: { attributes: { pv: { value: pv } }, atributos: { con: { value: 0 } } },
    effects: new Collection(effects.map((e) => [e.id, e])),
    testUserPermission: (user, level) => level === "OWNER" && owners.includes(user.id),
    async deleteEmbeddedDocuments(_type, ids) {
      for (const i of ids) actor.effects.delete(i);
    },
  };
  return actor;
}

/** Combate com dois combatentes; `turn` aponta para o atual. */
function makeCombat(actor) {
  const combatants = [
    { id: "cbt-a", actor, tokenId: "tok1", token: { uuid: "Scene.s1.Token.tok1" } },
    { id: "cbt-b", actor: null, tokenId: "tok2", token: { uuid: "Scene.s1.Token.tok2" } },
  ];
  return {
    id: "combat1",
    round: 1,
    turn: 0,
    started: true,
    combatants: new Collection(combatants.map((c) => [c.id, c])),
    turns: combatants,
    get combatant() {
      return this.turns[this.turn];
    },
    get current() {
      return { combatantId: this.combatant?.id };
    },
  };
}

let chat;
let rolls;
let rollTotals;
let tokenDoc;

class Roll {
  constructor(formula) {
    this.formula = formula;
  }
  async evaluate() {
    this.total = rollTotals.shift() ?? 3;
    rolls.push(this);
    return this;
  }
  async toMessage(data, options) {
    chat.push({ ...data, roll: this, options });
  }
}

/** Botão e elemento de chat com o mínimo que o handler usa. */
function makeButton(action) {
  return {
    dataset: { action },
    disabled: false,
    listeners: [],
    addEventListener(_type, fn) {
      this.listeners.push(fn);
    },
    remove() {},
    click() {
      return Promise.all(this.listeners.map((fn) => fn()));
    },
  };
}

function render(message, action) {
  const btn = makeButton(action);
  const el = new globalThis.HTMLElement();
  el.querySelectorAll = (sel) => (sel.includes("nao-apagar") ? [] : [btn]);
  renderConditionButtons(message, el);
  return btn;
}

function promptMessage(type, { turnKey, effectId = "eff1", tokenUuid } = {}) {
  return {
    id: `msg-${Math.random()}`,
    speaker: { alias: "Arieltón" },
    flags: {
      [MOD]: {
        conditionTurnsPrompt: type,
        actorId: "actor1",
        tokenId: "tok1",
        tokenUuid,
        effectId,
        turnKey,
      },
    },
  };
}

function setUser(id, isGM = false) {
  globalThis.game.user = { id, isGM };
  globalThis.game.userId = id;
}

globalThis.HTMLElement = class {};
globalThis.Roll = Roll;
globalThis.CONST = { DICE_ROLL_MODES: { PUBLIC: "publicroll", PRIVATE: "gmroll" } };
globalThis.ui = { notifications: { warn() {}, error() {} } };
globalThis.ChatMessage = {
  async create(data) {
    chat.push(data);
  },
  getSpeaker: () => ({ alias: "Arieltón" }),
  getWhisperRecipients: () => ["gm1"],
};
globalThis.foundry = {
  applications: {
    handlebars: { renderTemplate: async (path) => path },
    api: { DialogV2: { confirm: async () => true } },
  },
  utils: { fromUuidSync: (uuid) => (tokenDoc?.uuid === uuid ? tokenDoc : null) },
};
globalThis.game = {
  release: { generation: 13 },
  settings: { get: () => false },
  macros: { getName: () => null, find: () => null },
};

const { handleConditionTurns, renderConditionButtons } = await import(
  "../scripts/handlers/condition-turns.mjs"
);

let actor;
let combat;

beforeEach(() => {
  chat = [];
  rolls = [];
  rollTotals = [];
  actor = makeActor({ effects: [makeEffect("eff1", "sangrando")] });
  combat = makeCombat(actor);
  tokenDoc = { uuid: "Scene.s1.Token.tok1", name: "Arieltón", actor };
  globalThis.canvas = { tokens: { get: (id) => (id === "tok1" ? { document: tokenDoc, name: "Arieltón" } : null) } };
  globalThis.game.actors = new Collection([[actor.id, actor]]);
  globalThis.game.combats = new Collection([[combat.id, combat]]);
  setUser("player1");
});

const TURN_KEY = "combat1:1:cbt-a";

// ── Testes ───────────────────────────────────────────────────

test("dono rola o Sangrando uma vez; na falha sai a perda; depois o aviso trava", async () => {
  rollTotals = [5, 4]; // Constituição 5 (falha), perda 4
  const message = promptMessage("sangrando", { turnKey: TURN_KEY });

  const btn = render(message, "rolar-constituicao");
  assert.equal(btn.disabled, false);
  await btn.click();

  assert.equal(rolls.length, 2, "rola o teste e a perda");
  assert.match(chat.at(-1).content, /perde <b>4<\/b> PV/);
  assert.equal(actor.effects.get("eff1").flags[MOD].conditionTurnResolved, TURN_KEY);
  assert.equal(btn.disabled, true);

  // Re-render (F5 ou outro navegador): continua travado.
  assert.equal(render(message, "rolar-constituicao").disabled, true);
});

test("jogador que não é dono não pode clicar", () => {
  setUser("player2");
  const btn = render(promptMessage("sangrando", { turnKey: TURN_KEY }), "rolar-constituicao");
  assert.equal(btn.disabled, true);
});

test("aviso de turno anterior fica travado para o jogador", () => {
  combat.turn = 1;
  const btn = render(promptMessage("sangrando", { turnKey: TURN_KEY }), "rolar-constituicao");
  assert.equal(btn.disabled, true);
});

test("mudar a iniciativa no meio do turno não trava o aviso", () => {
  // Alguém entra antes na ordem: o índice muda, o combatente da vez não.
  combat.turns.unshift({ id: "cbt-novo", actor: null });
  combat.turn = 1;
  const btn = render(promptMessage("sangrando", { turnKey: TURN_KEY }), "rolar-constituicao");
  assert.equal(btn.disabled, false);
});

test("aviso postado antes desta versão (sem turnKey) fica travado para o jogador", () => {
  const btn = render(promptMessage("sangrando"), "rolar-constituicao");
  assert.equal(btn.disabled, true);
});

test("mestre pode refazer um aviso já resolvido", async () => {
  setUser("gm1", true);
  actor.effects.get("eff1").flags[MOD] = { conditionTurnResolved: TURN_KEY };
  rollTotals = [5, 2];
  const btn = render(promptMessage("sangrando", { turnKey: TURN_KEY }), "rolar-constituicao");
  assert.equal(btn.disabled, false);
  await btn.click();
  assert.equal(rolls.length, 2);
});

test("acha o ator pelo token do combate mesmo com outra cena aberta", () => {
  globalThis.canvas = { tokens: { get: () => null } };
  globalThis.game.actors = new Collection(); // ator não vinculado: só existe no token
  const message = promptMessage("sangrando", { turnKey: TURN_KEY, tokenUuid: tokenDoc.uuid });
  assert.equal(render(message, "rolar-constituicao").disabled, false);
});

test("Em Chamas rola o fogo uma vez por turno, mesmo voltando e avançando o turno", async () => {
  actor.effects = new Collection([["fogo1", makeEffect("fogo1", "emchamas")]]);
  setUser("gm1", true);

  await handleConditionTurns(combat, { turn: 0 }, {}, "gm1");
  await handleConditionTurns(combat, { turn: 0 }, {}, "gm1"); // voltou e avançou

  const fireRolls = chat.filter((m) => m.roll);
  assert.equal(fireRolls.length, 1);
  assert.deepEqual(fireRolls[0].options, { rollMode: "gmroll" });

  combat.round = 2;
  await handleConditionTurns(combat, { round: 2 }, {}, "gm1");
  assert.equal(chat.filter((m) => m.roll).length, 2, "rola de novo no turno seguinte");
});

test("Em Chamas usa messageMode na V14", async () => {
  // compat.mjs guarda a geração na primeira leitura; testa a função direto.
  globalThis.game.release.generation = 14;
  const { rollVisibility } = await import("../scripts/compat.mjs?v14");
  assert.deepEqual(rollVisibility(false), { messageMode: "gm" });
  assert.deepEqual(rollVisibility(true), { messageMode: "public" });
  globalThis.game.release.generation = 13;
});
