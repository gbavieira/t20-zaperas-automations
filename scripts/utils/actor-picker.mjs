/* ============================================================
   T20 Automações — Dialog Drag-Drop para Seleção de Atores
   Unifica openActorPickerEngana, openActorPickerFurt e
   openActorPickerIntim em um único componente parametrizado.
   ============================================================ */

import { renderTpl } from "../compat.mjs";

const { DialogV2 } = foundry.applications.api;

/**
 * Abre um dialog com área de drag-drop para o GM selecionar atores.
 *
 * O wiring do drag-drop usa o callback `render` de `DialogV2.wait` em vez de
 * `Hooks.once("renderDialogV2")`: o hook global pega qualquer dialog que
 * renderize primeiro, o callback só pega este.
 *
 * @param {object} opts
 * @param {string} opts.title          título do dialog
 * @param {string} opts.attackerName   nome do atacante
 * @param {number} opts.attackerTotal  total da rolagem do atacante
 * @param {string} opts.attackLabel    ex: "Enganação", "Furtividade", "Intimidação"
 * @param {string} opts.defenseLabel   ex: "Percepção", "Vontade"
 * @param {string} opts.defenseAbbr    ex: "Perc", "Vont"
 * @param {string} opts.defenseKey     ex: "perc", "vont", "intu"
 * @param {string[]} [opts.preSelectedIds] actor IDs pré-selecionados (ex: alvos no canvas)
 * @returns {Promise<string[]>} array de actor IDs selecionados
 */
export async function openActorPicker({
  title,
  attackerName,
  attackerTotal,
  attackLabel,
  defenseLabel,
  defenseAbbr,
  defenseKey,
  preSelectedIds = [],
}) {
  const id = `t20-picker-${Date.now()}`;

  const content = await renderTpl(
    `modules/t20-zaperas-automations/templates/actor-picker/dialog.hbs`,
    { id, attackerName, attackLabel, attackerTotal, defenseLabel },
  );

  // Fonte da verdade da seleção. O DOM é reconstruído a partir daqui a cada
  // render, então um re-render não perde o que já foi arrastado.
  /** @type {Actor[]} */
  const selected = preSelectedIds
    .map((actorId) => game.actors.get(actorId))
    .filter(Boolean);

  const EMPTY_HTML = '<em style="color:#888;">Nenhum ator adicionado</em>';

  /**
   * Redesenha a lista de atores dentro da drop-zone.
   * @param {HTMLElement} dropZone
   */
  async function paint(dropZone) {
    dropZone.innerHTML = "";
    if (!selected.length) {
      dropZone.innerHTML = EMPTY_HTML;
      return;
    }
    for (const actor of selected) {
      const skl = actor.system?.pericias?.[defenseKey];
      const bonusVal = skl
        ? skl.value >= 0
          ? `+${skl.value}`
          : `${skl.value}`
        : "?";

      const rowHTML = await renderTpl(
        `modules/t20-zaperas-automations/templates/actor-picker/row.hbs`,
        {
          actorImg: actor.img,
          actorName: actor.name,
          defenseAbbr,
          bonusVal,
          actorId: actor.id,
        },
      );

      const row = document.createElement("div");
      row.className = "actor-entry";
      row.dataset.actorId = actor.id;
      row.innerHTML = rowHTML;
      row.querySelector(".actor-remove")?.addEventListener("click", () => {
        const idx = selected.findIndex((a) => a.id === actor.id);
        if (idx >= 0) selected.splice(idx, 1);
        paint(dropZone);
      });
      dropZone.appendChild(row);
    }
  }

  const result = await DialogV2.wait({
    window: { title, icon: "fas fa-users", resizable: true },
    classes: ["tormenta20"],
    position: { width: 420 },
    content,
    rejectClose: false,
    render: (_event, dialog) => {
      const dropZone = dialog.element.querySelector(".drop-zone");
      if (!dropZone) return;

      dropZone.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        dropZone.classList.add("drag-over");
      });
      dropZone.addEventListener("dragleave", () =>
        dropZone.classList.remove("drag-over"),
      );
      dropZone.addEventListener("drop", async (ev) => {
        ev.preventDefault();
        dropZone.classList.remove("drag-over");

        let data;
        try {
          data = JSON.parse(ev.dataTransfer.getData("text/plain"));
        } catch {
          return;
        }

        // Filtrar só APÓS resolver o uuid — Token e Actor chegam por caminhos
        // diferentes mas ambos devem virar um Actor na lista.
        let actor = null;
        if (data.type === "Actor") {
          actor = await fromUuid(data.uuid);
        } else if (data.type === "Token") {
          const tokenDoc = await fromUuid(data.uuid);
          actor = tokenDoc?.actor ?? null;
        }
        if (!actor) return;
        if (selected.some((a) => a.id === actor.id)) return;

        selected.push(actor);
        await paint(dropZone);
      });

      paint(dropZone);
    },
    buttons: [
      {
        action: "roll",
        icon: "fas fa-dice-d20",
        label: "Rolar",
        default: true,
        callback: () => selected.map((a) => a.id),
      },
      {
        action: "cancel",
        icon: "fas fa-times",
        label: "Cancelar",
        callback: () => [],
      },
    ],
  });

  return result ?? [];
}
