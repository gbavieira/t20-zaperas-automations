# Changelog

Todas as mudanças notáveis do módulo são documentadas aqui.

---

## [0.5.1] — 2026-12-19

Condições de Combate revisadas a partir do feedback de santos.gabriel no
Discord, que mandou um complemento testado em mesa com estas correções.
Obrigado, santos.gabriel, por encontrar e relatar esses problemas!

### Corrigido

- **Jogadores não conseguiam clicar nos prompts.** Só o GM podia resolver Em
  Chamas, Sangrando, Confuso e Teste de Morte, mesmo com o prompt público. Agora
  o GM e o dono do personagem podem clicar; a permissão é checada também no clique.
- **Sangrando não rolava a perda na falha.** O teste de Constituição saía, mas o
  1d6 de perda que este CHANGELOG prometia desde a 0.4.0 não. Agora rola no
  chat, sem descontar PV.
- **Em Chamas na ordem errada.** O dano de fogo vem no início do turno e apagar
  só evita os próximos, mas o prompt tratava "Apagar" como forma de não tomar
  dano e "Não apagar" não rolava nada. Agora o 1d6 de fogo é rolado ao criar o
  aviso (respeitando o modo privado) e o prompt só tem "Apagar (ação padrão)".
- **Teste de Morte pegava o ator base.** Com token não vinculado a macro recebia
  o ator errado. Agora usa o ator do token.
- **Botão voltava a funcionar depois de F5.** A trava era só no DOM. Agora cada
  prompt resolve uma vez por turno, com a marca gravada no próprio efeito, o que
  vale em todos os navegadores. Prompts de turnos anteriores ficam travados. O
  GM pode refazer um prompt já resolvido depois de confirmar.
- **Em Chamas rolava o fogo de novo ao voltar o turno.** Agora rola uma vez por
  turno, mesmo que o GM volte e avance.
- **Prompt travava quando a iniciativa mudava no meio do turno.** O turno passou
  a ser identificado pelo combatente da vez, não pelo índice na ordem.
- **Ator errado com o GM em outra cena.** O prompt guarda o token do combate e
  acha o ator certo mesmo com outra cena aberta.
- **Prompts postados antes desta versão** ficam travados para jogadores; o GM
  pode refazer.
- **Foundry V14:** a rolagem de fogo usa `messageMode` (o `rollMode` da V13 só
  vale até a V16, com aviso de depreciação).

### Interno

- Testes em Node puro para as Condições de Combate: `npm test`.

## [0.5.0] — 2026-09-01

Compatibilidade com Foundry v14 / Tormenta20 1.6, mantendo o suporte a
Foundry v13 / Tormenta20 1.5 no mesmo código.

### Corrigido — quebras silenciosas no v14

Todas passavam sem erro no console: a automação simplesmente não acontecia.

- **Testes de resistência em área** — o handler esperava `createMeasuredTemplate`,
  mas o Tormenta20 1.6 desenha as áreas como Region. Nenhum prompt abria em
  magia ou item de área. Agora `compat.onAreaPlaced` cobre os dois caminhos e,
  no v14, lê os alvos de dentro da região (`region.tokens`) em vez de depender
  de marcação manual.
- **Condições em 0 PV** — duas causas independentes. `CONFIG.T20.conditions`
  mudou de forma na 1.6 (`icon` → `img`, `changes` → `system.changes`, dado
  canônico vindo do compêndio `world.statuses`), então as condições nasciam sem
  modificador nenhum; e a identificação usava `flags.tormenta20.condition`, flag
  que deixou de existir, então condições já aplicadas não eram detectadas e
  empilhavam a cada alteração de PV.
- **Verificador de defesa e links de token no chat** — registrados em
  `renderChatMessage`, hook depreciado no v13. Migrados para
  `renderChatMessageHTML`, o único que o Tormenta20 1.6 usa.
- **Magia sustentada** — o efeito era criado com `icon:` (removido no v14) e com
  `changes` no topo (que passou para `system.changes`).
- **Macro Limpar Réguas** — apagava MeasuredTemplates, que o v14 não cria mais.
  Passou a apagar também as regiões de magia, sem tocar nas regiões criadas pelo
  mestre.
- **Macro Baú (Item Piles)** — usava `overlayEffect`, removido no v14.

### Corrigido — independente de versão

