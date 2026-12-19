# ⚔️ T20 Zapera's Automations

> **Módulo para FoundryVTT que adiciona automações inteligentes para o sistema Tormenta20.**

**Autor:** Zapera | **Versão:** 0.5.0 | **FoundryVTT:** v13 e v14 | **Sistema:** Tormenta20 1.5.x e 1.6.x

---

## O que é este projeto?

**T20 Zapera's Automations** é um módulo gratuito que automatiza as situações mais comuns no Tormenta20, economizando tempo do mestre e mantendo o fluxo da sessão. Desde testes de resistência automáticos até cálculos de dano de queda — tudo funciona sem interrupção.

---

## 🔀 Compatibilidade

O mesmo módulo roda nas duas gerações, sem versões separadas:

| Foundry | Sistema Tormenta20 | Situação |
| ------- | ------------------ | -------- |
| v13     | 1.5.x              | Suportado |
| v14     | 1.6.x              | Suportado |

As gerações andam 1:1 (o `system.json` do Tormenta20 fixa `minimum = maximum`),
então o módulo decide o caminho pela geração do Foundry. Três diferenças
mudam o comportamento visível:

- **Áreas de efeito.** Na v13 o sistema desenha a área como *MeasuredTemplate*;
  na v14, como *Region*. Os testes de resistência em área acompanham os dois.
  Na v14 os alvos saem de quem está **dentro da região**, em vez de depender de
  marcar alvo na mão.
- **Magias sustentadas.** O Tormenta20 1.6 passou a gerenciar sustento
  nativamente. Na v14 o módulo **não** cria mais efeito nem pergunta a cada
  turno — quem faz isso é o sistema. O módulo continua fazendo o que o sistema
  não faz: remover os efeitos vinculados **nos alvos** quando o sustento
  termina. Na v13 nada muda.
- **Condições.** O formato interno das condições mudou na 1.6, e o módulo lê o
  formato certo em cada geração. Sem isso, as condições de 0 PV entrariam sem
  efeito nenhum.

---

## 🎯 Automações

### 1️⃣ Testes de Resistência Automáticos ⚙️ Configurável

**O que faz:** Quando um personagem lança uma magia que exige teste de resistência (Fortitude, Reflexo ou Vontade), o módulo abre automaticamente o prompt de rolagem para cada alvo afetado. Para magias de área, basta posicionar a área no mapa — os alvos recebem o prompt automaticamente. No Foundry v14 os alvos são lidos de dentro da região; no v13, dos tokens marcados como alvo.

**Configurações:**

- **Testes de Resistência — Ativada?** — Ligue/desligue a automação
- **Testes de Resistência — Mostrar CD no chat** — Se marcado, exibe a CD do teste no dialog de rolagem e no card de resultado. Desmarque para esconder a dificuldade dos jogadores

**Como usar:**

- Para magias com alvo direto: selecione os tokens como alvo antes de lançar a magia
- Para magias de área: clique em "Colocar Área de Efeito", posicione no mapa, e os testes são enviados automaticamente

---

### 2️⃣ Testes Opostos ⚙️ Configurável

**O que faz:** Automatiza testes opostos como Enganação, Furtividade e Intimidação. O mestre pode configurar quais perícias disparam testes opostos, quem faz a defesa, e como a rolagem funciona.

**Padrão:**

| Perícia usada   | Defesa usada          | Como funciona                       |
| --------------- | --------------------- | ----------------------------------- |
| **Enganação**   | Percepção ou Intuição | O mestre escolhe quem defende       |
| **Furtividade** | Percepção             | Todos no mapa rolam automaticamente |
| **Intimidação** | Vontade               | Apenas os alvos selecionados rolam  |

**Configurações:**

- **Testes Opostos — Ativada?** — Ligue/desligue a automação
- **Testes Opostos — Resultado apenas para o GM** — Se marcado, o resultado é enviado como whisper apenas para o mestre
- **Testes Opostos — Rolar apenas para alvos selecionados** — Se marcado, a rolagem acontece apenas para tokens marcados como alvo
- **Testes Opostos — Configurar** — Botão para criar regras customizadas (defina quais perícias ativam, qual perícia defende, e modo de funcionamento)

**Como usar:**

- Role a perícia normalmente pela ficha do personagem
- Se a perícia está configurada para teste oposto, o módulo rola a defesa automaticamente
- O resultado aparece no chat mostrando quem venceu e quem perdeu
- Críticos funcionam: nat 20 sempre vence (exceto se o defensor também tirar 20), nat 1 sempre perde

