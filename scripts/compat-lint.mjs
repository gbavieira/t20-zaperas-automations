#!/usr/bin/env node
/* ============================================================
   T20 Automações — Linter de Compatibilidade V13 / V14

   Roda em Node puro (sem dependências), fora do Foundry.
   Procura padrões que quebram — muitas vezes em silêncio — na V14.

   Uso:
     npm run lint:compat

   Sai com código 1 se encontrar qualquer violação.
   ============================================================ */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const SCRIPTS_DIR = join(ROOT, "scripts");
const MACROS_DIR = join(ROOT, "src", "packs", "zaperas-macros");

/** Arquivo que tem permissão de conhecer as duas gerações. */
const COMPAT_FILE = join("scripts", "compat.mjs");
/** O próprio linter cita os padrões que proíbe. */
const SELF_FILE = join("scripts", "compat-lint.mjs");

// ── Regras ───────────────────────────────────────────────────

/**
 * @typedef {object} Rule
 * @property {string} id
 * @property {RegExp} pattern       varredura global sobre o texto
 * @property {string} message       o que está errado
 * @property {string} fix           o que fazer
 * @property {string[]} [exempt]    caminhos relativos isentos
 * @property {(text: string) => boolean} [unless]  suprime a regra se retornar true
 */

/** @type {Rule[]} */
const SCRIPT_RULES = [
  {
    id: "render-chat-message-hook",
    pattern: /Hooks\.(?:on|once)\(\s*["']renderChatMessage["']/g,
    message: "hook `renderChatMessage` depreciado na V13 (removido na V15)",
    fix: "use `renderChatMessageHTML`, que entrega HTMLElement em vez de jQuery",
  },
  {
    id: "appv1-dialog",
    pattern: /\bnew\s+Dialog\s*\(/g,
    message: "`Dialog` é ApplicationV1, depreciado na V13 (removido na V16)",
    fix: "use `foundry.applications.api.DialogV2.wait/confirm/prompt`",
  },
  {
    id: "global-render-template",
    pattern: /(?<![.\w])renderTemplate\s*\(/g,
    message: "`renderTemplate` global foi namespaced na V13 (removido na V15)",
    fix: "importe `renderTpl` de `compat.mjs`",
  },
  {
    id: "global-load-templates",
    pattern: /(?<![.\w])loadTemplates\s*\(/g,
    message: "`loadTemplates` global foi namespaced na V13 (removido na V15)",
    fix: "use `foundry.applications.handlebars.loadTemplates`",
  },
  {
    id: "effect-image-icon",
    pattern: /\bicon\s*:\s*["'][^"']*\.(?:svg|png|webp|jpe?g)["']/g,
    message: "`ActiveEffect#icon` foi removido na V14",
    fix: "use `img:` (aceito desde a V12, funciona nas duas gerações)",
  },
  {
    id: "inline-effect-literal",
    // createEmbeddedDocuments("ActiveEffect", [ ... { name: ... } ... ])
    // sem passar por compat.effectData()
    pattern:
      /createEmbeddedDocuments\(\s*["']ActiveEffect["']\s*,\s*\[(?![^\]]{0,600}effectData\()[^\]]{0,600}\bname\s*:/g,
    message:
      "objeto de ActiveEffect construído inline: na V14 `changes` de topo é descartado (virou `system.changes`)",
    fix: "monte os dados com `effectData()` de `compat.mjs`",
  },
  {
    id: "chat-message-user-key",
    pattern: /ChatMessage\.create\(\s*\{[^}]{0,400}?\buser\s*:/gs,
    message: "shim `user` → `author` do ChatMessage foi removido na V14",
    fix: "use `author:` na criação da mensagem",
  },
  {
    id: "chat-message-user-getter",
    pattern: /\b\w*[Mm]essage\.user\b(?!s)/g,
    message: "getter `ChatMessage#user` foi removido na V14",
    fix: "use `message.author?.id`",
  },
  {
    id: "measured-template",
    pattern: /MeasuredTemplate/g,
    message:
      "MeasuredTemplate é caminho exclusivo da V13 — o Tormenta20 1.6 usa Regions",
    fix: "use `onAreaPlaced()` de `compat.mjs`, que ramifica sozinho",
    exempt: [COMPAT_FILE],
  },
  {
    id: "overlay-effect",
    pattern: /\boverlayEffect\b/g,
    message: "`TokenDocument#overlayEffect` foi removido na V14",
    fix: "use ActiveEffects no ator",
  },
  {
    id: "system-flag-namespace-setflag",
    pattern: /\.setFlag\(\s*["']tormenta20["']/g,
    message: "`flags.tormenta20` pertence ao sistema — o módulo não deve escrever nele",
    fix: "grave em `flags[MOD]` (MOD de `config.mjs`)",
  },
  {
    id: "system-flag-namespace-update",
    pattern: /["'`]flags\.tormenta20\./g,
    message: "`flags.tormenta20` pertence ao sistema — o módulo não deve escrever nele",
    fix: "grave em `flags[MOD]` (MOD de `config.mjs`)",
  },
  {
    id: "system-flag-namespace-literal",
    pattern: /flags\s*:\s*\{\s*tormenta20\s*:/g,
    message: "`flags.tormenta20` pertence ao sistema — o módulo não deve escrever nele",
    fix: "grave em `flags[MOD]` (MOD de `config.mjs`)",
  },
  {
    id: "raw-generation-check",
    pattern: /game\.release\.generation|game\.release\?\.generation/g,
    message: "checagem de versão fora da camada de compatibilidade",
    fix: "importe `isV14()` de `compat.mjs`",
    exempt: [COMPAT_FILE],
  },
];

/** @type {Rule[]} */
const MACRO_RULES = [
  {
    id: "macro-overlay-effect",
    pattern: /\boverlayEffect\b/g,
    message: "`TokenDocument#overlayEffect` foi removido na V14",
    fix: "remova a chave do objeto de update",
  },
  {
    id: "macro-measured-template-only",
    pattern: /MeasuredTemplate/g,
    message:
      "macro mexe em MeasuredTemplate sem tratar Regions — na V14 o Tormenta20 cria Regions",
    fix: "adicione o ramo de Region (`scene.regions`) ao lado do de MeasuredTemplate",
    unless: (text) => /\bregions\b|["']Region["']/.test(text),
  },
  {
    id: "macro-form-in-dialogv2",
    pattern: /<form\b/g,
    message: "DialogV2 já envolve o conteúdo em <form> — aninhar outro quebra o submit",
    fix: "remova o <form> do `content` e mantenha só os campos",
  },
  {
    id: "macro-appv1-dialog",
    pattern: /\bnew\s+Dialog\s*\(/g,
    message: "`Dialog` é ApplicationV1, depreciado na V13 (removido na V16)",
    fix: "use `foundry.applications.api.DialogV2`",
  },
];

// ── Varredura ────────────────────────────────────────────────

// -- Pre-processamento ---------------------------------------

/**
 * Substitui o conteudo de comentarios por espacos, preservando tamanho e
 * quebras de linha (para os numeros de linha continuarem batendo).
 *
 * Sem isso, toda mencao a um padrao proibido em JSDoc vira falso positivo --
 * e o arquivo que mais documenta as diferencas V13/V14 e justamente o que
 * mais fala nelas.
 *
 * @param {string} text
 * @returns {string}
 */
function maskComments(text) {
  const out = text.split("");
  const n = text.length;
  let i = 0;
  let inString = false;
  let quote = "";

  const blank = (from, to) => {
    for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " ";
  };

  while (i < n) {
    const c = text[i];
    const next = text[i + 1];

    if (!inString) {
      if (c === "/" && next === "/") {
        const end = text.indexOf("\n", i);
        const stop = end === -1 ? n : end;
        blank(i, stop);
        i = stop;
        continue;
      }
      if (c === "/" && next === "*") {
        const end = text.indexOf("*/", i + 2);
        const stop = end === -1 ? n : end + 2;
        blank(i, stop);
        i = stop;
        continue;
      }
      if (c === '"' || c === "'" || c === "`") {
        inString = true;
        quote = c;
      }
      i++;
      continue;
    }

    // Dentro de string: preserva o conteudo, so rastreia o fechamento.
    if (c === "\\") {
      i += 2;
      continue;
    }
    if (c === quote) {
      inString = false;
      quote = "";
    }
    i++;
  }

  return out.join("");
}

/**
 * Linhas com `compat-lint-disable-next-line <rule-id> -- motivo` suprimem a
 * regra citada na linha seguinte. Use so quando escrever no namespace alheio
 * for deliberado, e sempre com o motivo escrito.
 *
 * @param {string} text
 * @returns {Map<number, Set<string>>}  linha (1-based) -> ids suprimidos
 */
function collectSuppressions(text) {
  /** @type {Map<number, Set<string>>} */
  const map = new Map();
  text.split("\n").forEach((line, idx) => {
    const m = line.match(/compat-lint-disable-next-line\s+([\w-]+)/);
    if (!m) return;
    const target = idx + 2; // 1-based, linha seguinte
    if (!map.has(target)) map.set(target, new Set());
    map.get(target).add(m[1]);
  });
  return map;
}

/**
 * Lista recursivamente arquivos com a extensão dada.
 * @param {string} dir
 * @param {string} ext
 * @returns {string[]}
 */
function walk(dir, ext) {
  /** @type {string[]} */
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full, ext));
    else if (entry.endsWith(ext)) out.push(full);
  }
  return out;
}

/**
 * Converte um índice de caractere em número de linha (1-based).
 * @param {string} text
 * @param {number} index
 * @returns {number}
 */
function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

/** @type {{file: string, line: number, rule: Rule, snippet: string}[]} */
const violations = [];

/**
 * Aplica um conjunto de regras a um texto.
 * @param {string} relPath
 * @param {string} text
 * @param {Rule[]} rules
 * @param {number} [lineOffset]
 */
function check(relPath, text, rules, lineOffset = 0) {
  const lines = text.split("\n");
  const masked = maskComments(text);
  const suppressed = collectSuppressions(text);
  for (const rule of rules) {
    if (rule.exempt?.includes(relPath)) continue;
    if (rule.unless?.(text)) continue;
    rule.pattern.lastIndex = 0;
    let match;
    while ((match = rule.pattern.exec(masked)) !== null) {
      const line = lineOf(masked, match.index);
      if (suppressed.get(line)?.has(rule.id)) continue;
      violations.push({
        file: relPath,
        line: line + lineOffset,
        rule,
        snippet: (lines[line - 1] ?? match[0]).trim().slice(0, 100),
      });
      if (match[0].length === 0) rule.pattern.lastIndex++;
    }
  }
}

for (const file of walk(SCRIPTS_DIR, ".mjs")) {
  const relPath = relative(ROOT, file);
  if (relPath === SELF_FILE) continue;
  check(relPath, readFileSync(file, "utf8"), SCRIPT_RULES);
}

for (const file of walk(MACROS_DIR, ".json")) {
  const relPath = relative(ROOT, file);
  let macro;
  try {
    macro = JSON.parse(readFileSync(file, "utf8"));
  } catch (err) {
    violations.push({
      file: relPath,
      line: 1,
      rule: {
        id: "macro-invalid-json",
        pattern: /$^/,
        message: `JSON inválido: ${err instanceof Error ? err.message : String(err)}`,
        fix: "corrija o arquivo antes de rodar `npm run pack`",
      },
      snippet: "",
    });
    continue;
  }
  if (typeof macro?.command !== "string") continue;

  check(`${relPath} (command)`, macro.command, MACRO_RULES);

  // Macros rodam dentro de um wrapper async do Foundry: `await` e `return` de
  // topo são válidos ali. Envolvemos igual para checar a sintaxe de verdade.
  try {
    new Function(`return (async () => {
${macro.command}
});`);
  } catch (err) {
    violations.push({
      file: `${relPath} (command)`,
      line: 1,
      rule: {
        id: "macro-syntax-error",
        pattern: /$^/,
        message: `sintaxe inválida: ${err instanceof Error ? err.message : String(err)}`,
        fix: "corrija o comando antes de rodar `npm run pack`",
      },
      snippet: "",
    });
  }
}

// ── Relatório ────────────────────────────────────────────────

if (!violations.length) {
  const scanned =
    walk(SCRIPTS_DIR, ".mjs").length + walk(MACROS_DIR, ".json").length;
  console.log(`compat-lint: OK — ${scanned} arquivos, nenhuma violação V13/V14.`);
  process.exit(0);
}

const byRule = new Map();
for (const v of violations) {
  if (!byRule.has(v.rule.id)) byRule.set(v.rule.id, []);
  byRule.get(v.rule.id).push(v);
}

console.error(`compat-lint: ${violations.length} violação(ões)\n`);
for (const [id, list] of byRule) {
  const { message, fix } = list[0].rule;
  console.error(`  [${id}] ${message}`);
  console.error(`  → ${fix}`);
  for (const v of list) {
    console.error(`      ${v.file.split(sep).join("/")}:${v.line}  ${v.snippet}`);
  }
  console.error("");
}
process.exit(1);
