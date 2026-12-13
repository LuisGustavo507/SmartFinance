# Plano — Relação Anual e retirada de Relatórios

## Objetivo e referências

Substituir a funcionalidade de Relatórios, não utilizada, por uma consulta anual
em tabela: linhas de categorias de receitas e despesas utilizadas no ano,
colunas de janeiro a dezembro, subtotal de cada seção e resultado mensal
(receitas menos despesas). O ano pode ser alterado. Uma categoria usada em
apenas parte do ano permanece na tabela com zero nos outros meses; categorias
sem movimento naquele ano não aparecem.

Referências: esboço fornecido para a Relação Anual; `README.md` (“Contas a
pagar”, regras de faturas e “Resumo mensal”); `PLANO_V1.md`, §§4, 5 e 7.

## Decisão confirmada na revisão

- **Um valor consolidado por categoria e mês**: somar receitas e despesas
  realizadas e previstas, além das contas a pagar pendentes. O resultado é
  projetado. A tabela não identifica se cada parcela da soma é prevista ou
  realizada, nem se veio de lançamento, conta a pagar ou cartão.
- Essa escolha acompanha `projectedResult` e `categoryTotals` do resumo mensal,
  sem converter pagamento de fatura ou de conta a pagar em nova despesa. A
  reconciliação com o resumo mensal deve respeitar a composição confirmada.
- **Estornos do cartão seguem a regra atual:** parcela estornada de fatura
  fechada permanece como despesa bruta da categoria; créditos de estorno não
  são rateados nem abatidos das células ou subtotais. Portanto, a Relação
  Anual não representa o líquido cobrado ou pago na fatura.

## Entrega autorizada e implementada

1. Dependências mapeadas dos dois endpoints `/api/reports/monthly` e
   `/api/reports/entity-period`, página `/relatorios`, gráfico, chamadas, estado
   e testes próprios. Componentes exclusivos removidos e testes/documentação
   ajustados; `/api/monthly-summary`, `categoryTotals`, regras financeiras e
   dados existentes preservados. A remoção dos endpoints altera a API pública.
2. Consulta anual autenticada criada, agregada por categoria e mês, reaproveitando
   os mesmos critérios de inclusão e mês de referência do resumo mensal
   (lançamentos, obrigações pelo vencimento e parcelas pelo mês da fatura).
   Uma agregação anual evita 12 consultas completas do resumo e reconcilia os
   mesmos valores. Nenhuma migration nem exclusão de dados foi necessária.
3. `/relacao-anual` criada com navegação por ano, doze colunas, seções de receitas
   e despesas, subtotais e resultado. Há estados de carregamento, erro e ano
   vazio; a tabela permite rolagem horizontal e mantém a coluna de categorias.
4. Testes de integração validados (inclusive usuário alheio, meses vazios,
   categorias inativas utilizadas, ano anterior/seguinte e parcela estornada
   de fatura fechada sem abatimento dos créditos), testes de interface, build
   e regressão da home, Lançamentos, Faturas e Contas a pagar. Somas por mês
   conferidas com o resumo existente. A conferência visual em navegador foi
   feita na largura desktop com API simulada; a inspeção visual em viewport
   estreita e o fluxo navegador com backend real não foram realizados.

## Lacunas e riscos

- **Evolução posterior — contas a pagar antecipadas:** a Relação Anual deixou
  de seguir o mês do vencimento para contas quitadas; agora usa o mês do
  pagamento válido e, na ausência dele, o vencimento. Isso atende à visão
  mensal de pagamentos antecipados, inclusive entre anos, sem duplicar a
  obrigação. O resumo mensal e seus agrupamentos continuam usando sempre o
  vencimento: a reconciliação mensal descrita na entrega original acima deixa
  de valer quando as duas datas pertencem a meses distintos. Não há seletor
  de modos na tabela.
- **Verificar ao implantar, se houver integrações externas:** consumidores de
  `/api/reports/*` deixam de funcionar. Nenhum consumidor externo foi verificado
  nesta tarefa; o pedido foi de retirada completa do módulo.
- A especificação já define os doze meses, zeros e omissão de categorias sem
  movimento. A solução visual exata para telas estreitas pode ser avaliada
  durante a implementação, sem alterar o contrato financeiro.

## Adaptação de layout — implementada

**Objetivo:** aproveitar melhor a largura entre menu e borda da janela e a
altura acima da tabela, manter as seções identificáveis ao rolar lateralmente
e apresentar receitas, despesas e resultados em uma área limitada pela altura
disponível. Não alterar a API, os dados, nem as regras de soma.

**Confirmações do usuário:**

- Retirar a frase “Receitas e despesas por categoria, mês a mês.” e a dica
  “Deslize a tabela para ver os demais meses.”; compactar os espaços entre
  título, controle do ano e tabela.
- Priorizar a janela desktop: a tabela usa toda a largura disponível na página,
  sem rolagem lateral quando os doze meses couberem de modo legível. Em
  resoluções menores, a rolagem horizontal continua permitida; mobile precisa
  permanecer consultável, sem obrigação de apresentação fluida.
- Os rótulos “Receitas” e “Despesas” devem permanecer visíveis na primeira
  coluna ao rolar horizontalmente.
- Registros de despesas têm rolagem vertical própria; “Total de despesas” e
  “Resultado” permanecem à vista no quadro da tabela. **Receitas também terão
  rolagem vertical própria se houver muitas categorias**, para preservar espaço
  para despesas e para os dois totais finais.

