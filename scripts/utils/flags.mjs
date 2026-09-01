/* ============================================================
   T20 Automações — Utils: Flags do Módulo

   O módulo grava suas flags em `flags[MOD]`, nunca em
   `flags.tormenta20`. O namespace do sistema cresceu bastante na
   1.6 (`sustain`, `template`, `effects`, `message`, `itemData`) e
   colidir com ele é questão de tempo.

   Até a 0.4.x o módulo gravava em `flags.tormenta20`. As funções
   abaixo leem o namespace novo e caem para o antigo, para que
   prompts já postados num mundo em uso continuem clicáveis depois
   da atualização.
   ============================================================ */

import { MOD } from "../config.mjs";

/**
 * Lê uma flag do módulo, com fallback para o namespace legado.
 *
 * @param {object} doc  ChatMessage, ActiveEffect, etc. (documento do Foundry)
 * @param {string} key
 * @returns {any}
 */
export function readModuleFlag(doc, key) {
  const current = doc?.flags?.[MOD]?.[key];
  if (current !== undefined) return current;
  return doc?.flags?.tormenta20?.[key];
}

/**
 * Devolve o bloco inteiro de flags do módulo, com fallback legado.
 * Útil quando o handler lê várias chaves da mesma mensagem.
 *
 * @param {object} doc  documento do Foundry
 * @returns {object}
 */
export function moduleFlags(doc) {
  const current = doc?.flags?.[MOD];
  if (current && Object.keys(current).length) return current;
  return doc?.flags?.tormenta20 ?? {};
}
