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

- **Verificar ao implantar, se houver integrações externas:** consumidores de
  `/api/reports/*` deixam de funcionar. Nenhum consumidor externo foi verificado
  nesta tarefa; o pedido foi de retirada completa do módulo.
- A especificação já define os doze meses, zeros e omissão de categorias sem
  movimento. A solução visual exata para telas estreitas pode ser avaliada
  durante a implementação, sem alterar o contrato financeiro.

## Próxima adaptação de layout — planejamento, não implementada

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

**Fatia proposta, a executar somente após autorização:**

1. Aplicar ajuste de largura e padding somente a `/relacao-anual`, sem
   modificar o espaçamento das demais páginas. Abolir a largura mínima fixa
   de 1530 px em favor de colunas que se acomodem na largura disponível, com
   largura mínima legível e overflow horizontal quando necessário.
2. Reorganizar a tabela em regiões de receitas, despesas e totais com largura
   de colunas e posição horizontal sincronizadas. Fixar a célula identificadora
   de cada seção junto à primeira coluna, sem ocultar rótulos, meses ou valores.
3. Definir um limite de altura baseado no viewport para o quadro; distribuir o
   espaço das listas de receitas e despesas, mantendo “Total de despesas” e
   “Resultado” fora das áreas roláveis. Recomenda-se manter também “Total de
   receitas” fora da lista rolável de receitas, para o subtotal não desaparecer
   ao percorrê-la; isso é proposta de apresentação, não decisão adicional
   confirmada. Testar a associação semântica de
   categoria × mês e a navegação por teclado ao dividir a apresentação.
4. Validar visualmente com poucos e muitos registros nas duas seções, incluindo
   rolagem horizontal até dezembro, vertical em cada seção, redimensionamento,
   janela baixa, ano vazio, carregamento e erro. Rodar testes de interface e
   build; não há mudança prevista no backend nem em migrations.

**Pendência adiável:** calibrar alturas mínimas para janelas excepcionalmente
baixas na validação visual. Se não houver espaço físico para todas as regiões
e totais, permitir rolagem da página sem recortar conteúdo; não impor um valor
fixo de pixels antes de observar as resoluções reais.