- **Poder Sortudo vazava rolagem privada.** A rerrolagem lia `message.rollMode`,
  propriedade que não existe em `ChatMessage` em nenhuma versão: o valor era
  sempre `undefined` e caía em público. Um teste sussurrado ou cego virava
  público ao usar Sortudo. O modo agora é derivado da mensagem original.
- **Macro Visão do Token** — "Visão Verdadeira" definia
  `sight.visionMode = "truesight"`, modo que não existe em
  `CONFIG.Canvas.visionModes` (nem no núcleo nem no Tormenta20). Passou a usar
  `basic` com o detection mode `seeAll`, que é o que de fato concede a visão.
- **Macro Ração de Viagem** — tentava `system.quantity` antes de `system.qtd`;
  `quantity` nunca existiu no schema do Tormenta20. Simplificado para `qtd` e
  removidos os `console.log` de depuração.
- **Testes de resistência** — removido o fallback para `resistencia.cd`, campo
  ausente do schema nas duas gerações. A CD sempre veio do HTML renderizado.
- **Macros Dano de Queda e Visão do Token** — tinham `<form>` dentro do conteúdo
  do DialogV2, que já envolve tudo num `<form>`.

### Alterado

- **Magia sustentada no v14 passa a ser do sistema.** O Tormenta20 1.6 cria o
  efeito (`duration.expiry = "sustainEnd"`), posta a mensagem de turno e cobra o
  PM. O módulo não registra mais o próprio ciclo no v14 — rodar os dois geraria
  pergunta e cobrança em dobro. No v13 nada muda.
- **Testes opostos** migrados de `Dialog` (ApplicationV1) para `DialogV2`, tanto
  a escolha de perícia quanto o seletor de atores por arrastar. O wiring do
  drag-drop passou a usar o callback `render` do próprio dialog, em vez do hook
  global `renderDialogV2`, que pega qualquer dialog que renderize primeiro.
- **Flags do módulo saíram de `flags.tormenta20` para `flags[MOD]`.** O
  namespace do sistema cresceu bastante na 1.6 (`sustain`, `template`,
  `effects`, `message`) e a colisão era questão de tempo. A leitura aceita o
  local antigo, então prompts já no chat de um mundo em uso continuam
  funcionando. Única exceção deliberada: o card de rerrolagem do Sortudo, que
  precisa das flags do sistema para ser colorido.
- `compatibility` do módulo passou a `minimum: 13`, `verified: 14`.

### Adicionado

- **Vínculo de efeitos da Magia Sustentada** — os efeitos aplicados nos alvos
  pelo botão de efeito do card (`.chat-apply-ae`) são carimbados com o UUID do
  sustento do conjurador. Ao encerrar o sustento por qualquer caminho, todos os
  efeitos vinculados são removidos dos alvos e o chat lista token + efeito
  removido. A varredura cobre atores do mundo e tokens não-linkados de todas as
  cenas, e roda apenas no cliente do GM ativo (`game.user.isActiveGM`). Funciona
  nas duas gerações — e no v14 é justamente o que o sistema não faz, já que
  `_onSustainEffect` só apaga os efeitos do conjurador.
- **Magia Sustentada — Remover efeitos dos alvos ao encerrar** — checkbox nas
  configurações (padrão ligada) para ativar/desativar o vínculo.
- **`npm run lint:compat`** — linter próprio, em Node puro, que reprova os
  padrões que quebram no v14 e valida a sintaxe de todas as macros. Aceita
  supressão pontual com motivo escrito
  (`// compat-lint-disable-next-line <regra>`).
- **`scripts/compat.mjs`** — camada única de compatibilidade. Nenhum outro
  arquivo checa versão.
- **`docs/smoke-test.md`** — script de auto-checagem para o console do mestre e
  checklist manual por automação e por macro, nas duas gerações.

---

## [0.4.0] — 2026-04-25

### Adicionado

- **Condições de Combate** — nova automação que automatiza três condições que afetam o início do turno do personagem em combate:
  - **Em Chamas**: pergunta ao GM se o personagem gasta uma ação padrão para apagar. Se não → rola 1d6 de dano de fogo automaticamente.
  - **Sangrando**: mostra prompt para rolar teste de Constituição (CD 15). Se passar → remove a condição. Se falhar → rola 1d6 de dano de perda.
  - **Confuso**: rola 1d6 automaticamente no início do turno. Resultado 1 → move aleatória (1d8 para direção); 2–3 → não pode agir; 4–5 → ataca criatura mais próxima; 6 → confusão passa automaticamente.