---

### 3️⃣ Condições em 0 PV — Sem Configuração

**O que faz:** Quando um personagem chega a 0 pontos de vida, o módulo aplica automaticamente todas as condições previstas pelas regras: **Sangrando, Indefeso, Desprevenido, Caído e Inconsciente**. Quando o personagem recupera pelo menos 1 PV, as condições são removidas automaticamente (exceto Caído, que o personagem precisa se levantar por conta própria).

**Configurações:**

- **Condições em 0 PV — Ativada?** — Ligue/desligue a automação

**Como usar:**

- Apenas atualizar o PV na ficha — o módulo faz o resto automaticamente

---

### 4️⃣ Verificador de Defesa ⚙️ Configurável

**O que faz:** Ao rolar um ataque com um alvo selecionado, o módulo compara automaticamente o total do dado com a Defesa do alvo e exibe no card do chat se o ataque **acertou** ou **errou**, com destaque visual verde ou vermelho.

**Regras críticas:**

- Nat 20 = acerto automático (independente da Defesa)
- Nat 1 = falha automática (independente do total)

**Configurações:**

- **Verificador de Defesa — Ativada?** — Ligue/desligue a automação
- **Verificador de Defesa — Mostrar para os Jogadores?** — Se marcado, todos veem o resultado. Se desativado, apenas o mestre vê

**Como usar:**

- Selecione um token como alvo antes de rolar o ataque
- O resultado aparece automaticamente no chat (✓ verde = ACERTOU | ✗ vermelho = ERROU)

---

### 5️⃣ Dreno de Vida ⚙️ Configurável

**O que faz:** Para magias e poderes que drenam vida (como Toque Vampírico), o módulo substitui os botões normais de dano por botões especiais que simultaneamente aplicam o dano no alvo e curam o atacante por uma porcentagem do dano causado.

**Padrão:** Toque Vampírico cura o atacante em 50% do dano como PV normal (até o máximo da ficha).

**Configurações:**

- **Dreno de Vida — Ativada?** — Ligue/desligue a automação
- **Dreno de Vida — Configurar** — Botão para customizar quais magias/poderes disparam o efeito. Configure o percentual de cura (0–100%) e se é PV temporário ou cura normal

**Como usar:**

- Lance a magia/poder normalmente
- Os botões de dano no chat são substituídos automaticamente
- Clique em um botão para aplicar dano e cura simultaneamente

---

### 6️⃣ Contador de Magia Sustentada ⚙️ Configurável

**O que faz:** depende da versão do Foundry.

**No Foundry v13:** o módulo gerencia o ciclo completo. Ao lançar uma magia sustentada, aplica um efeito no personagem. A cada turno do personagem em combate, o mestre recebe a pergunta _"Deseja pagar 1 PM para sustentar [magia]?"_. Se confirmar, 1 PM é descontado. Se recusar ou não tiver PM suficiente, o efeito é removido.

**No Foundry v14:** o próprio sistema Tormenta20 1.6 faz isso — ele cria o efeito ao lançar a magia, posta o botão _"Sustentar Efeitos"_ no início do turno e cobra o PM. O módulo sai da frente para não gerar pergunta e cobrança em dobro. O que ele continua fazendo é o **vínculo de efeitos nos alvos**, abaixo: o sistema só apaga os efeitos do conjurador, nunca os dos alvos.

**Vínculo de efeitos nos alvos:** quando você aplica os efeitos da magia nos alvos pelo botão de efeito do card (o botão com o ícone do efeito, que aplica nos tokens selecionados), cada efeito aplicado fica ligado àquele sustento específico. Ao encerrar o sustento — por qualquer motivo — os efeitos são removidos dos alvos automaticamente e o chat lista o que foi removido.

**Configurações:**

- **Contador de Magia Sustentada — Ativada?** — Ligue/desligue a automação. No v14 controla apenas o vínculo de efeitos
- **Contador de Magia Sustentada — Mostrar para os Jogadores?** — Se marcado, prompts aparecem no chat público. Se desativado, apenas o mestre vê (whisper). Só tem efeito no v13
- **Magia Sustentada — Remover efeitos dos alvos ao encerrar** — Liga/desliga o vínculo automático entre o sustento e os efeitos aplicados nos alvos

**Como usar:**