**Fatia autorizada e entregue:**

1. A largura e o padding foram ajustados somente em `/relacao-anual`, sem
   alterar as demais páginas. As colunas usam a largura disponível com mínimo
   legível; em janela de 1920 px, os doze meses aparecem sem rolagem lateral.
2. A apresentação usa faixas de tabelas alinhadas em um único contêiner
   horizontal; as listas têm rolagens verticais independentes. Os rótulos
   de seção e a primeira coluna acompanham a posição horizontal. Cada tabela
   interna possui cabeçalhos de mês acessíveis e rótulo próprio.
3. A altura do quadro acompanha a altura do viewport; as listas de receitas
   e despesas ficam entre cabeçalho, seções e subtotais. “Total de receitas”,
   “Total de despesas” e “Resultado” permanecem fora das listas roláveis.
   A posição horizontal é reiniciada ao trocar de ano.
4. Os testes de interface e o build passaram. A inspeção visual foi realizada
   em navegador com API simulada: largura de 1233 px, janela de 1920 px com
   os doze meses simultâneos, viewport estreito de 390 px, muitas receitas e
   despesas, rolagem horizontal até dezembro e rolagem vertical com totais
   visíveis. A árvore de acessibilidade conserva cabeçalhos e rótulos. Os
   estados vazio e de erro continuam cobertos por testes de componente.
   Backend, migrations e regras financeiras não foram alterados.

**Pendência adiável:** calibrar alturas mínimas para janelas excepcionalmente
baixas na validação visual. Se não houver espaço físico para todas as regiões
e totais, permitir rolagem da página sem recortar conteúdo; não impor um valor
fixo de pixels antes de observar as resoluções reais.

## Filtro de meses — implementado

- A consulta começa com os doze meses. No controle **Meses**, escolher um mês
  exibe apenas sua coluna; outros meses podem ser adicionados ou retirados
  individualmente, inclusive não consecutivos. Retirar o último mês selecionado
  ou escolher **Todos os meses** restaura a tabela anual completa.
- A seleção permanece ao navegar entre anos. O filtro usa os dados anuais já
  carregados: não solicita novamente a API ao mudar os meses nem altera os
  valores calculados. Subtotais e resultado mantêm somente as colunas
  selecionadas; categorias sem valores nelas não são exibidas.
- Se o ano possui dados, mas não nos meses selecionados, uma mensagem própria
  diferencia esse caso de um ano inteiro sem registros. O controle permanece
  disponível para alterar a seleção.
- Testes de componente verificam seleção única e combinada, meses não
  consecutivos, retorno a todos, totais e navegação anual. A interação foi
  conferida no navegador com API simulada; não houve alteração no backend.

### Ajuste posterior — alinhamento e persistência do filtro

- Os nomes dos meses usam a mesma escala dos demais cabeçalhos e alinham-se
  à direita, na posição dos valores de cada coluna, inclusive nas faixas com
  rolagem vertical.
- A preferência por meses é guardada no `localStorage` do navegador ao mudar
  a seleção, restaurada ao reabrir a página e compartilhada entre os anos.
  Um valor salvo inválido é ignorado; **Todos os meses** remove a preferência.
  A seleção é local ao dispositivo/navegador e não contém dados financeiros.

## Detalhamento por categoria — implementação isolada

- A categoria de receita ou despesa expande na própria tabela ao clicar ou
  acionar o botão pelo teclado; um segundo acionamento fecha. Uma categoria
  fica aberta por vez; a mudança de ano fecha os detalhes.
- Cada item que compõe a categoria aparece em linha própria, alinhado ao mês
  correspondente: lançamentos realizados/previstos, parcelas de cartão e contas
  a pagar. O filtro de meses limita as colunas e os itens exibidos. Os totais
  permanecem inalterados.
- Quando a descrição está vazia, usar o nome da entidade vinculada; sem entidade,
  exibir “Sem descrição”. A consulta é autenticada, só de leitura e carregada
  sob demanda. Há indicação de carregamento e nova tentativa em caso de falha.
- Sem alteração de esquema, dependências ou outras regras financeiras.
  Desenvolvido na branch `feat/annual-category-drilldown` e integrado à `main`
  após autorização do usuário.

### Refinamento confirmado — linhas de séries

- Na sublista da categoria, agrupar em uma linha as ocorrências da mesma série
  explícita de lançamentos ou contas a pagar, mantendo os valores alinhados
  aos meses. O vínculo deve vir da consulta dos itens; descrições iguais não
  bastam para identificar uma série. Se a descrição mudar dentro da série,
  preservar linhas distintas para não esconder a alteração.
- Parcelas de cartão e registros sem série permanecem individuais. Se duas
  ocorrências da mesma série ocuparem o mesmo mês (por exemplo, contas
  quitadas juntas), somar os valores na célula e indicar a quantidade.
- Manter intactos os totais, os critérios de mês e o filtro; não alterar
  esquema de dados. Validar séries distintas com mesmo nome, valores variáveis,
  meses filtrados, colisões mensais e avulsos repetidos.
- Implementado na branch `feat/annual-series-rows`. Após a atualização da
  `main` com a correção de testes sensíveis ao fuso, passaram 105 testes do
  backend e 132 do frontend; o build passou com avisos de orçamento de bundle.
  No navegador com API simulada, conferidos alinhamento mensal, soma/quantidade
  de ocorrências no mesmo mês e filtro de abril. O backend real não foi usado
  nessa conferência visual.