- **Setting de visibilidade para Condições de Combate** — nova checkbox "Mostrar Condições de Combate para os Jogadores?" permite controlar se os prompts aparecem no chat público ou como whisper apenas para o GM.

---

## [0.3.0] — 2026-04-24

### Adicionado

- **Testes de Resistência Automáticos (Itens)** — nova automação que estende os testes de resistência para itens consumíveis (bombas alquímicas, fogo alquímico, venenos, etc.). Ao usar um item com alvos marcados ou template de área, o módulo calcula a CD automaticamente pela fórmula `10 + ⌊nível/2⌋ + modificador do atributo-chave` do aplicador. Para alquímicos, o atributo-chave é lido diretamente do item. Para venenos (lista configurável), o teste é sempre Fortitude com CD Int. Itens sem CD declarada e fora da lista de venenos são ignorados silenciosamente.

- **Menu de configuração de Venenos** — nova tela acessível em Configurações → "Testes de Resistência (Itens)" → "Configurar". O GM gerencia a lista de itens consumíveis tratados como venenos via drag-drop diretamente da biblioteca de itens.

- **Testes de Resistência — Mostrar CD no Chat (por automação)** — a opção de esconder a CD dos jogadores agora é individual por automação: uma checkbox para magias e outra para itens. Cada uma controla independentemente se a CD aparece nos prompts e cards de resultado.

---

## [0.2.2] — 2026-04-16

### Adicionado

- **Testes Opostos — Resultado apenas para o GM** — nova checkbox nas configurações. Quando ativada, o card de resultado dos testes opostos é sempre enviado como whisper apenas para o GM, ignorando o modo de rolagem da mensagem original (público, cego, etc.).

- **Testes Opostos — Rolar apenas para alvos selecionados** — nova checkbox nas configurações. Quando ativada, altera o comportamento de seleção de defensores: no modo automático, rola apenas para tokens marcados como alvo no canvas (com warning se nenhum alvo estiver selecionado); nos modos fixo/escolha, pré-popula o picker com os atores dos alvos selecionados no canvas (se houver). Pode ser combinada com a setting anterior.

- **Testes de Resistência — Mostrar CD no dialog** — nova checkbox nas configurações. Quando marcada (padrão), exibe a CD do teste tanto no dialog de rolagem quanto no card de resultado. Desmarque para esconder a dificuldade dos jogadores — o dialog mostrará apenas o tipo de resistência, e o resultado mostrará somente o total rolado.

### Corrigido

- **Testes de Resistência — total duplicado no banner** — o card de resultado exibia o valor do teste duas vezes: uma no bloco de dados rolados (gerado automaticamente pelo Foundry) e outra no banner de Sucesso/Falha. O banner agora mostra apenas a comparação com a CD quando relevante (ex: "✓ SUCESSO (vs CD 18)"), ou somente o ícone e texto quando a CD está oculta.

---

## [0.2.1] — 2026-04-16

### Corrigido

- **Testes Opostos — lógica de nat 1 e nat 20** — a função que determina vitória/derrota nos testes opostos tinha a lógica de críticos completamente invertida: atacante com nat 20 fazia todos os defensores vencerem (ao invés de perderem), e atacante com nat 1 fazia todos os defensores perderem (ao invés de vencerem). Reescrita com as regras corretas: nat 1 do atacante → defensor sempre vence (exceto se defensor também tirar nat 1, comparando totais); nat 20 do atacante → atacante sempre vence (exceto se defensor também tirar nat 20, comparando totais); para valores entre 2–19, nat 20 do defensor vence sempre e nat 1 do defensor perde sempre, independente de totais. Empate de totais sempre favorece o defensor.

---

## [0.2.0] — 2026-04-15

### Adicionado

- **Configuração persistente de Dreno de Vida** — magias e poderes que ativam o Dreno de Vida agora são configuráveis pelo GM via Settings → "Configurar" ao lado de "Dreno de Vida". A janela CRUD permite adicionar, editar e remover magias/poderes. Para cada entrada, o GM configura o nome (via drag-drop de item do tipo magia ou poder), percentual de cura (0–100), e se concede PV temporário ou cura normal. As configurações persistem entre sessões com botão "Restaurar Padrão".