- Lance a magia sustentada normalmente
- Selecione os tokens alvo e clique no botão de efeito no card da magia (isso cria o vínculo)
- No início de cada turno do personagem em combate aparece a pergunta de sustento — no v13 vinda do módulo ("Sim" / "Encerrar"), no v14 vinda do sistema (botão "Sustentar Efeitos")
- Confirme ou recuse — o PM é descontado ou o efeito é removido
- Ao encerrar, os efeitos vinculados caem de todos os alvos junto

**Detalhes do vínculo:**

- Funciona com tokens não-linkados (dois Trolls iguais no mapa não se confundem) e com alvos em outras cenas
- O vínculo só é criado pelo botão de efeito do card da magia — arrastar o efeito na mão ou efeitos aplicados por falha em teste de resistência não são vinculados
- Encerrar o sustento pela ficha também dispara a limpeza (no v13 apagando o efeito _Sustentando: X_; no v14, o efeito sustentado do sistema)
- A remoção roda apenas no cliente do mestre ativo, evitando duplicidade com vários GMs conectados

---

### 7️⃣ Poder Sortudo — Sem Configuração

**O que faz:** Para personagens com o poder **Sortudo**, o módulo adiciona automaticamente um botão de rerolar em testes de perícia no chat. O custo é 3 PM (descontado automaticamente ao clicar). Você rola novamente e fica com o resultado que preferir (exatamente como a regra do livro). A rerrolagem mantém o modo da rolagem original — um teste sussurrado continua sussurrado.

**Configurações:**

- **Poder Sortudo — Ativada?** — Ligue/desligue a automação

**Como usar:**

- Role um teste de perícia no chat
- Se o personagem tiver o poder Sortudo, um botão de rerolar aparece na mensagem
- Clique para rolar novamente e escolher qual resultado usar

---

### 8️⃣ Mapa de Viagem Interativo ⚙️ Configurável

**O que faz:** Em cenas marcadas como "Mapa de Viagem", exibe informações de tempo de viagem diretamente na régua de medição do FoundryVTT. Mostra o tempo estimado e rações necessárias para diferentes modos de viagem.

**Modos disponíveis:**

| Modo        | Velocidade                                              |
| ----------- | ------------------------------------------------------- |
| **A pé**    | Caminhada normal (usa o personagem mais lento do grupo) |
| **Carroça** | 9m por rodada (36 km/dia)                               |

**Configurações:**

- **Mapa de Viagem Interativo — Ativada?** — Ligue/desligue a automação
- **Mapa de Viagem Interativo — Configurar** — Botão para escolher quais atores (personagens de jogador) devem ser considerados no cálculo de velocidade. Se nenhum estiver configurado, o módulo usa todos os PCs automaticamente

**Como usar:**

1. Na aba "Básicos" da configuração da cena, marque "Mapa de Viagem"
2. Use a régua de medição normalmente (clique e arraste no mapa)
3. As informações de viagem aparecem automaticamente no label do último ponto da régua
4. Exemplo: "A pé: 6h 40min (4 rações)" ou "Carroça: 2h 30min (1 ração)"

---

### 9️⃣ Cura Acelerada — Sem Configuração

**O que faz:** Para ameaças (NPCs) que possuem "cura acelerada X" no campo de resistências da ficha, o módulo detecta automaticamente quando o NPC entra em combate. A cada turno da ameaça, o mestre recebe um prompt perguntando se deseja regenerar os PV correspondentes.

> **Importante:** Se você tiver dois tokens do mesmo NPC no mapa (ex: dois Trolls), a cura acelerada funciona corretamente para cada um — o prompt identifica qual token está em turno.

**Configurações:**

- **Cura Acelerada — Ativada?** — Ligue/desligue a automação

**Como usar:**

1. Na ficha da ameaça, no campo **Resistências** (aba Detalhes), adicione o texto: `cura acelerada 15` (ou o valor desejado)
2. Inicie combate com a ameaça
3. Quando chegar o turno da ameaça, o mestre vê um prompt no chat
4. Clique **Sim** para regenerar os PV, ou **Não** para não usar naquele turno
5. O prompt aparece novamente a cada turno automaticamente

**Exemplo:** Uma ameaça com "Resistências: imunidade a veneno, cura acelerada 8" regenerará 8 PV a cada turno de combate (se o GM desejar).

---

### 🔟 Testes de Resistência Automáticos (Itens) ⚙️ Com Configuração

**O que faz:** Estende a automação de testes de resistência para itens consumíveis como bombas alquímicas, fogo alquímico, venenos e similares. Quando um item é usado com alvos marcados ou template de área, o módulo calcula a CD automaticamente e abre o prompt de resistência para cada alvo.

**Fórmula da CD:** `10 + metade do nível do aplicador + modificador do atributo-chave`

| Tipo de item                       | Como a CD é calculada                             | Tipo de teste    |
| ---------------------------------- | ------------------------------------------------- | ---------------- |
| **Alquímico** (ex: Fogo Alquímico) | Atributo-chave lido da descrição (ex: "CD + Des") | Reflexo (padrão) |
| **Veneno** (lista configurável)    | Sempre usa Int como atributo-chave                | Fortitude        |

**Bônus de poderes (Venefício, etc.):** O módulo confia no sistema T20. Quando o jogador marca poderes no dialog de uso do item, o sistema já aplica os bônus à CD — o módulo usa o valor final que o sistema calculou.

**Configurações:**

- **Testes de Resistência (Itens) — Ativada?** — Ligue/desligue a automação
- **Testes de Resistência (Itens) — Mostrar CD no Chat** — Se marcado, exibe a CD no prompt de rolagem e no card de resultado. Independente da opção equivalente para magias
- **Testes de Resistência (Itens) — Configurar** — Botão para gerenciar a lista de venenos. Arraste consumíveis do tipo "Veneno" para adicioná-los. Itens na lista usam sempre Fortitude + Int como CD

**Como usar:**

- Para itens com alvo direto: selecione os tokens como alvo antes de usar o item
- Para itens com área (bombas): posicione o template no mapa — os alvos dentro da área recebem o prompt automaticamente
- Itens sem "CD + Atributo" na descrição e fora da lista de venenos são ignorados silenciosamente

---

### 1️⃣1️⃣ Condições de Combate ⚙️ Configurável

**O que faz:** Automatiza três condições que têm efeitos no início do turno do personagem afetado:

| Condição      | Efeito                                                                                                                                  |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Em Chamas** | Rola 1d6 de dano de fogo no início do turno e oferece apagar as chamas com uma ação padrão. Apagar → remove a condição                  |
| **Sangrando** | Mostra prompt para rolar teste de Constituição (CD 15). Se passar → remove condição. Se falhar → rola 1d6 de perda de PV                |
| **Confuso**   | Rola 1d6 automaticamente. Resultado 1–5 → posta mensagem com efeito. Resultado 6 → remove condição e age normalmente                    |

**Configurações:**

- **Condições de Combate — Ativada?** — Ligue/desligue a automação
- **Condições de Combate — Mostrar para os Jogadores?** — Se marcado, os prompts aparecem no chat público. Se desmarcado, apenas o mestre vê

**Como usar:**

- Aplique qualquer uma das três condições em um token (via ficha ou efeito)
- No início do turno do personagem em combate, o módulo:
  - **Em Chamas**: rola o 1d6 de fogo e cria um prompt com o botão "Apagar (ação padrão)"
  - **Sangrando**: cria um prompt com botão "Rolar Constituição"
  - **Confuso**: rola automaticamente e posta o resultado no chat
- O mestre e o dono do personagem podem clicar nos prompts. Cada prompt resolve uma vez por turno; o mestre pode refazer depois de confirmar
- O dano de fogo e a perda de PV saem só no chat: o PV não é descontado

> Obrigado ao **santos.gabriel**, que encontrou e relatou os problemas corrigidos nesta automação.

**Tabela de Confuso (1d6):**

- **1**: Move-se para uma direção aleatória (rola 1d8: N, NE, L, SE, S, SO, O, NO)
- **2–3**: Não pode fazer ações, balbuciando incoerentemente
- **4–5**: Ataca a criatura mais próxima com a arma empunhada
- **6**: A confusão passou — age normalmente

---

## 📚 Macros Incluídas

O módulo vem com uma coleção de macros prontas para uso, acessíveis pela biblioteca de macros do FoundryVTT:

| Macro                  | O que faz                                                                                                                                                                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Baú (Item Piles)**   | Transforma tokens selecionados em pilhas de loot (baú, corpo ou mantém a imagem original). Requer o módulo Item Piles.                                                                                                                                          |
| **Visão do Token**     | Configura rapidamente a visão no escuro e fontes de luz (tocha, luz mágica, escuridão, olho do beholder) para os tokens selecionados.                                                                                                                           |
| **Dano de Queda**      | Calcula e rola o dano de queda conforme as regras do Tormenta20, com suporte a quedas na água e objetos pesados.                                                                                                                                                |
| **Relógio de Tibares** | Aplica a regra de Custo de Vida, descontando moedas automaticamente de cada personagem. O GM seleciona o estilo de vida (Pobre, Médio, Rico, Luxuoso) e o período (dia ou mês) individualmente para cada PJ em uma única tela de configuração.                  |
| **Ração de Viagem**    | Desconta rações automaticamente de cada personagem. Abre um dialog onde o GM seleciona quantas rações consumir, lê a quantidade atual do item em tempo real e desconta individualmente para cada PJ. |
| **Limpar Réguas**      | Remove as áreas de efeito do cenário atual com um clique — réguas de medição no v13, regiões de magia no v14. Regiões criadas pelo mestre (terreno difícil, gatilhos) não são tocadas.                                                                          |

---

## 🐛 Bugs Conhecidos

### Testes de Resistência Automáticos

- Quando uma magia tem efeitos adicionais (mesmo não utilizados), esses efeitos podem ser aplicados automaticamente no alvo se ele falhar na resistência. Estamos investigando uma solução.

---

## 📦 Instalação

1. No FoundryVTT, vá em **Configurações → Módulos → Instalar Módulo**
2. Cole a URL do manifesto do módulo no campo de busca
3. Clique em **Instalar**
4. Vá em **Gerenciar Módulos** e ative **T20 Zapera's Automations**
5. Pronto! As automações já estão funcionando na sua mesa

**Cada automação pode ser ligada ou desligada individualmente nas configurações do módulo.** Ao alterar uma configuração, o FoundryVTT pedirá para recarregar a página para que as mudanças entrem em efeito.

---

## 🤝 Como contribuir

Contribuições são bem-vindas! Você não precisa ser programador para ajudar.

**Se você encontrou um bug:**

1. Vá até a aba [Issues](../../issues) do projeto
2. Clique em **New Issue**
3. Descreva o que aconteceu, o que você esperava que acontecesse, e se possível uma imagem ou vídeo do problema

**Se você tem uma ideia de nova automação:**

1. Abra uma [Issue](../../issues) com o título começando por `[Sugestão]`
2. Explique a situação de jogo que seria automatizada e como você imagina que funcionaria

**Se você sabe programar:**

1. Faça um fork do repositório
2. Crie uma branch com o nome da sua feature (`git checkout -b feat/minha-automacao`)
3. Faça suas alterações seguindo a estrutura já existente (um arquivo por handler em `scripts/handlers/`)
4. Abra um Pull Request descrevendo o que foi feito

---

## 🛠️ Desenvolvimento

Este projeto é desenvolvido com o auxílio de **Inteligência Artificial** (Claude, da Anthropic) para revisão de código, otimização de performance e qualidade. Todo o código é revisado e testado em mesa real antes de ser publicado.

### Comandos

```bash
npm run lint          # ESLint
npm run lint:compat   # padrões que quebram no Foundry v14 + sintaxe das macros
npm run pack          # compila src/packs/zaperas-macros/ → packs/
npm run unpack        # descompila packs/ → src/packs/zaperas-macros/ (para editar macros)
```

### Compatibilidade de código

Toda diferença entre v13 e v14 vive em `scripts/compat.mjs`. Nenhum handler,
app ou util deve checar versão por conta própria — o `lint:compat` reprova.

`npm run lint:compat` barra os padrões que quebram (às vezes em silêncio) no
v14: hook `renderChatMessage`, `new Dialog`, `renderTemplate` global, `icon:`
em ActiveEffect, `changes` de topo em ActiveEffect, `ChatMessage.create({user})`,
`overlayEffect`, uso de MeasuredTemplate fora da camada de compatibilidade e
escrita do módulo em `flags.tormenta20`. Também valida a sintaxe das macros.

Para verificar dentro do Foundry, veja [docs/smoke-test.md](docs/smoke-test.md)
— traz um script de auto-checagem para colar no console do mestre e um
checklist manual por automação e por macro.

---

## 📄 Licença

Este módulo é gratuito e de código aberto. Você é livre para usá-lo, modificá-lo e distribuí-lo conforme necessário.

---

**Feito com carinho para a comunidade Tormenta20.** ⚔️