- **Configuração de atores para Travel Ruler** — o cálculo de "menor deslocamento" no Mapa de Viagem agora permite escolher quais atores (personagens de jogador) devem ser considerados. Novo sistema CRUD em Settings → "Mapa de Viagem Interativo" → "Configurar". Arraste personagens via drag-drop para adicioná-los à lista. Se nenhum ator estiver configurado, o sistema usa automaticamente todos os PCs (fallback inteligente).

- **Cura Acelerada** — nova automação que detecta ameaças com "cura acelerada X" no campo de resistências da ficha NPC. A cada turno do combate, pergunta ao GM (via prompt whisper) se deseja regenerar os PV correspondentes. Ativável em Settings → "Cura Acelerada".

- **Visibilidade de prompts para jogadores** — dois novos checkboxes em Settings:
  - "Mostrar Contador de Sustento de Magia para os Jogadores?" — determina se prompts de sustentação aparecem no chat público ou apenas para GM.
  - "Mostrar Verificador de Defesa para os Jogadores?" — determina se o resultado acertou/errou fica visível a todos ou apenas GM.

- **Macro Ração de Viagem** — nova macro para descontar rações automaticamente de cada personagem. Abre um dialog onde o GM seleciona quantas rações consumir, lê a quantidade atual do item em tempo real (evitando valores obsoletos) e desconta individualmente para cada PJ. Suporta múltiplos nomes de campo (`system.quantity`, `system.qtd`, `system.uses.value`) com fallback inteligente.

### Corrigido

- **Macro Relógio de Tibares — cálculo de desconto por período** — os descontos eram multiplicados incorretamente quando o período era "mês", resultando em 30× o custo esperado. Agora usa o valor correto do período selecionado (mensal ou diário) para cada ator individualmente.

- **Verificador de Defesa — sobreposição visual** — o banner de resultado (acertou/errou) estava sendo renderizado dentro do bloco de rolagem de dados, ficando sobreposto ao dado de dano. Agora é inserido corretamente abaixo do bloco de rolagem completo.

- **Verificador de Defesa — regras críticas** — implementadas regras de crítico e falha crítica: Nat 20 agora é acerto automático e Nat 1 é falha automática, independente da defesa do alvo.

### Alterado

- **Dreno de Vida agora aceita poderes além de magias** — o sistema detecta tanto itens do tipo `magia` quanto `poder` ao processar ataques com efeito de drenagem.

- **PV Temporário como alternativa de cura no Dreno de Vida** — cada magia/poder configurado pode conceder PV temporário (aditivo) em vez de curar PV normal, permitindo poder à prova de dano sem inflar os pontos de vida máximos.

### Visual

- **Card de Cura Acelerada alinhado ao padrão T20** — template do prompt de Cura Acelerada agora usa as classes CSS já existentes (`t20-sustain-prompt`, `sustain-yes`/`sustain-no`), garantindo consistência visual com outros prompts do módulo. Botões herdam cores padrão do sistema (verde para confirmar, vermelho para rejeitar).

### Removido

- **Campo "Efeito Sequencer" removido da configuração de Dreno de Vida** — integração com animações JB2A foi descontinuada. Foco da feature é apenas na mecânica de cura/dano.

---

## [0.1.4] — 2026-04-12

### Corrigido

- **Botão "Configurar Testes Opostos" não funcionava** — o botão não aparecia ou não abria a janela de configuração. Problema era um `await import()` dinâmico dentro do hook `init` (que não é awaited pelo Foundry), causando timing incorreto. Convertido para static import no topo do arquivo.

### Alterado

- **ID de regras agora é derivado automaticamente** — em vez de digitar manualmente o ID ao criar uma regra, o sistema deriva automaticamente do campo "Perícia de Ataque" (sempre 4 letras: `"enga"` de Enganação, `"furt"` de Furtividade, etc.). O campo ID foi removido do editor de regras.

- **Emojis removidos de toda a automação** — os emojis (`🎭`, `🔍`, `😤`) que apareciam nas regras padrão e nos headers das tabelas de chat foram removidos. O campo "Emoji" foi excluído do editor de regras, dos dados padrão e das mensagens de chat.

### Visual

- **Interface de seleção de perícias de defesa redesenhada** — removido o scroll vertical (max-height com overflow); agora exibe **todas** as perícias em uma grid de 2 colunas fixas. A janela de edição ajusta o tamanho automaticamente para mostrar tudo sem sobrecarga.

- **Comportamento inteligente de checkboxes** — nos modos `auto` e `fixed`, ao marcar 1 perícia de defesa, as demais ficam desabilitadas (cinzas e não-clicáveis); desmarcar a selecionada reabilita todas. No modo `choice`, todas permanecem habilitadas sempre (permite selecionar 2 ou mais).

- **Botão "Configurar" posicionado corretamente** — o botão agora aparece indentado e imediatamente abaixo do toggle "Testes Opostos" no menu de configurações do módulo, refletindo que é uma ação relacionada.

---

## [0.1.3] — 2026-04-09

### Adicionado

- **Configuração persistente de Testes Opostos** — as regras de testes opostos (Enganação, Furtividade, Intimidação) agora são configuráveis pelo GM via Settings → "Configurar" ao lado de "Testes Opostos". A janela CRUD permite adicionar, editar e excluir regras. Cada regra define triggers de chat, perícia de ataque, modo (`auto`/`fixed`/`choice`) e perícias de defesa. As configurações persistem como world setting entre sessões e há botão "Restaurar Padrão" para voltar às 3 regras originais.

---

## [0.1.3] — 2026-04-09

### Adicionado

- **Nat 1 é falha automática nos testes opostos** — tanto o atacante quanto o defensor tirar 1 natural no d20 resulta em falha imediata, independente de bônus ou do valor total do oponente. A regra tem precedência sobre nat 20.

- **Resize no dialog de testes opostos** — o dialog de seleção de atores agora tem o handle de redimensionamento padrão do Foundry.

### Corrigido

- **Clique em nomes de atores no chat não abre mais a ficha** — links de token no chat (`.t20-contest-token` e `.t20-perc-token`) agora apenas fazem pan e selecionam o token, sem abrir a ficha do ator.
- **Cálculo de deslocamento no Mapa de Viagem** — `movement.walk` é um objeto `{ base, bonus[], value }` no sistema T20; o módulo agora lê `.value` (com modificadores) ou `.base` como fallback, em vez de tentar ler o campo como número simples.
- **Duplicidade no card do Sortudo** — o nome da perícia aparecia duas vezes no card de reroll (no flavor e no header do card). O header foi removido, mantendo apenas o flavor "Perícia (Sortudo)".
- **Duplicidade no cabeçalho dos testes opostos** — o flavor da mensagem de chat ("Furtividade de X vs Percepção") aparecia junto com o header do card ("🔍 Percepção vs Furtividade"). O flavor redundante foi removido.

### Visual

- **Tabela de testes opostos adaptada ao card do sistema** — o template `result-table.hbs` agora usa a estrutura `.tormenta20.chat-card.item-card` com `.card-header.flexrow`, integrando visualmente com os demais cards do sistema Tormenta20.
- **Fonte da tabela de resultados reduzida** — de `0.9em` para `0.78em` com `white-space: nowrap` nos cabeçalhos, evitando quebra de linha nas colunas "Percepção" e "Resultado".

---

## [0.1.2] — 2026-04-08

### Adicionado

- **Prompt de recarga ao alterar configurações** — ao ativar ou desativar qualquer automação nas configurações do módulo, o Foundry agora pergunta se o usuário deseja recarregar a página para aplicar as mudanças (`requiresReload: true`).

### Alterado

- **Templates HTML migrados para Handlebars** — todo o HTML gerado pelos handlers foi extraído de template literals JavaScript para arquivos `.hbs` dedicados em `templates/`. Os arquivos `.mjs` agora apenas preparam os dados e chamam `renderTemplate()`, seguindo o padrão nativo do Foundry.

---

## [0.1.1] — inicial

Versão de lançamento inicial com as automações:

- Testes de Resistência Automáticos
- Testes Opostos (Enganação, Furtividade, Intimidação)
- Verificador de Defesa
- Dreno de Vida
- Contador de Magia Sustentada
- Condições em 0 PV
- Poder Sortudo
- Mapa de Viagem Interativo
